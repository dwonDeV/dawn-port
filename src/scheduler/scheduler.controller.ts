import { Controller, Post } from '@nestjs/common';
import { SchedulerService } from './scheduler.service';

@Controller('briefing')
export class SchedulerController {
  constructor(private readonly schedulerService: SchedulerService) {}

  @Post('run')
  async runNow() {
    // Run in background, don't await
    this.schedulerService.executeBriefing().catch(console.error);
    return { message: '브리핑 시작됨. 잠시 후 텔레그램으로 결과가 전송됩니다.' };
  }
}
