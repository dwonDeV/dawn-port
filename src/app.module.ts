import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './prisma/prisma.module';
import { KeywordsModule } from './keywords/keywords.module';
import { NewsModule } from './news/news.module';
import { TelegramModule } from './telegram/telegram.module';
import { PortfolioModule } from './portfolio/portfolio.module';
import { SchedulerModule } from './scheduler/scheduler.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    PrismaModule,
    KeywordsModule,
    NewsModule,
    TelegramModule,
    PortfolioModule,
    SchedulerModule,
  ],
})
export class AppModule {}
