import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class PortfolioService {
  private readonly logger = new Logger(PortfolioService.name);
  private ollamaHost: string;
  private model: string;

  constructor(private config: ConfigService) {
    this.ollamaHost = this.config.get<string>('OLLAMA_HOST') ?? 'http://localhost:11434';
    this.model = this.config.get<string>('OLLAMA_MODEL') ?? 'qwen3:8b';
  }

  async generateRecommendations(
    articles: { title: string; description: string | null; url: string; source: any }[],
  ): Promise<string> {
    const newsContext: string[] = [];

    articles.forEach((a, i) => {
      newsContext.push(`${i + 1}. ${a.title}`);
      if (a.description) newsContext.push(`   ${a.description.substring(0, 200)}`);
    });

    if (newsContext.length === 0) {
      return '오늘은 관련 뉴스를 찾을 수 없어 투자 추천을 생성할 수 없습니다.';
    }

    const prompt = `다음은 오늘의 최신 뉴스입니다:

${newsContext.join('\n')}

위 뉴스를 바탕으로 한국 투자자 관점에서 다음을 분석해주세요:

1. 시장 동향 요약 (2-3줄)
2. 단기 투자 전략 (1-4주): 구체적인 섹터/종목/ETF 추천과 이유
3. 중기 투자 전략 (1-6개월): 포지션 구축 전략
4. 장기 투자 전략 (6개월 이상): 자산 배분 및 포트폴리오 구성
5. 리스크 요인: 주의해야 할 사항

마크다운 문법(*, **, #, - 등)은 절대 사용하지 마세요. 일반 텍스트로만 작성하세요.
투자 조언은 정보 제공 목적으로만 제공되며, 실제 투자 결정은 본인의 판단과 책임하에 이루어져야 합니다.`;

    try {
      const response = await axios.post(
        `${this.ollamaHost}/api/chat`,
        {
          model: this.model,
          messages: [{ role: 'user', content: prompt }],
          stream: false,
          options: {
            temperature: 0.7,
            num_predict: 2000,
          },
        },
        { timeout: 120000 },
      );

      return response.data.message?.content ?? '응답을 파싱할 수 없습니다.';
    } catch (error) {
      this.logger.error(`포트폴리오 추천 생성 실패: ${error.message}`);
      return '포트폴리오 추천 생성 중 오류가 발생했습니다. Ollama가 실행 중인지 확인해주세요.';
    }
  }
}
