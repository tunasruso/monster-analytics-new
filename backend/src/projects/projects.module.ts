import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ProjectsService } from './projects.service';
import { ProjectsController } from './projects.controller';
import { ProjectFlowService } from './project-flow.service';
import { ProjectProcessor } from './processors/project.processor';
import { AnalyzeModule } from '../analyze/analyze.module';
import { LlmModule } from '../llm/llm.module';
import { HiggsfieldModule } from '../higgsfield/higgsfield.module';
import { VideoBeastModule } from '../videobeast/videobeast.module';
import { AnthropicModule } from '../anthropic/anthropic.module';

@Module({
    imports: [
        BullModule.registerQueue({
            name: 'project-flow',
        }),
        BullModule.registerFlowProducer({
            name: 'project-flow',
        }),
        AnalyzeModule,
        LlmModule,
        HiggsfieldModule,
        HiggsfieldModule,
        VideoBeastModule,
        AnthropicModule,
    ],
    controllers: [ProjectsController],
    providers: [ProjectsService, ProjectFlowService, ProjectProcessor],
})
export class ProjectsModule { }
