import {
  Body,
  Controller,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';

import type { Request, Response } from 'express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { IssueTokenDto } from './dto/issue-token.dto.js';
import { GuestIdentityService } from './guest-identity.service.js';
import { createGuestIdentity } from './meeting-rules.js';
import { createMeetingTracker } from './meeting-throttle.js';
import { type MeetingUser, MeetingsService } from './meetings.service.js';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard.js';

type RequestWithUser = Request & {
  user?: MeetingUser;
};

@Controller('meetings')
@SkipThrottle({ moderation: true })
export class MeetingsController {
  constructor(
    private readonly meetingsService: MeetingsService,
    private readonly guests: GuestIdentityService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, ThrottlerGuard)
  @SkipThrottle({ 'issue-token': true })
  @Throttle({
    'create-meeting': {
      getTracker: createMeetingTracker,
    },
  })
  create(@Req() req: RequestWithUser) {
    if (!req.user) {
      throw new UnauthorizedException();
    }

    return this.meetingsService.create(req.user.id);
  }

  @Post(':id/token')
  @UseGuards(OptionalJwtAuthGuard, ThrottlerGuard)
  @SkipThrottle({ 'create-meeting': true })
  async issueToken(
    @Param('id') id: string,
    @Body() body: IssueTokenDto,
    @Req() req: RequestWithUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const existing = req.user ? undefined : this.guests.read(req, id);
    const guestIdentity = req.user
      ? undefined
      : (existing ?? createGuestIdentity());
    const access = await this.meetingsService.issueToken({
      meetingId: id,
      user: req.user,
      displayName: body?.displayName,
      guestIdentity,
    });
    if (guestIdentity && !existing) {
      this.guests.write(res, id, guestIdentity);
    }
    return access;
  }
}
