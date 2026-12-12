import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { createHmac } from 'node:crypto';

export class TelegramApiError extends Error {
  constructor(
    readonly method: string,
    readonly status: number,
  ) {
    super(`Telegram API "${method}" failed with status ${status}`);
    this.name = 'TelegramApiError';
  }
}

export type TelegramCommandDescription = {
  command: string;
  description: string;
};

export type TelegramReplyMarkup = {
  inline_keyboard: { text: string; url: string }[][];
};

export type SendMessageInput = {
  chatId: number;
  text: string;
  messageThreadId?: number;
  replyMarkup?: TelegramReplyMarkup;
};

type TelegramResponse<T> = {
  ok?: boolean;
  result?: T;
};

@Injectable()
export class TelegramApiService {
  readonly enabled: boolean;
  readonly webhookSecret: string;

  private readonly token: string;

  constructor(configService: ConfigService) {
    this.token = configService.get<string>('TELEGRAM_BOT_TOKEN')?.trim() ?? '';
    this.enabled = this.token.length > 0;
    this.webhookSecret = this.enabled
      ? createHmac('sha256', this.token)
          .update('telegram-webhook')
          .digest('hex')
      : '';
  }

  async getMe(): Promise<{ id: number; username?: string }> {
    return this.call<{ id: number; username?: string }>('getMe', {});
  }

  async setWebhook(url: string, secretToken: string): Promise<void> {
    await this.call('setWebhook', {
      url,
      secret_token: secretToken,
      allowed_updates: ['message'],
    });
  }

  async setMyCommands(commands: TelegramCommandDescription[]): Promise<void> {
    await this.call('setMyCommands', { commands });
  }

  async sendMessage(input: SendMessageInput): Promise<void> {
    await this.call('sendMessage', {
      chat_id: input.chatId,
      text: input.text,
      disable_web_page_preview: true,
      ...(input.messageThreadId !== undefined
        ? { message_thread_id: input.messageThreadId }
        : {}),
      ...(input.replyMarkup !== undefined
        ? { reply_markup: input.replyMarkup }
        : {}),
    });
  }

  private async call<T>(
    method: string,
    payload: Record<string, unknown>,
  ): Promise<T> {
    let response: Response;

    try {
      response = await fetch(
        `https://api.telegram.org/bot${this.token}/${method}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(10_000),
        },
      );
    } catch {
      // Never expose the request URL or the original error: both contain the
      // bot token.
      throw new TelegramApiError(method, 0);
    }

    if (!response.ok) {
      throw new TelegramApiError(method, response.status);
    }

    let body: TelegramResponse<T> | null;

    try {
      body = (await response.json()) as TelegramResponse<T> | null;
    } catch {
      throw new TelegramApiError(method, response.status);
    }

    if (!body || body.ok !== true) {
      throw new TelegramApiError(method, response.status);
    }

    return body.result as T;
  }
}
