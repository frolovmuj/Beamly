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
    create: jest.fn<(createUserDto: unknown) => Promise<StubUser | null>>(),
  };

  return stub as unknown as UsersService & {
    findByTelegramId: typeof stub.findByTelegramId;
    create: typeof stub.create;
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
