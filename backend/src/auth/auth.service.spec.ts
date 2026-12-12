import type { JwtService } from '@nestjs/jwt';

import { jest } from '@jest/globals';
import * as bcrypt from 'bcrypt';

import type { UsersService } from '../users/users.service.js';
import { AuthService, refreshTokenCookieOptions } from './auth.service.js';

describe('refreshTokenCookieOptions', () => {
  const previousNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = previousNodeEnv;
  });

  it('marks the cookie secure only in production', () => {
    const expires = new Date('2026-01-01T00:00:00.000Z');

    process.env.NODE_ENV = 'production';
    expect(refreshTokenCookieOptions(expires).secure).toBe(true);

    process.env.NODE_ENV = 'development';
    expect(refreshTokenCookieOptions(expires).secure).toBe(false);
  });
});

describe('public session user', () => {
  const publicUser = {
    id: 1,
    name: 'Test',
    username: 'test',
    email: 'test@example.com',
    createdAt: new Date(0),
    updatedAt: new Date(1),
  };
  const credentials = { email: publicUser.email, password: 'example' };
  const user = {
    ...publicUser,
    password: bcrypt.hashSync(credentials.password, 4),
    github_id: '1',
    telegram_id: '2',
    telegram_user_id: '3',
    privateField: true,
  };
  const create = jest.fn(
    async (_input: Parameters<UsersService['create']>[0]) => user,
  );
  const auth = new AuthService(
    {
      sign: () => 'test',
      verifyAsync: async () => ({ userId: user.id }),
    } as unknown as JwtService,
    {
      findById: async () => user,
      findByEmail: async (email: string) =>
        email === user.email ? user : null,
      create,
    } as unknown as UsersService,
  );

  it('excludes credentials and provider IDs on refresh', async () => {
    const session = await auth.getNewTokens('test');
    expect(session.user).toStrictEqual(publicUser);
  });

  it('returns only public fields on login', async () => {
    const session = await auth.signIn(credentials);
    expect(session.user).toStrictEqual(publicUser);
  });

  it('returns only public fields on registration', async () => {
    const session = await auth.signUp({
      ...credentials,
      name: publicUser.name,
      email: 'new@example.com',
    });
    expect(session.user).toStrictEqual(publicUser);
  });

  it('passes only email, name and a hashed password to create', async () => {
    const registration = {
      ...credentials,
      email: 'new@example.com',
      name: publicUser.name,
      github_id: '1',
      telegram_id: '2',
      telegram_user_id: '3',
    };
    create.mockClear();
    await auth.signUp(registration);

    expect(create).toHaveBeenCalledTimes(1);
    const [input] = create.mock.calls[0];
    expect(Object.keys(input).sort()).toEqual(['email', 'name', 'password']);
    expect(input.email).toBe(registration.email);
    expect(input.name).toBe(registration.name);
    const matches = await bcrypt.compare(registration.password, input.password!);
    expect(matches).toBe(true);
  });
});
