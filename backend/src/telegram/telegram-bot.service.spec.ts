import { ConfigService } from '@nestjs/config';

import { jest } from '@jest/globals';

import { TelegramApiService } from './telegram-api.service';
import { TelegramBotService } from './telegram-bot.service';

type BotApiMock = {
  enabled: boolean;
  webhookSecret: string;
  getMe: jest.Mock<() => Promise<{ id: number; username?: string }>>;
  setWebhook: jest.Mock<(url: string, secret: string) => Promise<void>>;
  setMyCommands: jest.Mock<
    (commands: { command: string; description: string }[]) => Promise<void>
  >;
  sendMessage: jest.Mock<() => Promise<void>>;
};

function buildApi(overrides: Partial<BotApiMock> = {}): BotApiMock {
  return {
    enabled: true,
    webhookSecret: 'secret',
    getMe: jest.fn<() => Promise<{ id: number; username?: string }>>(),
    setWebhook: jest.fn<(url: string, secret: string) => Promise<void>>(),
    setMyCommands:
      jest.fn<
        (commands: { command: string; description: string }[]) => Promise<void>
      >(),
    sendMessage: jest.fn<() => Promise<void>>(),
    ...overrides,
  };
}

function buildConfig(frontendUrl?: string): ConfigService {
  return {
    get: (key: string) => (key === 'FRONTEND_URL' ? frontendUrl : undefined),
  } as unknown as ConfigService;
}

function buildService(api: BotApiMock, frontendUrl?: string) {
  return new TelegramBotService(
    buildConfig(frontendUrl),
    api as unknown as TelegramApiService,
  );
}

describe('TelegramBotService', () => {
  const previousNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = previousNodeEnv;
  });

  it('does nothing when the bot is disabled', async () => {
    const api = buildApi({ enabled: false });
    const service = buildService(api);

    await service.onApplicationBootstrap();

    expect(api.getMe).not.toHaveBeenCalled();
    expect(api.setWebhook).not.toHaveBeenCalled();
    expect(api.setMyCommands).not.toHaveBeenCalled();
  });

  it('skips webhook registration outside production', async () => {
    process.env.NODE_ENV = 'development';
    const api = buildApi();
    const service = buildService(api, 'https://app.example');

    await service.onApplicationBootstrap();

    expect(api.getMe).not.toHaveBeenCalled();
    expect(api.setWebhook).not.toHaveBeenCalled();
  });

  it('requires an HTTPS frontend URL', async () => {
    process.env.NODE_ENV = 'production';
    const api = buildApi();
    const service = buildService(api, 'http://app.example');

    await service.onApplicationBootstrap();

    expect(api.getMe).not.toHaveBeenCalled();
    expect(api.setWebhook).not.toHaveBeenCalled();
  });

  it('registers the webhook and commands in production', async () => {
    process.env.NODE_ENV = 'production';
    const api = buildApi();
    api.getMe.mockResolvedValue({ id: 1, username: 'BeamlyCall_Bot' });
    api.setWebhook.mockResolvedValue(undefined);
    api.setMyCommands.mockResolvedValue(undefined);
    const service = buildService(api, 'https://app.example');

    await service.onApplicationBootstrap();

    expect(api.setWebhook).toHaveBeenCalledWith(
      'https://app.example/api/telegram/webhook',
      'secret',
    );
    expect(api.setMyCommands).toHaveBeenCalledTimes(1);
    const commands = api.setMyCommands.mock.calls[0][0];
    expect(commands.map((command) => command.command)).toEqual([
      'create',
      'help',
      'start',
    ]);
    expect(service.username).toBe('beamlycall_bot');
  });

  it('does not throw when registration fails', async () => {
    process.env.NODE_ENV = 'production';
    const api = buildApi();
    api.getMe.mockRejectedValue(new Error('network failure'));
    const service = buildService(api, 'https://app.example');

    await expect(service.onApplicationBootstrap()).resolves.toBeUndefined();
    expect(api.setWebhook).not.toHaveBeenCalled();
  });

  it('compares the webhook secret safely', () => {
    const api = buildApi();
    const service = buildService(api);

    expect(service.matchesWebhookSecret('secret')).toBe(true);
    expect(service.matchesWebhookSecret('other')).toBe(false);
    expect(service.matchesWebhookSecret('secre')).toBe(false);
    expect(service.matchesWebhookSecret('')).toBe(false);
  });

  it('rejects any secret when the bot is disabled', () => {
    const api = buildApi({ enabled: false });
    const service = buildService(api);

    expect(service.matchesWebhookSecret('secret')).toBe(false);
  });
});
