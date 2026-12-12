import { Module } from '@nestjs/common';

import { MeetingsModule } from '../meetings/meetings.module.js';
import { UsersModule } from '../users/users.module.js';
import { TelegramApiService } from './telegram-api.service.js';
import { TelegramBotService } from './telegram-bot.service.js';
import { TelegramCreationLimiter } from './telegram-creation-limiter.js';
import { TelegramUpdateService } from './telegram-update.service.js';
import { TelegramWebhookController } from './telegram-webhook.controller.js';
import { TelegramWebhookGuard } from './telegram-webhook.guard.js';

@Module({
  imports: [UsersModule, MeetingsModule],
  controllers: [TelegramWebhookController],
  providers: [
    TelegramApiService,
    TelegramBotService,
    TelegramCreationLimiter,
    TelegramUpdateService,
    TelegramWebhookGuard,
  ],
})
export class TelegramModule {}
