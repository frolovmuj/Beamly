import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { timingSafeEqual } from 'node:crypto';

import {
  TelegramApiError,
  TelegramApiService,
  TelegramCommandDescription,
} from './telegram-api.service.js';

const BOT_COMMANDS: TelegramCommandDescription[] = [
  { command: 'create', description: 'Создать встречу и получить ссылку' },
  { command: 'help', description: 'Как пользоваться ботом' },
  { command: 'start', description: 'Начать работу с ботом' },
];

@Injectable()
export class TelegramBotService implements OnApplicationBootstrap {
  private readonly logger = new Logger(TelegramBotService.name);
  private botUsername: string | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly api: TelegramApiService,
  ) {}

  get enabled(): boolean {
    return this.api.enabled;
  }

  get username(): string | null {
    return this.botUsername;
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.enabled) {
      this.logger.debug('Telegram bot is disabled');
      return;
    }

    if (process.env.NODE_ENV !== 'production') {
      this.logger.debug(
        'Telegram bot webhook is registered only in production',
      );
      return;
    }

    const frontendUrl = this.configService.get<string>('FRONTEND_URL')?.trim();

    if (!frontendUrl || !frontendUrl.startsWith('https://')) {
      this.logger.warn(
        'Telegram bot requires an HTTPS FRONTEND_URL; webhook not registered',
      );
      return;
    }

    try {
      const me = await this.api.getMe();
      this.botUsername = me.username?.toLowerCase() ?? null;

      const webhookUrl = new URL(
        '/api/telegram/webhook',
        frontendUrl,
      ).toString();
      await this.api.setWebhook(webhookUrl, this.api.webhookSecret);
      await this.api.setMyCommands(BOT_COMMANDS);

      this.logger.log('Telegram bot webhook registered');
    } catch (error) {
      this.logger.error(
        error instanceof TelegramApiError
          ? error.message
          : 'Telegram bot registration failed',
      );
    }
  }

  matchesWebhookSecret(value: string): boolean {
    const expected = this.api.webhookSecret;

    if (!this.enabled || expected.length === 0) {
      return false;
    }

    const expectedBuffer = Buffer.from(expected);
    const receivedBuffer = Buffer.from(value);

    if (expectedBuffer.length !== receivedBuffer.length) {
      return false;
    }

    return timingSafeEqual(expectedBuffer, receivedBuffer);
  }
}
