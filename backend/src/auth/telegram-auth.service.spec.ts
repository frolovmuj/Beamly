import { ConfigService } from '@nestjs/config';

import { jest } from '@jest/globals';
import {
  Configuration,
  type DecryptedAuthorizationCodeResponses,
  type IDToken,
  type TokenEndpointResponse,
  type TokenEndpointResponseHelpers,
  type WithDecryptedResponse,
  calculatePKCECodeChallenge,
} from 'openid-client';

import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import {
  TelegramAuthError,
  TelegramAuthService,
  TelegramStatePayload,
} from './telegram-auth.service';

type Tokens = WithDecryptedResponse<
  TokenEndpointResponse & TokenEndpointResponseHelpers,
  DecryptedAuthorizationCodeResponses
>;

type StubUser = {
  id: number;
  email: string | null;
  username: string | null;
  name: string | null;
  github_id: string | null;
  telegram_id: string | null;
  telegram_user_id: string | null;
};

// Built without discovery, so the tests never touch the network.
const configuration = new Configuration(
  {
    issuer: 'https://oauth.telegram.org',
    authorization_endpoint: 'https://oauth.telegram.org/authorize',
    token_endpoint: 'https://oauth.telegram.org/token',
    jwks_uri: 'https://oauth.telegram.org/jwks',
  },
  'client-id',
  'client-secret',
);

const CALLBACK_URL = 'https://app.example/api/auth/telegram/callback';

function stubConfigService() {
  return {
    getOrThrow: (key: string) => {
      if (key === 'TELEGRAM_CALLBACK_URL') {
        return CALLBACK_URL;
      }

      throw new Error(`Unexpected config key: ${key}`);
    },
  } as unknown as ConfigService;
}

function stubUsersService() {
  const stub = {
    findByTelegramId:
      jest.fn<(telegramId: string) => Promise<StubUser | null>>(),
    findByTelegramUserId:
      jest.fn<(telegramUserId: string) => Promise<StubUser | null>>(),
    create: jest.fn<(createUserDto: unknown) => Promise<StubUser | null>>(),
    setTelegramId:
      jest.fn<(id: number, telegramId: string) => Promise<StubUser | null>>(),
    setTelegramUserId:
      jest.fn<
        (id: number, telegramUserId: string) => Promise<StubUser | null>
      >(),
    mergeTelegramAccounts:
      jest.fn<
        (
          canonicalId: number,
          duplicateId: number,
          telegramUserId: string,
        ) => Promise<StubUser | null>
      >(),
  };

  return stub as unknown as UsersService & {
    findByTelegramId: typeof stub.findByTelegramId;
    findByTelegramUserId: typeof stub.findByTelegramUserId;
    create: typeof stub.create;
    setTelegramId: typeof stub.setTelegramId;
    setTelegramUserId: typeof stub.setTelegramUserId;
    mergeTelegramAccounts: typeof stub.mergeTelegramAccounts;
  };
}

function stubAuthService() {
  return {
    issueTokens: (userId: number) => ({
      accessToken: `access-${userId}`,
      refreshToken: `refresh-${userId}`,
    }),
  } as unknown as AuthService;
}

function fakeTokens(claims: Record<string, unknown> | undefined): Tokens {
  return {
    claims: () => claims as IDToken | undefined,
  } as unknown as Tokens;
}

class StubTelegramAuthService extends TelegramAuthService {
  readonly exchangeCalls: {
    url: URL;
    verifier: string;
    expectedState: string;
  }[] = [];

  constructor(
    configService: ConfigService,
    usersService: UsersService,
    authService: AuthService,
    private readonly nextTokens: () => Promise<Tokens>,
  ) {
    super(configService, usersService, authService);
  }

  protected override async client(): Promise<Configuration> {
    return configuration;
  }

  protected override async exchange(
    url: URL,
    verifier: string,
    expectedState: string,
  ): Promise<Tokens> {
    this.exchangeCalls.push({ url, verifier, expectedState });
    return this.nextTokens();
  }
}

const payload: TelegramStatePayload = {
  state: 'state-1',
  verifier: 'verifier-1',
};

const existingUser: StubUser = {
  id: 7,
  email: 'ada@example.com',
  username: 'ada',
  name: 'Ada',
  github_id: null,
  telegram_id: '123',
  telegram_user_id: null,
};

function buildService(
  nextTokens: () => Promise<Tokens>,
  usersService: UsersService = stubUsersService(),
) {
  return new StubTelegramAuthService(
    stubConfigService(),
    usersService,
    stubAuthService(),
    nextTokens,
  );
}

describe('TelegramAuthService', () => {
  let users: ReturnType<typeof stubUsersService>;

  beforeEach(() => {
    users = stubUsersService();
  });

  describe('getAuthData', () => {
    it('builds the Telegram authorize url with PKCE and returns the binding payload', async () => {
      const service = buildService(() =>
        Promise.resolve(fakeTokens(undefined)),
      );
      const { url, payload: authPayload } = await service.getAuthData();
      const authorizeUrl = new URL(url);

      expect(authorizeUrl.origin).toBe('https://oauth.telegram.org');
      expect(authorizeUrl.searchParams.get('redirect_uri')).toBe(CALLBACK_URL);
      expect(authorizeUrl.searchParams.get('scope')).toBe('openid profile');
      expect(authorizeUrl.searchParams.get('response_type')).toBe('code');
      expect(authorizeUrl.searchParams.get('state')).toBe(authPayload.state);
      expect(authorizeUrl.searchParams.get('code_challenge_method')).toBe(
        'S256',
      );
      expect(authorizeUrl.searchParams.get('code_challenge')).toBe(
        await calculatePKCECodeChallenge(authPayload.verifier),
      );
      expect(authPayload.state).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(authPayload.verifier.length).toBeGreaterThanOrEqual(43);
    });

    it('returns fresh state and verifier on every call', async () => {
      const service = buildService(() =>
        Promise.resolve(fakeTokens(undefined)),
      );
      const first = await service.getAuthData();
      const second = await service.getAuthData();

      expect(second.payload.state).not.toBe(first.payload.state);
      expect(second.payload.verifier).not.toBe(first.payload.verifier);
    });
  });

  describe('signIn', () => {
    it('exchanges the code with PKCE and creates an account keyed by the sub claim', async () => {
      users.findByTelegramId.mockResolvedValue(null);
      const created: StubUser = { ...existingUser, id: 9, email: null };
      users.create.mockResolvedValue(created);
      const service = new StubTelegramAuthService(
        stubConfigService(),
        users,
        stubAuthService(),
        () =>
          Promise.resolve(
            fakeTokens({ sub: '123', name: 'Ada', preferred_username: 'ada' }),
          ),
      );

      const result = await service.signIn(payload, 'code-1', payload.state);

      expect(service.exchangeCalls).toHaveLength(1);
      const [exchange] = service.exchangeCalls;
      expect(exchange.url.href).toBe(
        new URL(`${CALLBACK_URL}?code=code-1&state=${payload.state}`).href,
      );
      expect(exchange.verifier).toBe(payload.verifier);
      expect(exchange.expectedState).toBe(payload.state);
      expect(users.findByTelegramId).toHaveBeenCalledWith('123');
      expect(users.create).toHaveBeenCalledWith({
        email: null,
        telegram_id: '123',
        username: 'ada',
        name: 'Ada',
      });
      expect(result.user.id).toBe(9);
      expect(result.accessToken).toBe('access-9');
      expect(result.refreshToken).toBe('refresh-9');
    });

    it('reuses the existing Telegram account without creating one', async () => {
      users.findByTelegramId.mockResolvedValue(existingUser);
      const service = buildService(
        () =>
          Promise.resolve(
            fakeTokens({ sub: '123', name: 'Ada', preferred_username: 'ada' }),
          ),
        users,
      );

      const result = await service.signIn(payload, 'code-1', payload.state);

      expect(users.create).not.toHaveBeenCalled();
      expect(result.user.id).toBe(existingUser.id);
      expect(result.accessToken).toBe(`access-${existingUser.id}`);
    });

    it('coerces a numeric sub claim to a string', async () => {
      users.findByTelegramId.mockResolvedValue(null);
      users.create.mockResolvedValue({ ...existingUser, id: 9, email: null });
      const service = buildService(
        () => Promise.resolve(fakeTokens({ sub: 123 })),
        users,
      );

      await service.signIn(payload, 'code-1', payload.state);

      expect(users.findByTelegramId).toHaveBeenCalledWith('123');
      expect(users.create).toHaveBeenCalledWith(
        expect.objectContaining({ telegram_id: '123', email: null }),
      );
    });

    it('never matches an account by email', async () => {
      users.findByTelegramId.mockResolvedValue(null);
      users.create.mockResolvedValue({ ...existingUser, id: 9, email: null });
      const service = buildService(
        () =>
          Promise.resolve(
            fakeTokens({
              sub: '123',
              email: 'ada@example.com',
              preferred_username: 'ada',
            }),
          ),
        users,
      );

      await service.signIn(payload, 'code-1', payload.state);

      expect(users.create).toHaveBeenCalledWith({
        email: null,
        telegram_id: '123',
        username: 'ada',
        name: null,
      });
    });

    it('rejects a missing payload, code or state with invalid_state', async () => {
      const service = buildService(
        () => Promise.resolve(fakeTokens(undefined)),
        users,
      );

      await expect(
        service.signIn(undefined, 'code-1', payload.state),
      ).rejects.toMatchObject({ code: 'invalid_state' });
      await expect(
        service.signIn(payload, undefined, payload.state),
      ).rejects.toMatchObject({ code: 'invalid_state' });
      await expect(
        service.signIn(payload, 'code-1', undefined),
      ).rejects.toMatchObject({ code: 'invalid_state' });
      await expect(
        service.signIn(payload, 'code-1', 'other-state'),
      ).rejects.toMatchObject({ code: 'invalid_state' });
      expect(users.findByTelegramId).not.toHaveBeenCalled();
      expect(service.exchangeCalls).toEqual([]);
    });

    it('maps a failed code exchange to telegram_error', async () => {
      const service = buildService(
        () => Promise.reject(new Error('token endpoint failure')),
        users,
      );

      await expect(
        service.signIn(payload, 'code-1', payload.state),
      ).rejects.toMatchObject({ code: 'telegram_error' });
      expect(users.findByTelegramId).not.toHaveBeenCalled();
    });

    it('maps a response without a sub claim to telegram_error', async () => {
      const service = buildService(
        () => Promise.resolve(fakeTokens({ name: 'Ada' })),
        users,
      );

      await expect(
        service.signIn(payload, 'code-1', payload.state),
      ).rejects.toMatchObject({ code: 'telegram_error' });
      expect(users.findByTelegramId).not.toHaveBeenCalled();
    });

    it('does not leak token details in its own errors', async () => {
      const service = buildService(
        () => Promise.reject(new Error('token endpoint failure')),
        users,
      );

      const error = await service
        .signIn(payload, 'code-1', payload.state)
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(TelegramAuthError);
      expect((error as TelegramAuthError).message).toBe('telegram_error');
    });

    it('creates an account with both the sub and numeric id claims', async () => {
      users.findByTelegramId.mockResolvedValue(null);
      users.findByTelegramUserId.mockResolvedValue(null);
      users.create.mockResolvedValue({
        ...existingUser,
        id: 9,
        email: null,
        telegram_user_id: '456',
      });
      const service = buildService(
        () =>
          Promise.resolve(
            fakeTokens({
              sub: '123',
              id: 456,
              name: 'Ada',
              preferred_username: 'ada',
            }),
          ),
        users,
      );

      const result = await service.signIn(payload, 'code-1', payload.state);

      expect(users.findByTelegramUserId).toHaveBeenCalledWith('456');
      expect(users.create).toHaveBeenCalledWith({
        email: null,
        telegram_id: '123',
        telegram_user_id: '456',
        username: 'ada',
        name: 'Ada',
      });
      expect(result.user.telegram_user_id).toBe('456');
    });

    it('backfills telegram_user_id on an existing sub account', async () => {
      const existing = { ...existingUser, telegram_user_id: null };
      users.findByTelegramId.mockResolvedValue(existing);
      users.findByTelegramUserId.mockResolvedValue(null);
      users.setTelegramUserId.mockResolvedValue({
        ...existing,
        telegram_user_id: '456',
      });
      const service = buildService(
        () => Promise.resolve(fakeTokens({ sub: '123', id: 456 })),
        users,
      );

      const result = await service.signIn(payload, 'code-1', payload.state);

      expect(users.setTelegramUserId).toHaveBeenCalledWith(existing.id, '456');
      expect(users.create).not.toHaveBeenCalled();
      expect(result.user.telegram_user_id).toBe('456');
    });

    it('links a bot-created numeric account by setting telegram_id', async () => {
      const botUser: StubUser = {
        ...existingUser,
        id: 11,
        email: null,
        telegram_id: null,
        telegram_user_id: '456',
      };
      users.findByTelegramId.mockResolvedValue(null);
      users.findByTelegramUserId.mockResolvedValue(botUser);
      users.setTelegramId.mockResolvedValue({
        ...botUser,
        telegram_id: '123',
      });
      const service = buildService(
        () => Promise.resolve(fakeTokens({ sub: '123', id: '456' })),
        users,
      );

      const result = await service.signIn(payload, 'code-1', payload.state);

      expect(users.setTelegramId).toHaveBeenCalledWith(11, '123');
      expect(users.create).not.toHaveBeenCalled();
      expect(result.user.id).toBe(11);
      expect(result.user.telegram_id).toBe('123');
    });

    it('merges the bot-created account into the sub account', async () => {
      const existing = { ...existingUser, telegram_user_id: null };
      const botUser: StubUser = {
        ...existingUser,
        id: 11,
        email: null,
        telegram_id: null,
        telegram_user_id: '456',
      };
      users.findByTelegramId.mockResolvedValue(existing);
      users.findByTelegramUserId.mockResolvedValue(botUser);
      users.mergeTelegramAccounts.mockResolvedValue({
        ...existing,
        telegram_user_id: '456',
      });
      const service = buildService(
        () => Promise.resolve(fakeTokens({ sub: '123', id: 456 })),
        users,
      );

      const result = await service.signIn(payload, 'code-1', payload.state);

      expect(users.mergeTelegramAccounts).toHaveBeenCalledWith(
        existing.id,
        botUser.id,
        '456',
      );
      expect(users.create).not.toHaveBeenCalled();
      expect(result.user.id).toBe(existing.id);
      expect(result.user.telegram_user_id).toBe('456');
    });

    it('does not link accounts when the id claim is missing', async () => {
      const existing = { ...existingUser, telegram_user_id: null };
      users.findByTelegramId.mockResolvedValue(existing);
      const service = buildService(
        () => Promise.resolve(fakeTokens({ sub: '123' })),
        users,
      );

      const result = await service.signIn(payload, 'code-1', payload.state);

      expect(users.findByTelegramUserId).not.toHaveBeenCalled();
      expect(users.setTelegramUserId).not.toHaveBeenCalled();
      expect(users.setTelegramId).not.toHaveBeenCalled();
      expect(users.mergeTelegramAccounts).not.toHaveBeenCalled();
      expect(result.user.id).toBe(existing.id);
    });

    it('ignores invalid numeric id claims', async () => {
      for (const id of [0, -5, 0.5, 'not-a-number', '000', '00123']) {
        users.findByTelegramId.mockResolvedValue(null);
        users.create.mockResolvedValue({
          ...existingUser,
          id: 9,
          email: null,
        });
        const service = buildService(
          () => Promise.resolve(fakeTokens({ sub: '123', id })),
          users,
        );

        await service.signIn(payload, 'code-1', payload.state);
      }

      expect(users.findByTelegramUserId).not.toHaveBeenCalled();
      expect(users.create).toHaveBeenCalledTimes(6);
      for (const call of users.create.mock.calls) {
        expect(call[0] as Record<string, unknown>).not.toHaveProperty(
          'telegram_user_id',
        );
      }
    });
  });

  it('exposes the telegram_oauth cookie name', () => {
    const service = new TelegramAuthService(
      stubConfigService(),
      stubUsersService(),
      stubAuthService(),
    );

    expect(service.COOKIE_NAME).toBe('telegram_oauth');
  });
});
