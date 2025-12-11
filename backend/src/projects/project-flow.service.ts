import { Injectable, Logger } from '@nestjs/common';
import { InjectFlowProducer } from '@nestjs/bullmq';
import { FlowProducer, FlowJob } from 'bullmq';

@Injectable()
export class ProjectFlowService {
    private readonly logger = new Logger(ProjectFlowService.name);

    constructor(
        @InjectFlowProducer('project-flow') private flowProducer: FlowProducer,
    ) { }

    async startProjectSaga(projectId: string, filePath: string) {
        this.logger.log(`Starting Saga for Project ${projectId}`);

        const queueName = 'project-flow';

        // Execution Order:
        // VideoGen (Top) -> waits for Visualization
        // Visualization -> waits for Storytelling
        // Storytelling -> waits for Analyze

        // We construct the tree from Top to Bottom

        const flow: FlowJob = {
            name: 'video-gen',
            queueName,
            data: { projectId }, // data available to this job
            children: [
                {
                    name: 'visualization',
                    queueName,
                    data: { projectId },
                    children: [
                        {
                            name: 'storytelling',
                            queueName,
                            data: { projectId },
                            children: [
                                {
                                    name: 'ingest-analyze',
                                    queueName,
                                    data: { projectId, filePath }, // Initial input
                                }
                            ]
                        }
                    ]
                }
            ]
        };

        await this.flowProducer.add(flow);
    }
}
