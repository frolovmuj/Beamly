import {
  Body,
  Controller,
  HttpCode,
  Logger,
  Post,
  UseGuards,
} from '@nestjs/common';

import { TelegramBotService } from './telegram-bot.service.js';
import { TelegramUpdateService } from './telegram-update.service.js';
import { TelegramWebhookGuard } from './telegram-webhook.guard.js';

@Controller('telegram')
export class TelegramWebhookController {
  private readonly logger = new Logger(TelegramWebhookController.name);

  constructor(
    private readonly bot: TelegramBotService,
    private readonly updates: TelegramUpdateService,
  ) {}

  @Post('webhook')
  @HttpCode(200)
  @UseGuards(TelegramWebhookGuard)
  async webhook(@Body() update: unknown): Promise<{ ok: true }> {
    if (!this.bot.enabled) {
      return { ok: true };
    }

    try {
      await this.updates.handle(update);
    } catch {
      this.logger.error('Telegram webhook failed');
    }

    return { ok: true };
  }
}
