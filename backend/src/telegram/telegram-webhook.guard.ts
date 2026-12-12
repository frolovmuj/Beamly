import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { TelegramBotService } from './telegram-bot.service.js';

const SECRET_HEADER = 'x-telegram-bot-api-secret-token';

type RequestWithHeaders = {
  headers?: Record<string, string | string[] | undefined>;
};

@Injectable()
export class TelegramWebhookGuard implements CanActivate {
  constructor(private readonly bot: TelegramBotService) {}

  canActivate(context: ExecutionContext): boolean {
    if (!this.bot.enabled) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithHeaders>();
    const secret = request.headers?.[SECRET_HEADER];

    if (typeof secret !== 'string' || !this.bot.matchesWebhookSecret(secret)) {
      throw new UnauthorizedException();
    }

    return true;
  }
}
