import { Module } from '@nestjs/common';
import { AnthropicService } from './anthropic.service';
import { ConfigModule } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';

@Module({
    imports: [ConfigModule, HttpModule],
    providers: [AnthropicService],
    exports: [AnthropicService],
})
export class AnthropicModule { }
