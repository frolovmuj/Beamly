import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import { jest } from '@jest/globals';
import type { CookieOptions, Request, Response } from 'express';
import { randomBytes } from 'node:crypto';

import { GuestIdentityService } from './guest-identity.service.js';
import {
  MEETING_LIFETIME_MS,
  createGuestIdentity,
  createMeetingId,
} from './meeting-rules.js';

const secret = randomBytes(32).toString('hex');
const jwt = new JwtService({ secret });
const guests = new GuestIdentityService(
  jwt,
  new ConfigService({ JWT_SECRET: secret }),
);
const meetingId = createMeetingId();
const identity = createGuestIdentity();

function issue(sub = identity) {
  const cookie =
    jest.fn<(name: string, value: string, options: CookieOptions) => void>();
  guests.write({ cookie } as unknown as Response, meetingId, sub);
  const [name, value, options] = cookie.mock.calls[0];
  const req = {
    cookies: { [name]: value },
    method: 'GET',
  } as unknown as Request;
  return { req, options, value, name };
}

describe('meeting guest identity', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('scopes the signed cookie to one meeting and separates guest and account JWTs', () => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      NODE_ENV: 'production',
    });
    const { req, options, value } = issue();
    expect(options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: `/api/meetings/${meetingId}`,
      maxAge: MEETING_LIFETIME_MS,
    });
    expect(jwt.decode(value)).not.toHaveProperty('userId');
    expect(() => jwt.verify(value)).toThrow();
    expect(guests.read(req, meetingId)).toBe(identity);
    expect(guests.read(req, createMeetingId())).toBeUndefined();
  });

  it('rejects invalid identities, forged signatures and account tokens', () => {
    const { req, name, value } = issue();
    for (const token of [
      value + 'bad',
      jwt.sign({ userId: 1, sub: identity }),
      issue('user:1').value,
      issue('guest:short').value,
    ]) {
      req.cookies[name] = token;
      expect(guests.read(req, meetingId)).toBeUndefined();
    }
  });

  it('expires within three days', () => {
    jest.useFakeTimers();
    const { req } = issue();
    jest.advanceTimersByTime(MEETING_LIFETIME_MS);
    expect(guests.read(req, meetingId)).toBeUndefined();
  });

  it('requires JSON before using a cookie to mutate state', () => {
    const { req } = issue();
    req.method = 'POST';
    req.is = () => false;
    expect(() => guests.read(req, meetingId)).toThrow(ForbiddenException);
    req.is = (type) => (type === 'application/json' ? type : false);
    expect(guests.read(req, meetingId)).toBe(identity);
  });
});
