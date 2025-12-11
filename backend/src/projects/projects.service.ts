import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectFlowService } from './project-flow.service';

@Injectable()
export class ProjectsService {
    constructor(
        private prisma: PrismaService,
        private projectFlowService: ProjectFlowService,
    ) { }

    async createProject(filePath: string) {
        // create DB record
        const project = await this.prisma.project.create({
            data: {
                userId: 'demo-user', // hardcoded for now
                status: 'UPLOADED',
                files: {
                    create: {
                        csvPath: filePath,
                    },
                },
            },
            include: {
                files: true,
            },
        });

        // Add job to FlowProducer (handled in a separate service or here if simple)
        // For now, let's just add a simple job to start the analysis
        // Ideally we use flow producer for the saga, but we can chain jobs too.
        // Let's stick to the plan: FlowProducer.
        // However, FlowProducer logic usually resides where we can construct the whole flow.
        // For simplicity in this step, we'll just add the first job 'ingest-analyze'.

        // Use FlowProducer for connection/saga
        await this.projectFlowService.startProjectSaga(project.id, filePath);

        return project;
    }

    async getProject(id: string) {
        return this.prisma.project.findUnique({
            where: { id },
            include: {
                files: true,
                segments: true,
            },
        });
    }
    async getProjectFiles(id: string) {
        const fs = require('fs');
        const path = require('path');
        let uploadsDir = path.join(process.cwd(), 'uploads', 'output', id);

        // console.log(`[getProjectFiles] Scanning directory (Primary): ${uploadsDir}`);

        if (!fs.existsSync(uploadsDir)) {
            // console.log(`[getProjectFiles] Primary directory missing: ${uploadsDir}`);
            // Fallback to legacy path
            const legacyDir = path.join(process.cwd(), 'public', 'uploads', id);
            // console.log(`[getProjectFiles] Checking Legacy: ${legacyDir}`);

            if (fs.existsSync(legacyDir)) {
                // console.log(`[getProjectFiles] Found in Legacy: ${legacyDir}`);
                uploadsDir = legacyDir;
            } else {
                // console.log(`[getProjectFiles] Directory does not exist in Primary or Legacy.`);
                return [];
            }
        }

        const files = fs.readdirSync(uploadsDir);
        // console.log(`[getProjectFiles] Found ${files.length} files:`, files);
        return files.map(filename => {
            const ext = path.extname(filename).toLowerCase();
            let type = 'unknown';
            if (['.png', '.jpg', '.jpeg', '.gif'].includes(ext)) type = 'image';
            if (['.txt', '.md', '.json'].includes(ext)) type = 'text';
            if (['.mp4', '.mov'].includes(ext)) type = 'video';
            if (['.csv'].includes(ext)) type = 'csv';

            return {
                fileName: filename,
                fileType: type,
                downloadUrl: `/projects/download/${id}/${filename}`
            };
        });
    }
}
