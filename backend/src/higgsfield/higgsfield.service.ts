import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class HiggsfieldService {
    private readonly logger = new Logger(HiggsfieldService.name);
    private readonly apiKey: string;
    private readonly apiSecret: string; // If needed based on n8n flow headers

    constructor(private configService: ConfigService) {
        this.apiKey = this.configService.get<string>('HIGGSFIELD_API_KEY');
        this.apiSecret = this.configService.get<string>('HIGGSFIELD_API_SECRET'); // n8n used hf-secret
    }

    async generateImage(prompt: string): Promise<string> {
        // Mimic n8n Higgsfield node
        // URL: https://platform.higgsfield.ai/nano-banana-pro/edit
        // Headers: hf-api-key, hf-secret

        // BUT wait, n8n also has a "Wait" node then a "Higgsfield Status" node.
        // This implies async generation.
        // However, the provided JSON logic for the first request returns a prompt...
        // Actually the n8n node is "Higgsfield" -> "Wait" -> "Higgsfield Status".
        // So the first call likely starts a job and returns an ID or status URL.

        const url = 'https://platform.higgsfield.ai/nano-banana-pro/edit'; // Double check endpoint

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'hf-api-key': this.apiKey,
                    'hf-secret': this.apiSecret, // Assuming these are authentication headers
                },
                body: JSON.stringify({
                    prompt: prompt,
                    image_urls: [],
                    num_images: 1,
                    resolution: '1k',
                    aspect_ratio: '16:9',
                    output_format: 'png'
                })
            });

            if (!response.ok) {
                const text = await response.text();
                throw new Error(`Higgsfield Init Error: ${response.status} ${text}`);
            }

            const data = await response.json();
            // Expecting something like { status_url: "..." } or { id: "..." }
            // Based on n8n "Higgsfield Status" node using {{ $json.status_url }}

            if (!data.status_url) {
                // Maybe it returned the image directly? Unusual for generative AI but possible.
                // Or maybe the schema is different.
                // Let's assume standard async pattern.
                // If data has output, return it.
                if (data.output && data.output[0]) return data.output[0];
                throw new Error('No status_url returned from Higgsfield');
            }

            return this.pollForCompletion(data.status_url);

        } catch (error) {
            this.logger.error('Error starting Higgsfield generation', error);
            throw error;
        }
    }

    private async pollForCompletion(statusUrl: string, intervalMs = 5000, maxAttempts = 60): Promise<string> {
        for (let i = 0; i < maxAttempts; i++) {
            await new Promise(r => setTimeout(r, intervalMs));

            try {
                const response = await fetch(statusUrl, {
                    headers: {
                        'Authorization': `Key ${this.apiKey}:${this.apiSecret}`, // Check n8n header for status: "Authorization": "Key ..."
                        'Accept': 'application/json'
                    }
                });

                if (!response.ok) continue; // or throw?

                const data = await response.json();
                // Check status. n8n workflow doesn't explicitly check status field, it just merges.
                // But usually there's a status field like "completed", "succeeded".
                // Let's assume if "images" or "output" exists, it's done.

                if (data.images && data.images.length > 0) {
                    return data.images[0].url;
                }
                if (data.status === 'failed') throw new Error('Higgsfield task failed');

            } catch (e) {
                this.logger.warn(`Polling error: ${e.message}`);
            }
        }
        throw new Error('Higgsfield generation timed out');
    }
}
