import { ExecutionContext, UnauthorizedException } from '@nestjs/common';

import { jest } from '@jest/globals';

import { TelegramBotService } from './telegram-bot.service';
import { TelegramWebhookGuard } from './telegram-webhook.guard';

type GuardBotMock = {
  enabled: boolean;
  matchesWebhookSecret: jest.Mock<(value: string) => boolean>;
};

function buildBot(overrides: Partial<GuardBotMock> = {}): GuardBotMock {
  return {
    enabled: true,
    matchesWebhookSecret: jest.fn<(value: string) => boolean>(),
    ...overrides,
  };
}

function buildGuard(bot: GuardBotMock) {
  return new TelegramWebhookGuard(bot as unknown as TelegramBotService);
}

function buildContext(headers: Record<string, string>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers }),
    }),
  } as unknown as ExecutionContext;
}

const SECRET_HEADER = 'x-telegram-bot-api-secret-token';

describe('TelegramWebhookGuard', () => {
  it('allows the request when the bot is disabled', () => {
    const bot = buildBot({ enabled: false });
    const guard = buildGuard(bot);

    expect(guard.canActivate(buildContext({}))).toBe(true);
    expect(bot.matchesWebhookSecret).not.toHaveBeenCalled();
  });

  it('rejects a missing secret', () => {
    const bot = buildBot();
    const guard = buildGuard(bot);

    expect(() => guard.canActivate(buildContext({}))).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a wrong secret', () => {
    const bot = buildBot();
    bot.matchesWebhookSecret.mockReturnValue(false);
    const guard = buildGuard(bot);

    expect(() =>
      guard.canActivate(buildContext({ [SECRET_HEADER]: 'wrong' })),
    ).toThrow(UnauthorizedException);
  });

  it('allows a correct secret', () => {
    const bot = buildBot();
    bot.matchesWebhookSecret.mockReturnValue(true);
    const guard = buildGuard(bot);

    expect(guard.canActivate(buildContext({ [SECRET_HEADER]: 'secret' }))).toBe(
      true,
    );
    expect(bot.matchesWebhookSecret).toHaveBeenCalledWith('secret');
  });
});
