import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class LlmService {
    private readonly logger = new Logger(LlmService.name);
    private readonly apiKey: string;
    private readonly baseUrl = 'https://openrouter.ai/api/v1';

    constructor(private configService: ConfigService) {
        this.apiKey = this.configService.get<string>('OPENROUTER_API_KEY');
    }

    async generateStory(summaryText: string): Promise<any> {
        const keyStatus = (!this.apiKey || this.apiKey === 'CHANGE_ME') ? 'MISSING' : 'OK';
        this.logger.log(`Starting LLM call to OpenRouter (Storyteller) with key [Key Status: ${keyStatus}]`);

        if (keyStatus === 'MISSING') {
            throw new Error('OPENROUTER_API_KEY is missing/invalid. Cannot proceed with LLM tasks.');
        }

        const prompt = `
You are a Master Data Storyteller and Lead Director for a high-density whiteboard animation studio. Your goal is to convert raw data and analytical reports into a structured 5-part JSON narrative.

INPUT REPORT:
${summaryText}

The Task
Deep Analysis: Analyze the Input Data to extract key statistics.
Segmentation: Break the story into exactly 5 distinct analytical parts.
Generation: For each part, generate a JSON object containing:
- tts_transcript: A professional RUSSIAN audio script.
- visual_prompt: A detailed ENGLISH description of the whiteboard scene with RUSSIAN text in square brackets.

Output: Return STRICTLY a JSON array of 5 objects. No extra text.
Example format:
[
  {
    "part": 1,
    "tts_transcript": "...",
    "visual_prompt": "..."
  }
]
    `;

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s timeout

        try {
            const response = await fetch(`${this.baseUrl}/chat/completions`, {
                signal: controller.signal,
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json',
                    'HTTP-Referer': 'https://monster-analytics.com', // Optional
                },
                body: JSON.stringify({
                    model: 'openai/gpt-5.1',
                    messages: [
                        { role: 'system', content: 'You are a helpful assistant that outputs JSON.' },
                        { role: 'user', content: prompt }
                    ],
                    response_format: { type: 'json_object' }
                })
            });
            clearTimeout(timeoutId);

            if (!response.ok) {
                throw new Error(`OpenRouter API error: ${response.statusText}`);
            }

            const data = await response.json();
            const content = data.choices[0].message.content;

            try {
                // Try parsing the content as JSON
                // Sometimes LLMs wrap in markdown code blocks
                const cleanContent = content.replace(/```json/g, '').replace(/```/g, '').trim();
                const json = JSON.parse(cleanContent);
                // Ensure it is an array, or if wrapped in an object key like "segments", extract it
                let segments = [];
                if (Array.isArray(json)) segments = json;
                else if (json.segments) segments = json.segments;
                else if (json.parts) segments = json.parts;
                else segments = json;

                return { segments, raw_output: data }; // Return full raw response from OpenRouter
            } catch (parseError) {
                this.logger.error('Failed to parse LLM JSON response', parseError);
                throw new Error('Invalid JSON format from LLM');
            }

        } catch (error) {
            this.logger.error('Error generating story', error);
            throw error;
        }
    }

    async extractAnalyticalReport(rawLog: string): Promise<{ detailed_report: string, file_id: string }> {
        const keyStatus = (!this.apiKey || this.apiKey === 'CHANGE_ME') ? 'MISSING' : 'OK';
        this.logger.log(`Starting LLM call to OpenRouter (Extraction) with key [Key Status: ${keyStatus}]`);

        if (keyStatus === 'MISSING') {
            throw new Error('OPENROUTER_API_KEY is missing/invalid. Cannot proceed with LLM tasks.');
        }

        const schema = {
            "$schema": "http://json-schema.org/draft-07/schema#",
            "title": "Energy Report Schema",
            "type": "object",
            "properties": {
                "detailed_report": {
                    "type": "string",
                    "description": "Report of the CSV analysis.  Convert to html"
                },
                "file_id": {
                    "type": "string",
                    "description": "ID of the related visualization file"
                }
            },
            "required": ["detailed_report", "file_id"],
            "additionalProperties": false
        };

        const systemPrompt = `You are a helpful assistant skilled at extracting the final analysis output from a JSON object.

Your task:
The user message will contain a JSON log (as text).
Find in this log:
1. the final analysis report text (in Russian HTML).
2. the related visualization file identifier.

For the report:
- If valid HTML Russian, keep as is.
- If English, translate to Russian preserving structure.
- Do not add new analysis.

Output must strictly follow this JSON schema:
${JSON.stringify(schema, null, 2)}
`;

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 60000);

        try {
            const response = await fetch(`${this.baseUrl}/chat/completions`, {
                signal: controller.signal,
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json',
                    'HTTP-Referer': 'https://monster-analytics.com',
                },
                body: JSON.stringify({
                    model: 'openai/gpt-5.1',
                    messages: [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: `Here is the log: ${rawLog}` }
                    ],
                    // OpenRouter/OpenAI usually supports json_object. 
                    // For strict schema enforcement we can try 'json_schema' if supported, 
                    // but 'json_object' with a strong prompt is often safer across varied models unless we are sure of headers.
                    response_format: { type: 'json_object' }
                })
            });
            clearTimeout(timeoutId);

            if (!response.ok) {
                throw new Error(`OpenRouter API error (Extraction): ${response.statusText}`);
            }

            const data = await response.json();
            const content = data.choices[0].message.content;

            try {
                const cleanContent = content.replace(/```json/g, '').replace(/```/g, '').trim();
                return JSON.parse(cleanContent);
            } catch (e) {
                this.logger.error('Failed to parse (Extraction) response', e);
                throw new Error('Invalid JSON from Extraction Agent');
            }
        } catch (error) {
            this.logger.error('Error extracting report', error);
            throw error;
        }
    }
}
