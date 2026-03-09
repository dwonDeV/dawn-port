import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import axios from 'axios';

export interface NewsArticle {
  title: string;
  description: string | null;
  url: string;
  source: { name: string } | null;
  author: string | null;
  publishedAt: string | null;
}

@Injectable()
export class NewsService {
  private readonly logger = new Logger(NewsService.name);

  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
  ) {}

  async fetchTopNews(keywords: string[]): Promise<NewsArticle[]> {
    const apiKey = this.config.get<string>('NEWS_API_KEY');
    const query = keywords.join(' OR ');

    let articles: NewsArticle[] = [];

    try {
      // 한국어 우선 시도
      const koResponse = await axios.get('https://newsapi.org/v2/everything', {
        params: { q: query, language: 'ko', sortBy: 'popularity', pageSize: 5, apiKey },
      });
      articles = koResponse.data.articles ?? [];

      // 결과 없으면 영어로 재시도
      if (articles.length === 0) {
        const enResponse = await axios.get('https://newsapi.org/v2/everything', {
          params: { q: query, language: 'en', sortBy: 'popularity', pageSize: 5, apiKey },
        });
        articles = enResponse.data.articles ?? [];
      }
    } catch (error) {
      this.logger.error(`뉴스 조회 실패: ${error.message}`);
      return [];
    }

    const top5 = articles.slice(0, 5);
    await this.saveArticles(top5, query);
    return top5;
  }

  private async saveArticles(articles: NewsArticle[], keyword: string) {
    for (const article of articles) {
      try {
        await this.prisma.newsItem.upsert({
          where: { url_keyword: { url: article.url.substring(0, 499), keyword } },
          update: {},
          create: {
            title: article.title.substring(0, 499),
            description: article.description ?? null,
            url: article.url.substring(0, 499),
            source: article.source?.name ?? null,
            author: article.author ?? null,
            publishedAt: article.publishedAt ? new Date(article.publishedAt) : null,
            keyword,
          },
        });
      } catch {
        // 중복 무시
      }
    }
  }
}
