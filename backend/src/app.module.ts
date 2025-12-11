import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AnalyzeModule } from './analyze/analyze.module';
import { ProjectsModule } from './projects/projects.module';
import { LlmModule } from './llm/llm.module';
import { HiggsfieldModule } from './higgsfield/higgsfield.module';
import { VideoBeastModule } from './videobeast/videobeast.module';
import { AnthropicModule } from './anthropic/anthropic.module';

@Module({
  imports: [
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
    }),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        connection: {
          host: configService.get('REDIS_HOST', 'localhost'),
          port: configService.get('REDIS_PORT', 6379),
        },
      }),
      inject: [ConfigService],
    }),
    AnalyzeModule,
    ProjectsModule,
    LlmModule,
    HiggsfieldModule,
    VideoBeastModule,
    AnthropicModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }
