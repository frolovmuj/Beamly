import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';

import { jest } from '@jest/globals';
import type { Request, Response } from 'express';

import type { UsersService } from '../users/users.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import type { GithubAuthService } from './github-auth.service.js';
import type { TelegramAuthService } from './telegram-auth.service.js';

describe('AuthController', () => {
  const session = { user: { id: 1 }, accessToken: 'access' };
  const issue = async () => ({ ...session, refreshToken: 'refresh' });
  const auth = Object.assign(
    new AuthService({} as JwtService, {} as UsersService),
    {
      signIn: issue,
      signUp: issue,
      getNewTokens: issue,
    },
  );
  const telegram = { COOKIE_NAME: 'state', signIn: jest.fn(issue) };
  const controller = new AuthController(
    auth,
    {} as GithubAuthService,
    telegram as unknown as TelegramAuthService,
    { getOrThrow: () => '/' } as unknown as ConfigService,
  );

  it.each(['login', 'register', 'updateTokens'] as const)(
    'sets the refresh token only in a cookie on %s',
    async (action) => {
      const res = { cookie: jest.fn() } as unknown as Response;
      const dto = {
        name: 'Test',
        email: 'test@example.com',
        password: 'example',
      };
      const body =
        action === 'updateTokens'
          ? await controller.updateTokens(
              { cookies: { refreshToken: 'old' } } as unknown as Request,
              res,
            )
          : await controller[action](dto, res);
      expect(body).toStrictEqual(session);
      expect(res.cookie).toHaveBeenCalledWith(
        'refreshToken',
        'refresh',
        expect.objectContaining({ httpOnly: true, path: '/', sameSite: 'lax' }),
      );
    },
  );

  it('expires the cookie when refresh credentials are missing', async () => {
    const res = { cookie: jest.fn() } as unknown as Response;
    await expect(
      controller.updateTokens({ cookies: {} } as unknown as Request, res),
    ).rejects.toThrow(UnauthorizedException);
    expect(res.cookie).toHaveBeenCalledWith(
      'refreshToken',
      '',
      expect.objectContaining({ expires: new Date(0) }),
    );
  });

  const valid = { state: 's', verifier: 'v' };
  it.each([
    [JSON.stringify(valid), valid],
    [undefined, undefined],
    [1, undefined],
    ['{', undefined],
    ['null', undefined],
    ['{"state":"s","verifier":2}', undefined],
  ] as const)(
    'validates the Telegram state cookie %p',
    async (state, expected) => {
      const res = {
        clearCookie: jest.fn(),
        cookie: jest.fn(),
        redirect: jest.fn(),
      } as unknown as Response;
      await controller.telegramCallback(
        { cookies: { state } } as unknown as Request,
        res,
        'code',
        's',
      );
      expect(telegram.signIn).toHaveBeenLastCalledWith(expected, 'code', 's');
    },
  );
});
