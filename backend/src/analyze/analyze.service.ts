import { Injectable, Logger } from '@nestjs/common';
import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

export interface AnalysisResult {
    summary_text: string;
    charts: string[];
    error?: string;
}

@Injectable()
export class AnalyzeService {
    private readonly logger = new Logger(AnalyzeService.name);

    async runAnalysis(file_path: string, job_id: string): Promise<AnalysisResult> {
        const pythonScript = path.join(process.cwd(), 'python', 'analyze.py');
        const venvPython = path.join(process.cwd(), 'venv', 'bin', 'python');
        const outputDir = path.join(process.cwd(), 'uploads', 'output');

        // Ensure output dir exists
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }

        // Check if venv python exists, else fallback to 'python3'
        const pythonExecutable = fs.existsSync(venvPython) ? venvPython : 'python3';

        this.logger.log(`[AnalyzeService] CWD: ${process.cwd()}`);
        this.logger.log(`[AnalyzeService] Python Path: ${pythonExecutable}`);
        this.logger.log(`[AnalyzeService] Script Path: ${pythonScript}`);
        this.logger.log(`[AnalyzeService] File: ${file_path}, OutputDir: ${outputDir}, JobID: ${job_id}`);

        return new Promise((resolve, reject) => {
            const pythonProcess = spawn(pythonExecutable, [
                pythonScript,
                file_path,
                outputDir,
                job_id
            ]);

            let stdoutData = '';
            let stderrData = '';

            const projectDir = path.join(outputDir, job_id);
            if (!fs.existsSync(projectDir)) {
                fs.mkdirSync(projectDir, { recursive: true });
            }

            const debugLogPath = path.join(projectDir, 'debug.log');
            // Clear or create log file
            fs.writeFileSync(debugLogPath, `[System] Starting Analysis Job ${job_id}...\n`);

            pythonProcess.stdout.on('data', (data) => {
                const chunk = data.toString();
                console.log(`[Python STDOUT] ${chunk}`);
                stdoutData += chunk;
                fs.appendFileSync(debugLogPath, chunk);
            });

            pythonProcess.stderr.on('data', (data) => {
                const chunk = data.toString();
                console.error(`[Python STDERR] ${chunk}`);
                stderrData += chunk;
                fs.appendFileSync(debugLogPath, `[STDERR] ${chunk}`);
            });

            pythonProcess.on('error', (err) => {
                this.logger.error('Failed to start python process', err);
                const errorLogPath = path.join(outputDir, 'spawn_error.log');
                fs.writeFileSync(errorLogPath, `Spawn Error: ${err.message}`);
                fs.appendFileSync(debugLogPath, `[CRITICAL] Spawn Error: ${err.message}\n`);
                resolve({
                    summary_text: '',
                    charts: [],
                    error: `Spawn Error: ${err.message}`
                });
            });

            pythonProcess.on('close', (code) => {
                if (code !== 0) {
                    this.logger.error(`Analysis stopped with code ${code}`);
                    this.logger.error(`Stderr: ${stderrData}`);

                    // Debug: Write error to file
                    const errorLogPath = path.join(outputDir, 'last_python_error.log');
                    fs.writeFileSync(errorLogPath, `Job: ${job_id}\nCode: ${code}\nStderr: ${stderrData}`);

                    resolve({
                        summary_text: '',
                        charts: [],
                        error: `Process exited with code ${code}. Stderr: ${stderrData}`
                    });
                    return;
                }

                try {
                    // Attempt to find the last line which should be JSON
                    const lines = stdoutData.trim().split('\n');
                    const lastLine = lines[lines.length - 1];
                    const result = JSON.parse(lastLine);
                    resolve(result);
                } catch (e) {
                    this.logger.error('Failed to parse Python output JSON', e);
                    this.logger.debug(`Stdout: ${stdoutData}`);
                    resolve({
                        summary_text: '',
                        charts: [],
                        error: 'Failed to parse output JSON'
                    });
                }
            });
        });
    }
}
