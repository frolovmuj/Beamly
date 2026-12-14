import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import type { Request, Response } from 'express';
import { createHmac } from 'node:crypto';

import {
  GUEST_IDENTITY_PATTERN,
  MEETING_LIFETIME_MS,
} from './meeting-rules.js';

const COOKIE = 'meeting_guest';

@Injectable()
export class GuestIdentityService {
  private readonly secret: Buffer;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    // Account JWTs must never accept a meeting cookie as a bearer token.
    this.secret = createHmac('sha256', config.getOrThrow<string>('JWT_SECRET'))
      .update('meeting-guest')
      .digest();
  }

  private options(meetingId: string) {
    return {
      secret: this.secret,
      issuer: `meeting-guest:${meetingId}`,
      audience: `meeting:${meetingId}`,
    };
  }

  read(req: Request, meetingId: string): string | undefined {
    if (req.method === 'POST' && !req.is('application/json')) {
      throw new ForbiddenException();
    }

    const cookie = req.cookies?.[COOKIE];
    if (typeof cookie !== 'string') return;

    try {
      const payload = this.jwt.verify(cookie, {
        ...this.options(meetingId),
        algorithms: ['HS256'],
        maxAge: MEETING_LIFETIME_MS / 1000,
      });
      if (
        typeof payload.sub === 'string' &&
        GUEST_IDENTITY_PATTERN.test(payload.sub) &&
        !('userId' in payload)
      ) {
        return payload.sub;
      }
    } catch {
      return;
    }
  }

  write(res: Response, meetingId: string, identity: string) {
    const token = this.jwt.sign(
      { sub: identity },
      {
        ...this.options(meetingId),
        expiresIn: MEETING_LIFETIME_MS / 1000,
      },
    );
    res.cookie(COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: `/api/meetings/${meetingId}`,
      maxAge: MEETING_LIFETIME_MS,
    });
  }
}
