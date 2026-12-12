import { jest } from '@jest/globals';

import { CREATE_MEETING_LIMIT } from '../meetings/meeting-throttle';
import { MeetingsService } from '../meetings/meetings.service';
import { UsersService } from '../users/users.service';
import { TelegramApiService } from './telegram-api.service';
import { TelegramBotService } from './telegram-bot.service';
import { TelegramCreationLimiter } from './telegram-creation-limiter';
import { TelegramUpdateService } from './telegram-update.service';

type TestUser = { id: number };
type TestMeeting = { id: string; url: string; expiresAt: Date };
type SentMessage = {
  chatId: number;
  text: string;
  messageThreadId?: number;
  replyMarkup?: { inline_keyboard: { text: string; url: string }[][] };
};

type UpdateOptions = {
  text?: string;
  from?: Record<string, unknown> | null;
  chatType?: string;
  chatId?: number;
  messageThreadId?: number;
};

function buildUpdate(options: UpdateOptions = {}): unknown {
  const message: Record<string, unknown> = {
    message_id: 10,
    chat: { id: options.chatId ?? 42, type: options.chatType ?? 'private' },
    text: options.text ?? '/create',
  };

  if (options.from !== null) {
    message.from = options.from ?? {
      id: 42,
      is_bot: false,
      first_name: 'Ada',
      last_name: 'Lovelace',
      username: 'ada',
    };
  }

  if (options.messageThreadId !== undefined) {
    message.message_thread_id = options.messageThreadId;
  }

  return { update_id: 1, message };
}

function buildUsers() {
  return {
    findByTelegramUserId:
      jest.fn<(telegramUserId: string) => Promise<TestUser | null>>(),
    create: jest.fn<(dto: unknown) => Promise<TestUser>>(),
  };
}

function buildMeetings() {
  return {
    create: jest.fn<(hostId: number) => Promise<TestMeeting>>(),
  };
}

function buildApi() {
  return {
    sendMessage: jest.fn<(input: unknown) => Promise<void>>(),
  };
}

function buildLimiter() {
  return {
    allow: jest.fn<(userId: number) => boolean>(),
  };
}

function buildService(
  users: ReturnType<typeof buildUsers>,
  meetings: ReturnType<typeof buildMeetings>,
  api: ReturnType<typeof buildApi>,
  limiter: ReturnType<typeof buildLimiter>,
  botUsername: string | null = 'beamlycall_bot',
) {
  return new TelegramUpdateService(
    users as unknown as UsersService,
    meetings as unknown as MeetingsService,
    api as unknown as TelegramApiService,
    limiter as unknown as TelegramCreationLimiter,
    { username: botUsername } as TelegramBotService,
  );
}

describe('TelegramUpdateService', () => {
  const meeting: TestMeeting = {
    id: 'meeting-id',
    url: 'https://app.example/m/meeting-id',
    expiresAt: new Date('2026-01-04T00:00:00.000Z'),
  };

  let users: ReturnType<typeof buildUsers>;
  let meetings: ReturnType<typeof buildMeetings>;
  let api: ReturnType<typeof buildApi>;
  let limiter: ReturnType<typeof buildLimiter>;

  beforeEach(() => {
    users = buildUsers();
    meetings = buildMeetings();
    api = buildApi();
    limiter = buildLimiter();

    users.findByTelegramUserId.mockResolvedValue({ id: 5 });
    users.create.mockResolvedValue({ id: 5 });
    meetings.create.mockResolvedValue(meeting);
    api.sendMessage.mockResolvedValue(undefined);
    limiter.allow.mockReturnValue(true);
  });

  function service(botUsername: string | null = 'beamlycall_bot') {
    return buildService(users, meetings, api, limiter, botUsername);
  }

  it('creates a meeting for an existing Telegram user in a private chat', async () => {
    await service().handle(buildUpdate());

    expect(users.findByTelegramUserId).toHaveBeenCalledWith('42');
    expect(users.create).not.toHaveBeenCalled();
    expect(meetings.create).toHaveBeenCalledWith(5);

    const sent = api.sendMessage.mock.calls[0][0] as SentMessage;
    expect(sent.chatId).toBe(42);
    expect(sent.text).toContain(meeting.url);
    expect(sent.replyMarkup?.inline_keyboard[0][0]).toEqual({
      text: 'Открыть встречу',
      url: meeting.url,
    });
  });

  it('auto-creates a Telegram account on first use', async () => {
    users.findByTelegramUserId.mockResolvedValue(null);

    await service().handle(buildUpdate());

    expect(users.create).toHaveBeenCalledWith({
      email: null,
      telegram_user_id: '42',
      username: 'ada',
      name: 'Ada Lovelace',
    });
    expect(meetings.create).toHaveBeenCalledWith(5);
  });

  it('handles a group command addressed to the bot and threads the reply', async () => {
    await service().handle(
      buildUpdate({
        text: '/create@BeamlyCall_Bot',
        chatType: 'group',
        messageThreadId: 7,
      }),
    );

    expect(meetings.create).toHaveBeenCalledWith(5);
    const sent = api.sendMessage.mock.calls[0][0] as SentMessage;
    expect(sent.messageThreadId).toBe(7);
    expect(sent.text).toContain(meeting.url);
  });

  it('ignores a command addressed to another bot', async () => {
    await service().handle(
      buildUpdate({ text: '/create@other_bot', chatType: 'group' }),
    );

    expect(limiter.allow).not.toHaveBeenCalled();
    expect(meetings.create).not.toHaveBeenCalled();
    expect(api.sendMessage).not.toHaveBeenCalled();
  });

  it('ignores messages from bots', async () => {
    await service().handle(
      buildUpdate({ from: { id: 42, is_bot: true, first_name: 'Bot' } }),
    );

    expect(users.findByTelegramUserId).not.toHaveBeenCalled();
    expect(api.sendMessage).not.toHaveBeenCalled();
  });

  it('ignores messages from channels', async () => {
    await service().handle(buildUpdate({ chatType: 'channel' }));

    expect(users.findByTelegramUserId).not.toHaveBeenCalled();
    expect(api.sendMessage).not.toHaveBeenCalled();
  });

  it('replies with the rate limit copy and does not create a meeting', async () => {
    limiter.allow.mockReturnValue(false);

    await service().handle(buildUpdate());

    expect(meetings.create).not.toHaveBeenCalled();
    const sent = api.sendMessage.mock.calls[0][0] as SentMessage;
    expect(sent.text).toContain('Слишком много');
    expect(sent.text).toContain(String(CREATE_MEETING_LIMIT));
  });

  it('sends a failure copy when meeting creation fails and resolves', async () => {
    meetings.create.mockRejectedValue(new Error('livekit down'));

    await expect(service().handle(buildUpdate())).resolves.toBeUndefined();

    const sent = api.sendMessage.mock.calls[0][0] as SentMessage;
    expect(sent.text).toContain('Не удалось создать');
  });

  it('resolves when sending the reply fails', async () => {
    api.sendMessage.mockRejectedValue(new Error('telegram down'));

    await expect(service().handle(buildUpdate())).resolves.toBeUndefined();
  });

  it('answers /start with help mentioning the bot command and limits', async () => {
    await service().handle(buildUpdate({ text: '/start' }));

    expect(meetings.create).not.toHaveBeenCalled();
    const sent = api.sendMessage.mock.calls[0][0] as SentMessage;
    const text = sent.text.toLowerCase();
    expect(text).toContain('/create');
    expect(text).toContain('/create@beamlycall_bot');
    expect(text).toContain('3 дня');
    expect(text).toContain('8');
    expect(text).toContain('гостям');
  });

  it('ignores unknown text', async () => {
    await service().handle(buildUpdate({ text: 'hello there' }));

    expect(users.findByTelegramUserId).not.toHaveBeenCalled();
    expect(api.sendMessage).not.toHaveBeenCalled();
  });
});
