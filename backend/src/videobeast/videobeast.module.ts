import { Module } from '@nestjs/common';
import { VideoBeastService } from './videobeast.service';

@Module({
    providers: [VideoBeastService],
    exports: [VideoBeastService],
})
export class VideoBeastModule { }
