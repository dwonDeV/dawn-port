import {
  forwardRef,
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { KeywordsService } from '../keywords/keywords.service';
import { SchedulerService } from '../scheduler/scheduler.service';
import TelegramBot = require('node-telegram-bot-api');

type UserState = 'idle' | 'adding_keyword';

@Injectable()
export class TelegramService implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(TelegramService.name);
  private bot: TelegramBot;
  private chatId: string;
  private userStates = new Map<number, UserState>();

  constructor(
    private config: ConfigService,
    private keywordsService: KeywordsService,
    @Inject(forwardRef(() => SchedulerService))
    private schedulerService: SchedulerService,
  ) {}

  onModuleInit() {
    const token = this.config.get<string>('TELEGRAM_BOT_TOKEN');
    this.chatId = this.config.get<string>('TELEGRAM_CHAT_ID');

    if (!token || !this.chatId) {
      this.logger.warn('텔레그램 설정이 없습니다. TELEGRAM_BOT_TOKEN과 TELEGRAM_CHAT_ID를 설정해주세요.');
      return;
    }

    this.bot = new TelegramBot(token, { polling: true });
    this.registerHandlers();
    this.logger.log('텔레그램 봇 초기화 완료 (polling 활성화)');
  }

  async onApplicationBootstrap() {
    if (!this.bot) return;
    const model = this.config.get<string>('OLLAMA_MODEL') ?? 'qwen3:8b';
    await this.sendRaw(
      `🌅 Dawn-Port 서버가 시작되었습니다\n🤖 LLM: ${model}`,
      {
        inline_keyboard: [
          [
            { text: '📋 키워드 목록', callback_data: 'list_keywords' },
            { text: '➕ 키워드 추가', callback_data: 'add_keyword' },
          ],
          [{ text: '🚀 브리핑 지금 실행', callback_data: 'run_briefing' }],
        ],
      },
    );
  }

  // ─── 핸들러 등록 ────────────────────────────────────────────────

  private registerHandlers() {
    this.bot.onText(/\/start|\/menu/, (msg) => {
      if (!this.isAllowed(msg.chat.id)) return;
      this.sendMainMenu(msg.chat.id);
    });

    // 텍스트 입력 (키워드 추가 대기 중)
    this.bot.on('message', async (msg) => {
      if (!this.isAllowed(msg.chat.id)) return;
      if (!msg.text || msg.text.startsWith('/')) return;
      const state = this.userStates.get(msg.from.id);
      if (state === 'adding_keyword') {
        this.userStates.set(msg.from.id, 'idle');
        await this.handleAddKeyword(msg.chat.id, msg.text.trim());
      }
    });

    // 버튼 콜백
    this.bot.on('callback_query', async (query) => {
      if (!this.isAllowed(query.message.chat.id)) return;
      await this.bot.answerCallbackQuery(query.id);
      const chatId = query.message.chat.id;
      const msgId = query.message.message_id;
      const data = query.data;

      if (data === 'menu')             return this.sendMainMenu(chatId, msgId);
      if (data === 'list_keywords')    return this.sendKeywordList(chatId, msgId);
      if (data === 'add_keyword')      return this.promptAddKeyword(chatId, query.from.id, msgId);
      if (data === 'run_briefing')     return this.confirmBriefing(chatId, msgId);
      if (data === 'confirm_briefing') return this.runBriefing(chatId, msgId);

      if (data.startsWith('toggle_')) {
        const id = parseInt(data.split('_')[1]);
        return this.toggleKeyword(chatId, id, msgId);
      }
      if (data.startsWith('confirm_delete_')) {
        const id = parseInt(data.split('_')[2]);
        return this.deleteKeyword(chatId, id, msgId);
      }
      if (data.startsWith('delete_')) {
        const id = parseInt(data.split('_')[1]);
        return this.confirmDeleteKeyword(chatId, id, msgId);
      }
    });
  }

  // ─── 메뉴 화면들 ────────────────────────────────────────────────

  private async sendMainMenu(chatId: number, messageId?: number) {
    const keyboard: TelegramBot.InlineKeyboardMarkup = {
      inline_keyboard: [
        [
          { text: '📋 키워드 목록', callback_data: 'list_keywords' },
          { text: '➕ 키워드 추가', callback_data: 'add_keyword' },
        ],
        [{ text: '🚀 브리핑 지금 실행', callback_data: 'run_briefing' }],
      ],
    };
    await this.editOrSend(chatId, '🌅 Dawn-Port 메인 메뉴', keyboard, messageId);
  }

  private async sendKeywordList(chatId: number, messageId?: number) {
    const keywords = await this.keywordsService.findAll();

    let text: string;
    let keyboard: TelegramBot.InlineKeyboardMarkup;

    if (keywords.length === 0) {
      text = '📋 등록된 키워드가 없습니다.';
      keyboard = {
        inline_keyboard: [
          [
            { text: '➕ 키워드 추가', callback_data: 'add_keyword' },
            { text: '← 뒤로', callback_data: 'menu' },
          ],
        ],
      };
    } else {
      text = '📋 키워드 목록\n✅ 활성  ⏸ 비활성  (키워드 누르면 전환)';
      const rows = keywords.map((k) => [
        { text: `${k.active ? '✅' : '⏸'} ${k.name}`, callback_data: `toggle_${k.id}` },
        { text: '🗑 삭제', callback_data: `delete_${k.id}` },
      ]);
      rows.push([
        { text: '➕ 키워드 추가', callback_data: 'add_keyword' },
        { text: '← 뒤로', callback_data: 'menu' },
      ]);
      keyboard = { inline_keyboard: rows };
    }

    await this.editOrSend(chatId, text, keyboard, messageId);
  }

  private async promptAddKeyword(chatId: number, userId: number, messageId: number) {
    this.userStates.set(userId, 'adding_keyword');
    await this.editOrSend(
      chatId,
      '➕ 추가할 키워드를 채팅으로 입력하세요.',
      { inline_keyboard: [[{ text: '← 취소', callback_data: 'list_keywords' }]] },
      messageId,
    );
  }

  private async handleAddKeyword(chatId: number, keyword: string) {
    try {
      await this.keywordsService.create({ name: keyword });
      await this.sendRaw(
        `✅ '${keyword}' 키워드가 추가되었습니다.`,
        {
          inline_keyboard: [
            [
              { text: '📋 목록 보기', callback_data: 'list_keywords' },
              { text: '← 메인', callback_data: 'menu' },
            ],
          ],
        },
      );
    } catch (e) {
      await this.sendRaw(
        `⚠️ 추가 실패: ${e.message}`,
        { inline_keyboard: [[{ text: '← 메인', callback_data: 'menu' }]] },
      );
    }
  }

  private async toggleKeyword(chatId: number, id: number, messageId: number) {
    await this.keywordsService.toggleActive(id);
    await this.sendKeywordList(chatId, messageId);
  }

  private async confirmDeleteKeyword(chatId: number, id: number, messageId: number) {
    const keywords = await this.keywordsService.findAll();
    const keyword = keywords.find((k) => k.id === id);
    if (!keyword) return;

    await this.editOrSend(
      chatId,
      `🗑 '${keyword.name}' 키워드를 삭제할까요?`,
      {
        inline_keyboard: [
          [
            { text: '✅ 삭제', callback_data: `confirm_delete_${id}` },
            { text: '← 취소', callback_data: 'list_keywords' },
          ],
        ],
      },
      messageId,
    );
  }

  private async deleteKeyword(chatId: number, id: number, messageId: number) {
    await this.keywordsService.remove(id);
    await this.sendKeywordList(chatId, messageId);
  }

  private async confirmBriefing(chatId: number, messageId: number) {
    await this.editOrSend(
      chatId,
      '🚀 브리핑을 지금 실행할까요?\n뉴스 수집 + AI 분석 + 텔레그램 발송이 시작됩니다.',
      {
        inline_keyboard: [
          [
            { text: '✅ 실행', callback_data: 'confirm_briefing' },
            { text: '← 취소', callback_data: 'menu' },
          ],
        ],
      },
      messageId,
    );
  }

  private async runBriefing(chatId: number, messageId: number) {
    await this.editOrSend(
      chatId,
      '⏳ 브리핑을 시작합니다. 잠시 기다려주세요...',
      { inline_keyboard: [] },
      messageId,
    );
    this.schedulerService.executeBriefing().catch((e) =>
      this.logger.error(`브리핑 오류: ${e.message}`),
    );
  }

  // ─── 유틸 ────────────────────────────────────────────────────────

  private isAllowed(chatId: number | string): boolean {
    return String(chatId) === this.chatId;
  }

  private async editOrSend(
    chatId: number,
    text: string,
    keyboard: TelegramBot.InlineKeyboardMarkup,
    messageId?: number,
  ) {
    if (messageId) {
      await this.bot.editMessageText(text, { chat_id: chatId, message_id: messageId, reply_markup: keyboard });
    } else {
      await this.bot.sendMessage(chatId, text, { reply_markup: keyboard });
    }
  }

  // ─── 외부에서 호출하는 메서드들 ────────────────────────────────────

  async sendMessage(text: string): Promise<void> {
    await this.sendRaw(text);
  }

  private async sendRaw(text: string, keyboard?: TelegramBot.InlineKeyboardMarkup): Promise<void> {
    if (!this.bot || !this.chatId) {
      this.logger.warn('텔레그램 봇이 초기화되지 않았습니다.');
      return;
    }
    const chunks = this.splitMessage(text);
    for (const chunk of chunks) {
      try {
        await this.bot.sendMessage(this.chatId, chunk, { reply_markup: keyboard });
        await new Promise((r) => setTimeout(r, 300));
      } catch (e) {
        this.logger.error(`메시지 전송 실패: ${e.message}`);
      }
    }
  }

  private splitMessage(text: string, maxLength = 4000): string[] {
    if (text.length <= maxLength) return [text];
    const chunks: string[] = [];
    let remaining = text;
    while (remaining.length > 0) {
      let chunk = remaining.substring(0, maxLength);
      const lastNewline = chunk.lastIndexOf('\n');
      if (lastNewline > maxLength * 0.5) chunk = chunk.substring(0, lastNewline);
      chunks.push(chunk);
      remaining = remaining.substring(chunk.length);
    }
    return chunks;
  }

  formatDailyReport(
    articles: { title: string; url: string; source: any }[],
    portfolio: string,
    date: string,
  ): string {
    let message = `📰 Dawn-Port 일일 뉴스 브리핑\n📅 ${date}\n\n`;
    message += `━━━━━━━━━━━━━━━━━━━━\n\n`;

    articles.forEach((article, i) => {
      message += `${i + 1}. ${article.title}\n`;
      if (article.source?.name) message += `   📌 출처: ${article.source.name}\n`;
      message += `   🔗 ${article.url}\n\n`;
    });

    message += `━━━━━━━━━━━━━━━━━━━━\n\n`;
    message += `💼 투자 분석 및 포트폴리오 추천\n\n`;
    message += portfolio;
    message += `\n\n━━━━━━━━━━━━━━━━━━━━\n`;
    message += `⚠️ 본 정보는 투자 참고용이며, 투자 손실에 대한 책임은 투자자 본인에게 있습니다.`;

    return message;
  }
}
