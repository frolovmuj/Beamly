import { Injectable, Logger } from '@nestjs/common';

import {
  MAX_PARTICIPANTS,
  MEETING_LIFETIME_MS,
} from '../meetings/meeting-rules.js';
import {
  CREATE_MEETING_LIMIT,
  CREATE_MEETING_WINDOW_MS,
} from '../meetings/meeting-throttle.js';
import { MeetingsService } from '../meetings/meetings.service.js';
import { UsersService } from '../users/users.service.js';
import {
  TelegramApiService,
  TelegramReplyMarkup,
} from './telegram-api.service.js';
import { TelegramBotService } from './telegram-bot.service.js';
import { isCommandForBot, parseTelegramCommand } from './telegram-command.js';
import { TelegramCreationLimiter } from './telegram-creation-limiter.js';
import {
  TelegramMessage,
  TelegramUser,
  isTelegramUpdate,
} from './telegram.types.js';

const ALLOWED_CHAT_TYPES = new Set(['private', 'group', 'supergroup']);

const FAILURE_TEXT = 'Не удалось создать встречу. Попробуйте ещё раз позже.';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function displayName(from: TelegramUser): string | null {
  const full = [from.first_name, from.last_name]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part.length > 0)
    .join(' ');

  if (full.length > 0) {
    return full;
  }

  return from.username?.trim() || null;
}

@Injectable()
export class TelegramUpdateService {
  private readonly logger = new Logger(TelegramUpdateService.name);

  constructor(
    private readonly users: UsersService,
    private readonly meetings: MeetingsService,
    private readonly api: TelegramApiService,
    private readonly limiter: TelegramCreationLimiter,
    private readonly bot: TelegramBotService,
  ) {}

  async handle(update: unknown): Promise<void> {
    let message: TelegramMessage | null = null;

    try {
      if (!isTelegramUpdate(update)) {
        return;
      }

      message = update.message ?? null;

      if (!message) {
        return;
      }

      const from = message.from;

      if (!from || from.is_bot === true) {
        return;
      }

      if (!ALLOWED_CHAT_TYPES.has(message.chat.type)) {
        return;
      }

      if (typeof message.text !== 'string') {
        return;
      }

      const command = parseTelegramCommand(message.text);

      if (!command || !isCommandForBot(command, this.bot.username)) {
        return;
      }

      if (command.name === 'start' || command.name === 'help') {
        await this.send(message, this.helpText());
        return;
      }

      if (command.name === 'create') {
        await this.createMeeting(message, from);
      }
    } catch {
      if (message) {
        await this.send(message, FAILURE_TEXT).catch(() => undefined);
      }

      this.logger.error('Telegram update handling failed');
    }
  }

  private async createMeeting(
    message: TelegramMessage,
    from: TelegramUser,
  ): Promise<void> {
    if (!this.limiter.allow(from.id)) {
      await this.send(message, this.rateLimitText());
      return;
    }

    const telegramUserId = String(from.id);
    let user = await this.users.findByTelegramUserId(telegramUserId);

    if (!user) {
      try {
        user = await this.users.create({
          email: null,
          telegram_user_id: telegramUserId,
          username: from.username ?? null,
          name: displayName(from),
        });
      } catch {
        user = await this.users.findByTelegramUserId(telegramUserId);

        if (!user) {
          throw new Error('Telegram account creation failed');
        }
      }
    }

    const meeting = await this.meetings.create(user.id);
    const replyMarkup: TelegramReplyMarkup = {
      inline_keyboard: [[{ text: 'Открыть встречу', url: meeting.url }]],
    };

    await this.send(message, this.successText(meeting.url), replyMarkup);
  }

  private send(
    message: TelegramMessage,
    text: string,
    replyMarkup?: TelegramReplyMarkup,
  ): Promise<void> {
    return this.api.sendMessage({
      chatId: message.chat.id,
      text,
      ...(message.message_thread_id !== undefined
        ? { messageThreadId: message.message_thread_id }
        : {}),
      ...(replyMarkup !== undefined ? { replyMarkup } : {}),
    });
  }

  private helpText(): string {
    const username = this.bot.username;
    const groupCommand = username
      ? `/create@${username}`
      : '/create@<имя бота>';

    return [
      'Я создаю встречи Beamly.',
      '',
      '/create — создать встречу и получить ссылку.',
      `В группе используйте ${groupCommand}.`,
      '',
      `Ссылка действует ${Math.round(MEETING_LIFETIME_MS / DAY_MS)} дня, во встрече до ${MAX_PARTICIPANTS} участников. Гостям аккаунт не нужен.`,
    ].join('\n');
  }

  private rateLimitText(): string {
    const windowHours = Math.max(
      1,
      Math.round(CREATE_MEETING_WINDOW_MS / HOUR_MS),
    );

    return `Слишком много встреч: можно создать не больше ${CREATE_MEETING_LIMIT} встреч за ${windowHours} ч. Попробуйте позже.`;
  }

  private successText(url: string): string {
    return [
      `Встреча создана: ${url}`,
      '',
      `Ссылка действует ${Math.round(MEETING_LIFETIME_MS / DAY_MS)} дня. Гостям аккаунт не нужен.`,
    ].join('\n');
  }
}
