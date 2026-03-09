import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { KeywordsService } from '../keywords/keywords.service';
import { NewsService } from '../news/news.service';
import { PortfolioService } from '../portfolio/portfolio.service';
import { TelegramService } from '../telegram/telegram.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private keywords: KeywordsService,
    private news: NewsService,
    private portfolio: PortfolioService,
    @Inject(forwardRef(() => TelegramService))
    private telegram: TelegramService,
    private prisma: PrismaService,
  ) {}

  // 매일 오전 7:00 KST (UTC 22:00 전날)
  @Cron('0 22 * * *', { timeZone: 'UTC' })
  async runMorningBriefing() {
    this.logger.log('모닝 브리핑 시작...');
    await this.executeBriefing();
  }

  async executeBriefing() {
    try {
      const keywordEntities = await this.keywords.findActive();
      if (keywordEntities.length === 0) {
        this.logger.warn('활성화된 키워드가 없습니다.');
        await this.telegram.sendMessage(
          '⚠️ 등록된 키워드가 없습니다.\n텔레그램에서 <b>➕ 키워드 추가</b> 버튼을 눌러 추가해주세요.',
        );
        return;
      }

      const keywordNames = keywordEntities.map((k) => k.name);
      this.logger.log(`키워드 ${keywordNames.length}개로 뉴스 조회 중: ${keywordNames.join(', ')}`);

      const articles = await this.news.fetchTopNews(keywordNames);

      this.logger.log('포트폴리오 추천 생성 중...');
      const portfolioAdvice = await this.portfolio.generateRecommendations(articles);

      const date = new Date().toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'long',
        timeZone: 'Asia/Seoul',
      });

      const message = this.telegram.formatDailyReport(articles, portfolioAdvice, date);
      await this.telegram.sendMessage(message);

      await this.prisma.dailyReport.create({
        data: {
          keywords: keywordNames.join(', '),
          newsCount: articles.length,
          summary: portfolioAdvice,
        },
      });

      this.logger.log(`모닝 브리핑 완료. 총 ${articles.length}개 뉴스 발송.`);
    } catch (error) {
      this.logger.error(`모닝 브리핑 오류: ${error.message}`, error.stack);
      await this.telegram.sendMessage(`❌ 모닝 브리핑 오류 발생: ${error.message}`);
    }
  }
}
