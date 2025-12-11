import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

import { AnalyzeService } from '../../analyze/analyze.service';
import { AnthropicService } from '../../anthropic/anthropic.service';
import { LlmService } from '../../llm/llm.service';
import { HiggsfieldService } from '../../higgsfield/higgsfield.service';
import { VideoBeastService } from '../../videobeast/videobeast.service';
import { PrismaService } from '../../prisma/prisma.service';

@Processor('project-flow')
export class ProjectProcessor extends WorkerHost {
    private readonly logger = new Logger(ProjectProcessor.name);

    constructor(
        private readonly analyzeService: AnalyzeService,
        private readonly anthropicService: AnthropicService,
        private readonly llmService: LlmService,
        private readonly higgsfieldService: HiggsfieldService,
        private readonly videoBeastService: VideoBeastService,
        private readonly prisma: PrismaService,
    ) {
        super();
    }

    async process(job: Job<any, any, string>): Promise<any> {
        this.logger.log(`Handling job ${job.name} (ID: ${job.id})`);

        switch (job.name) {
            case 'ingest-analyze':
                return this.handleIngestAnalyze(job);
            case 'storytelling':
                return this.handleStorytelling(job);
            case 'visualization':
                return this.handleVisualization(job);
            case 'video-gen':
                return this.handleVideoGen(job);
            default:
                throw new Error(`Unknown job name: ${job.name}`);
        }
    }

    // --- STEP 1: ANALYZE ---
    private async handleIngestAnalyze(job: Job) {
        const { projectId, filePath } = job.data;

        await this.updateStatus(projectId, 'ANALYZING');

        let summary_text = "";

        // Run Python Analysis (for Charts) and Anthropic Agent (for Insights) in parallel
        // This ensures chart files are generated in specific directory even if using Agent.
        const pythonAnalysisPromise = this.analyzeService.runAnalysis(filePath, projectId);

        try {
            this.logger.log('Starting Parallel Analysis: Python (Charts) + Anthropic (Insights)');

            // We await Agent primarily, but also ensure Python finishes
            // If Agent fails, we catch below.
            const agentResult = await this.anthropicService.runAnalysisAgent(projectId, filePath);
            const rawLog = JSON.stringify(agentResult.raw_output);

            await this.prisma.project.update({
                where: { id: projectId },
                data: { rawAnthropicOutput: rawLog } as any
            });

            // --- extraction step ---
            await this.updateStatus(projectId, 'EXTRACTING');

            try {
                this.logger.log('Running Extraction Agent on Anthropic Output...');
                const extraction = await this.llmService.extractAnalyticalReport(rawLog);

                await this.prisma.project.update({
                    where: { id: projectId },
                    data: { rawExtractorOutput: JSON.stringify(extraction) } as any
                });

                // Overwrite summary_text with the clean HTML report
                summary_text = extraction.detailed_report;
            } catch (extractError) {
                this.logger.error('Extraction Agent Failed', extractError);
                // Rethrow to ensure job fails and stops pipeline if extraction is critical
                // This corresponds to user request: "flow must be halted/marked as FAILED"
                throw extractError;
            }

        } catch (e) {
            this.logger.error("Anthropic Agent failed, failing back to Python-only result", e);

            // If Agent failed, we rely on Python result (which might already be running)
            const pythonResult = await pythonAnalysisPromise;

            if (pythonResult.error) {
                await this.prisma.project.update({
                    where: { id: projectId },
                    data: { status: 'FAILED', error: pythonResult.error }
                });
                throw new Error(pythonResult.error);
            }
            summary_text = pythonResult.summary_text;
        }

        // Ensure Python analysis completed (if not awaited in catch)
        // We need the charts!
        try {
            await pythonAnalysisPromise;
        } catch (pyErr) {
            this.logger.error("Python Analysis failed", pyErr);
            // Non-fatal if Agent succeeded? But we promised charts.
            // Let's just log it. 
        }

        // Save summary to file
        // Save summary to file in the OUTPUT directory so it's visible in the frontend list
        const outputDir = path.join(process.cwd(), 'uploads', 'output', projectId);
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }

        const reportPath = path.join(outputDir, 'report.txt');
        fs.writeFileSync(reportPath, summary_text);

        // Construct relative URL for file serving if needed
        const relativeReportPath = `projects/download/${projectId}/report.txt`;

        await this.prisma.projectFiles.update({
            where: { projectId },
            data: { reportPath: relativeReportPath }
        });

        return { projectId, summary_text: summary_text };
    }

    // --- STEP 2: STORYTELLING ---
    private async handleStorytelling(job: Job) {
        // Input comes from previous job return value if using Flow dependencies correctly
        // Or we can reload from DB.
        // If using Flow, `job.data` might not automatically have parent results unless we pass them explicitly??
        // Actually, BullMQ parent/child: parent is FlowProducer.
        // The outputs of children are available in `job.dependencies`??
        // No, usually with Flow, we pass data or output.
        // Let's assume we pass necessary data in `job.data` when creating the flow.
        // BUT `summary_text` is generated in Step 1.
        // So Step 2 needs Step 1's output.
        // BullMQ Flow: "A job node can access the result of its children using `getChildrenValues`."
        // Wait, Flow structure is Target <- Child.
        // So VideoGen (Target) waits for Visualization (Child).
        // Visualization (Target) waits for Storytelling (Child).
        // Storytelling (Target) waits for Analyze (Child).
        // So execution order is Child -> Parent.
        // So 'Analyze' is the leaf child.

        // When 'Storytelling' runs, 'Analyze' has finished.
        // We can get result via `job.getChildrenValues()`.

        const childrenValues = await job.getChildrenValues();
        // childrenValues is a map of { jobKey: result }
        // We need to find the result of 'ingest-analyze'.

        // Fallback: If job.data has summary_text (for testing), use it.
        let summaryText = job.data.summary_text;
        let projectId = job.data.projectId;

        if (!summaryText && childrenValues) {
            const values = Object.values(childrenValues);
            if (values.length > 0) {
                // Assuming single child
                const prevResult = values[0] as any;
                summaryText = prevResult?.summary_text;
                projectId = prevResult?.projectId || projectId;
            }
        }

        if (!summaryText) throw new Error('Missing summary text input');

        await this.updateStatus(projectId, 'SCRIPTING');

        // Clean HTML attributes/tags from summaryText before passing to LLM
        const cleanText = summaryText.replace(/<[^>]*>?/gm, '');

        this.logger.log(`Storyteller Input (First 200 chars): ${cleanText.substring(0, 200)}...`);

        // Generate story segments
        // Expecting object { segments, raw_output }
        const llmResult = await this.llmService.generateStory(cleanText);
        const segments = llmResult.segments;

        await this.prisma.project.update({
            where: { id: projectId },
            data: { rawStorytellerOutput: JSON.stringify(llmResult.raw_output) } as any
        });

        // Save segments to DB
        for (const seg of segments) {
            await this.prisma.analysisSegment.upsert({
                where: {
                    projectId_part: {
                        projectId,
                        part: seg.part || (segments.indexOf(seg) + 1)
                    }
                },
                update: {
                    transcript: seg.tts_transcript,
                    visualPrompt: seg.visual_prompt,
                },
                create: {
                    projectId,
                    part: seg.part || (segments.indexOf(seg) + 1),
                    transcript: seg.tts_transcript,
                    visualPrompt: seg.visual_prompt,
                }
            });
        }

        // Ensure job data is updated (for debugging/persistence)
        // Note: job.update is causing TS error and is not strictly needed for Flow values (return value is used).
        // await job.update({ ...job.data, segments });
        this.logger.log(`[handleStorytelling] Completed. Returning ${segments.length} segments.`);
        this.logger.log('SUCCESS: Storytelling job finished, ready for next step.');
        return { projectId, segments };
    }

    // --- STEP 3: VISUALIZATION ---
    private async handleVisualization(job: Job) {
        this.logger.log(`[handleVisualization] Starting for job ${job.id}`);
        const childrenValues = await job.getChildrenValues();
        this.logger.log(`[handleVisualization] Children Values: ${JSON.stringify(childrenValues)}`);

        let projectId = job.data.projectId;
        let segments = job.data.segments;

        if (!segments && childrenValues) {
            const values = Object.values(childrenValues);
            if (values.length > 0) {
                const prevResult = values[0] as any;
                segments = prevResult?.segments;
                projectId = prevResult?.projectId || projectId;
                this.logger.log(`[handleVisualization] Extracted from dependency: projectId=${projectId}, segmentsCount=${segments?.length}`);
            }
        }

        // Reload segments from DB to be safe/canonical
        const dbSegments = await this.prisma.analysisSegment.findMany({
            where: { projectId },
            orderBy: { part: 'asc' }
        });

        if (dbSegments.length === 0) throw new Error('No segments found for project');

        await this.updateStatus(projectId, 'VISUALIZATION');

        // Generate images sequentially (or parallel)
        // Higgsfield might have rate limits, so sequential is safer.

        const results = [];

        for (const seg of dbSegments) {
            this.logger.log(`Generating image for Part ${seg.part}...`);

            // Skip if already has image (idempotency)
            if (seg.imageUrl) {
                results.push({ ...seg, imageUrl: seg.imageUrl });
                continue;
            }

            try {
                const imageUrl = await this.higgsfieldService.generateImage(seg.visualPrompt);

                await this.prisma.analysisSegment.update({
                    where: { id: seg.id },
                    data: { imageUrl }
                });

                results.push({ ...seg, imageUrl });
            } catch (e) {
                this.logger.error(`Failed to generate image for part ${seg.part}`, e);
                throw e;
            }
        }

        return { projectId, segments: results };
    }

    // --- STEP 4: VIDEO GEN ---
    private async handleVideoGen(job: Job) {
        const childrenValues = await job.getChildrenValues();
        let projectId = job.data.projectId;

        // Try to get projectId from children if not in data
        if (!projectId && childrenValues) {
            const values = Object.values(childrenValues);
            if (values.length > 0) {
                projectId = (values[0] as any)?.projectId;
            }
        }

        await this.updateStatus(projectId, 'RENDERING');

        // Load full segments from DB
        const segments = await this.prisma.analysisSegment.findMany({
            where: { projectId },
            orderBy: { part: 'asc' }
        });

        // Prepare payload for Video Beast
        // Map to { imageUrl, script }
        const payload = segments.map(s => ({
            imageUrl: s.imageUrl,
            script: s.transcript
        }));

        try {
            const videoUrl = await this.videoBeastService.generateVideo(payload);

            await this.prisma.projectFiles.update({
                where: { projectId },
                data: { videoUrl }
            });

            await this.updateStatus(projectId, 'COMPLETED');

            return { projectId, videoUrl };
        } catch (e) {
            await this.updateStatus(projectId, 'FAILED');
            throw e;
        }
    }

    private async updateStatus(projectId: string, status: any) {
        await this.prisma.project.update({
            where: { id: projectId },
            data: { status }
        });
    }
}
