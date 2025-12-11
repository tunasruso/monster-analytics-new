import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class VideoBeastService {
    private readonly logger = new Logger(VideoBeastService.name);
    private readonly apiUrl = 'http://217.114.14.174:8001/api/videos/generate';

    async generateVideo(segments: any[]): Promise<string> {
        // Segments format: Array of { imageUrl, script }?
        // n8n "Generate Video" node body: { "segments": {{$json.segment...}} }
        // n8n "Aggregate" node created "segment" list.
        // "Format Final Output" node created items with { imageUrl, script }.
        // So expected payload is { segments: [ { imageUrl: "...", script: "..." }, ... ] }

        try {
            const response = await fetch(this.apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ segments }),
            });

            if (!response.ok) {
                throw new Error(`Video Beast Error: ${response.statusText}`);
            }

            // n8n "Download video" node uses {{$json["videoUrl"]}} from the output of "Generate Video".
            // So expected response is JSON with "videoUrl".
            const data = await response.json();

            if (!data.videoUrl) {
                throw new Error('No videoUrl returned from Video Beast');
            }

            return data.videoUrl;

        } catch (error) {
            this.logger.error('Error generating video', error);
            throw error;
        }
    }
}
