import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';

import type { Request } from 'express';

import { MuteDto, RoleDto, TargetDto } from './dto/moderation.dto.js';
import { GuestIdentityService } from './guest-identity.service.js';
import { userIdentity } from './meeting-rules.js';
import { ModerationService } from './moderation.service.js';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard.js';

type ActorRequest = Request & { user?: { id: number } };

@Controller('meetings/:id')
@UseGuards(OptionalJwtAuthGuard, ThrottlerGuard)
@SkipThrottle({ 'create-meeting': true, 'issue-token': true })
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
export class ModerationController {
  constructor(
    private readonly moderation: ModerationService,
    private readonly guests: GuestIdentityService,
  ) {}

  private actor(req: ActorRequest, id: string) {
    if (req.user) return userIdentity(req.user.id);
    const identity = this.guests.read(req, id);
    if (!identity) throw new ForbiddenException();
    return identity;
  }

  @Get('moderation')
  @Header('Cache-Control', 'no-store')
  @SkipThrottle({ moderation: true })
  state(@Param('id') id: string, @Req() req: ActorRequest) {
    return this.moderation.state(id, this.actor(req, id));
  }

  @Post('mute')
  @HttpCode(204)
  mute(
    @Param('id') id: string,
    @Req() req: ActorRequest,
    @Body() body: MuteDto,
  ) {
    return this.moderation.mute(id, this.actor(req, id), body);
  }

  @Post('remove')
  @HttpCode(204)
  remove(
    @Param('id') id: string,
    @Req() req: ActorRequest,
    @Body() body: TargetDto,
  ) {
    return this.moderation.remove(id, this.actor(req, id), body.identity);
  }

  @Post('role')
  @HttpCode(204)
  role(
    @Param('id') id: string,
    @Req() req: ActorRequest,
    @Body() body: RoleDto,
  ) {
    return this.moderation.setRole(id, this.actor(req, id), body);
  }

  @Post('unblock')
  @HttpCode(204)
  unblock(
    @Param('id') id: string,
    @Req() req: ActorRequest,
    @Body() body: TargetDto,
  ) {
    return this.moderation.unblock(id, this.actor(req, id), body.identity);
  }
}
