import { Module } from '@nestjs/common';
import { HiggsfieldService } from './higgsfield.service';

@Module({
    providers: [HiggsfieldService],
    exports: [HiggsfieldService],
})
export class HiggsfieldModule { }
