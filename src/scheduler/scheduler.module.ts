import { forwardRef, Module } from '@nestjs/common';
import { SchedulerService } from './scheduler.service';
import { SchedulerController } from './scheduler.controller';
import { KeywordsModule } from '../keywords/keywords.module';
import { NewsModule } from '../news/news.module';
import { PortfolioModule } from '../portfolio/portfolio.module';
import { TelegramModule } from '../telegram/telegram.module';

@Module({
  imports: [KeywordsModule, NewsModule, PortfolioModule, forwardRef(() => TelegramModule)],
  controllers: [SchedulerController],
  providers: [SchedulerService],
  exports: [SchedulerService],
})
export class SchedulerModule {}
