import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { randomBytes } from 'node:crypto';
import {
  type Configuration,
  authorizationCodeGrant,
  buildAuthorizationUrl,
  calculatePKCECodeChallenge,
  discovery,
  randomPKCECodeVerifier,
} from 'openid-client';

import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';

export type TelegramAuthErrorCode = 'invalid_state' | 'telegram_error';

export class TelegramAuthError extends Error {
  constructor(readonly code: TelegramAuthErrorCode) {
    super(code);
  }
}

export type TelegramStatePayload = {
  state: string;
  verifier: string;
};

const ISSUER_URL = new URL('https://oauth.telegram.org');

@Injectable()
export class TelegramAuthService {
  readonly COOKIE_NAME = 'telegram_oauth';

  private configPromise: Promise<Configuration> | null = null;

  constructor(
    private configService: ConfigService,
    private usersService: UsersService,
    private authService: AuthService,
  ) {}

  async getAuthData() {
    const config = await this.client();
    const state = randomBytes(32).toString('base64url');
    const verifier = randomPKCECodeVerifier();
    const codeChallenge = await calculatePKCECodeChallenge(verifier);

    const url = buildAuthorizationUrl(config, {
      redirect_uri: this.configService.getOrThrow<string>(
        'TELEGRAM_CALLBACK_URL',
      ),
      scope: 'openid profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    return {
      url: url.toString(),
      payload: { state, verifier } satisfies TelegramStatePayload,
    };
  }

  async signIn(
    payload: TelegramStatePayload | undefined,
    code: string | undefined,
    state: string | undefined,
  ) {
    if (!payload || !code || !state || payload.state !== state) {
      throw new TelegramAuthError('invalid_state');
    }

    const url = new URL(
      this.configService.getOrThrow<string>('TELEGRAM_CALLBACK_URL'),
    );
    url.searchParams.set('code', code);
    url.searchParams.set('state', state);

    const tokens = await this.exchange(
      url,
      payload.verifier,
      payload.state,
    ).catch(() => {
      throw new TelegramAuthError('telegram_error');
    });

    const claims = tokens.claims();
    const telegramId = claims?.sub != null ? String(claims.sub) : null;

    if (!telegramId) {
      throw new TelegramAuthError('telegram_error');
    }

    const name = typeof claims?.name === 'string' ? claims.name : null;
    const username =
      typeof claims?.preferred_username === 'string'
        ? claims.preferred_username
        : null;

    let user = await this.usersService.findByTelegramId(telegramId);

    if (!user) {
      user = await this.usersService.create({
        email: null,
        telegram_id: telegramId,
        username,
        name,
      });
    }

    return {
      user,
      ...this.authService.issueTokens(user.id),
    };
  }

  protected async client(): Promise<Configuration> {
    this.configPromise ??= discovery(
      ISSUER_URL,
      this.configService.getOrThrow<string>('TELEGRAM_CLIENT_ID'),
      this.configService.getOrThrow<string>('TELEGRAM_CLIENT_SECRET'),
    ).catch((error: unknown) => {
      // A failed discovery must not be cached: the next call retries it.
      this.configPromise = null;
      throw error;
    });

    return this.configPromise;
  }

  protected async exchange(url: URL, verifier: string, expectedState: string) {
    const config = await this.client();

    return authorizationCodeGrant(config, url, {
      pkceCodeVerifier: verifier,
      expectedState,
    });
  }
}
