import { forwardRef, Module } from '@nestjs/common';
import { TelegramService } from './telegram.service';
import { KeywordsModule } from '../keywords/keywords.module';
import { SchedulerModule } from '../scheduler/scheduler.module';

@Module({
  imports: [KeywordsModule, forwardRef(() => SchedulerModule)],
  providers: [TelegramService],
  exports: [TelegramService],
})
export class TelegramModule {}
