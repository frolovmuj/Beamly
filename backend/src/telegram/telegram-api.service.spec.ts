import { ConfigService } from '@nestjs/config';

import { jest } from '@jest/globals';
import { createHmac } from 'node:crypto';

import { TelegramApiError, TelegramApiService } from './telegram-api.service';

function buildService(token: string): TelegramApiService {
  const config = {
    get: (key: string) => (key === 'TELEGRAM_BOT_TOKEN' ? token : undefined),
  } as unknown as ConfigService;

  return new TelegramApiService(config);
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe('TelegramApiService', () => {
  const originalFetch = globalThis.fetch;
  let fetchMock: jest.Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = jest.fn<typeof fetch>();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('is disabled without a token', () => {
    const service = buildService('   ');

    expect(service.enabled).toBe(false);
    expect(service.webhookSecret).toBe('');
  });

  it('derives the webhook secret from the trimmed token', () => {
    const service = buildService('  123:abc  ');

    expect(service.enabled).toBe(true);
    expect(service.webhookSecret).toBe(
      createHmac('sha256', '123:abc').update('telegram-webhook').digest('hex'),
    );
  });

  it('returns the getMe result', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ ok: true, result: { id: 7, username: 'bot' } }),
    );
    const service = buildService('123:abc');

    await expect(service.getMe()).resolves.toEqual({
      id: 7,
      username: 'bot',
    });
  });

  it('posts sendMessage with the expected payload', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true, result: true }));
    const service = buildService('123:abc');

    await service.sendMessage({
      chatId: 42,
      text: 'hello',
      messageThreadId: 9,
      replyMarkup: {
        inline_keyboard: [[{ text: 'open', url: 'https://app.example/m/1' }]],
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(String(init?.body));

    expect(url).toBe('https://api.telegram.org/bot123:abc/sendMessage');
    expect(body).toEqual({
      chat_id: 42,
      text: 'hello',
      disable_web_page_preview: true,
      message_thread_id: 9,
      reply_markup: {
        inline_keyboard: [[{ text: 'open', url: 'https://app.example/m/1' }]],
      },
    });
  });

  it('posts setWebhook to the expected method URL and payload', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true, result: true }));
    const service = buildService('123:abc');

    await service.setWebhook(
      'https://app.example/api/telegram/webhook',
      'secret',
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(String(init?.body));

    expect(url).toBe('https://api.telegram.org/bot123:abc/setWebhook');
    expect(body).toEqual({
      url: 'https://app.example/api/telegram/webhook',
      secret_token: 'secret',
      allowed_updates: ['message'],
    });
  });

  it('omits optional sendMessage fields when absent', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true, result: true }));
    const service = buildService('123:abc');

    await service.sendMessage({ chatId: 42, text: 'hello' });

    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(String(init?.body));

    expect(body).not.toHaveProperty('message_thread_id');
    expect(body).not.toHaveProperty('reply_markup');
  });

  it('throws a sanitized error for a non-ok response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 500));
    const service = buildService('123:abc');

    await expect(
      service.sendMessage({ chatId: 42, text: 'hello' }),
    ).rejects.toMatchObject({ method: 'sendMessage', status: 500 });
  });

  it('throws a sanitized error when the body reports failure', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: false }, 200));
    const service = buildService('123:abc');

    await expect(service.getMe()).rejects.toBeInstanceOf(TelegramApiError);
  });

  it('never leaks the bot token through a failed fetch', async () => {
    const token = '123456:fake-token-value';
    const service = buildService(token);

    fetchMock.mockRejectedValue(
      new Error(`request to https://api.telegram.org/bot${token}/getMe failed`),
    );

    const error = await service.getMe().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(TelegramApiError);
    expect((error as Error).message).not.toContain(token);
    expect((error as Error).message).not.toContain('api.telegram.org');
    expect((error as Error).cause).toBeUndefined();
  });
});
