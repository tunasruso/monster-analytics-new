import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import * as fs from 'fs';
import FormData from 'form-data';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class AnthropicService {
    private readonly logger = new Logger(AnthropicService.name);
    private readonly apiKey: string;
    private readonly apiUrl = 'https://api.anthropic.com/v1';

    constructor(
        private readonly configService: ConfigService,
        private readonly httpService: HttpService
    ) {
        this.apiKey = this.configService.get<string>('ANTHROPIC_API_KEY');
        if (!this.apiKey || this.apiKey === 'CHANGE_ME') {
            this.logger.warn('ANTHROPIC_API_KEY is not configured');
        }
    }

    async runAnalysisAgent(projectId: string, filePath: string): Promise<{ summary_text: string, raw_output: any }> {
        this.logger.log(`Starting Agent Analysis for project ${projectId}`);

        try {
            // Step 1: Upload File
            const fileId = await this.uploadFile(filePath);
            this.logger.log(`File uploaded successfully. ID: ${fileId}`);

            // Step 2: Run Analysis (Message)
            return await this.sendMessage(fileId);
        } catch (error) {
            this.logger.error('Analysis Agent failed', error.response?.data || error.message);
            throw error;
        }
    }

    private async uploadFile(filePath: string): Promise<string> {
        const formData = new FormData();
        formData.append('file', fs.createReadStream(filePath));
        // formData.append('purpose', 'fine-tune'); // Not sure if purpose is needed for this beta API, n8n doesn't seem to send it explicitly in the snippet?
        // Checking n8n snippet: name="file", inputDataFieldName="CSV_File".
        // It's a standard multipart upload.

        const headers = {
            'x-api-key': this.apiKey,
            'anthropic-version': '2023-06-01',
            'anthropic-beta': 'files-api-2025-04-14',
            ...formData.getHeaders()
        };

        try {
            const response = await firstValueFrom(
                this.httpService.post(`${this.apiUrl}/files`, formData, { headers })
            );
            return response.data.id;
        } catch (error) {
            this.logger.error('Failed to upload file to Anthropic', error.response?.data || error.message);
            throw error;
        }
    }

    private async sendMessage(fileId: string): Promise<{ summary_text: string, raw_output: any }> {
        const payload = {
            model: "claude-haiku-4-5-20251001",
            max_tokens: 32000,
            container: {
                skills: [
                    {
                        type: "custom",
                        skill_id: "skill_014KVKXJFxiFMyEiTjqt2iVu",
                        version: "latest"
                    }
                ]
            },
            messages: [
                {
                    role: "user",
                    content: [
                        {
                            type: "text",
                            text: "Проанализируй прикреплённый CSV-файл и сгенерируй НЕСКОЛЬКО ключевых визуализаций (до 4 штук), каждая про разные аспекты данных. Очень важно: - Весь текст отчёта и подписи графиков — на русском языке. - Графики должны дополнять друг друга: например, статусы заказов, выручка, скидки, динамика или структура по категориям."
                        },
                        {
                            type: "container_upload",
                            file_id: fileId
                        }
                    ]
                }
            ],
            tools: [
                {
                    type: "code_execution_20250825",
                    name: "code_execution"
                }
            ]
        };

        const headers = {
            'x-api-key': this.apiKey,
            'anthropic-version': '2023-06-01',
            'anthropic-beta': 'code-execution-2025-08-25,skills-2025-10-02',
            'content-type': 'application/json'
        };

        try {
            const maxRetries = 3;
            let lastError;

            for (let attempt = 1; attempt <= maxRetries; attempt++) {
                try {
                    const response = await firstValueFrom(
                        this.httpService.post(`${this.apiUrl}/messages`, payload, { headers })
                    );

                    // Extract text from response
                    const content = response.data.content;
                    let summary_text = '';
                    if (Array.isArray(content)) {
                        summary_text = content.map(c => c.text).filter(t => t).join('\n');
                    } else {
                        summary_text = JSON.stringify(content);
                    }
                    return { summary_text, raw_output: response.data };

                } catch (error) {
                    lastError = error;
                    this.logger.warn(`Anthropic API request failed (Attempt ${attempt}/${maxRetries}): ${error.message}`);
                    if (attempt < maxRetries) {
                        const delay = Math.pow(2, attempt) * 1000; // Exponential backoff: 2s, 4s, 8s
                        await new Promise(resolve => setTimeout(resolve, delay));
                    }
                }
            }
            throw lastError;
        } catch (error) {
            this.logger.error('Failed to send message to Anthropic', error.response?.data || error.message);
            throw error;
        }
    }
}
