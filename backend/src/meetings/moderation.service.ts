import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import type { MuteDto, RoleDto } from './dto/moderation.dto.js';
import { LiveKitService } from './livekit.service.js';
import { moderationId, userIdentity } from './meeting-rules.js';
import { MeetingsService } from './meetings.service.js';

@Injectable()
export class ModerationService {
  constructor(
    private readonly meetings: MeetingsService,
    private readonly prisma: PrismaService,
    private readonly livekit: LiveKitService,
  ) {}

  private async access(meetingId: string, actor: string) {
    const meeting = await this.meetings.activeMeeting(meetingId);
    const hostIdentity = userIdentity(meeting.hostId);
    const host = actor === hostIdentity;
    if (!host && !(await this.livekit.participant(meetingId, actor))) {
      throw new ForbiddenException();
    }

    const entries = await this.prisma.db.MeetingModeration.where({
      meetingId,
    }).all();
    const entry = entries.find((row) => row.identity === actor);
    if (entry?.blocked) throw new ForbiddenException();
    const role = host ? 'host' : entry ? 'moderator' : 'participant';
    return { role, hostIdentity, entries };
  }

  async state(meetingId: string, actor: string) {
    const { role, hostIdentity, entries } = await this.access(meetingId, actor);
    return {
      role,
      hostIdentity,
      moderators: entries
        .filter((row) => !row.blocked)
        .map((row) => row.identity),
      blocked:
        role === 'participant'
          ? []
          : entries
              .filter((row) => row.blocked)
              .map(({ identity, name, requested }) => ({
                identity,
                name,
                requested,
              })),
    };
  }

  private async authorize(
    meetingId: string,
    actor: string,
    identity: string,
    action: 'mute' | 'remove' | 'role' | 'unblock',
  ) {
    const { role, hostIdentity, entries } = await this.access(meetingId, actor);
    if (
      role === 'participant' ||
      identity === actor ||
      identity === hostIdentity
    ) {
      throw new ForbiddenException();
    }

    const target = entries.find((row) => row.identity === identity);
    if (role !== 'host' && (action === 'role' || target?.blocked === false)) {
      throw new ForbiddenException();
    }
    if (target?.blocked && action !== 'unblock' && action !== 'remove') {
      throw new ForbiddenException();
    }
    return role;
  }

  private async liveTarget(meetingId: string, identity: string) {
    const participant = await this.livekit.participant(meetingId, identity);
    if (!participant) throw new NotFoundException('participant_not_found');
    return participant;
  }

  async mute(meetingId: string, actor: string, { identity, source }: MuteDto) {
    await this.authorize(meetingId, actor, identity, 'mute');
    const target = await this.liveTarget(meetingId, identity);
    await this.livekit.mute(meetingId, target, source);
  }

  async remove(meetingId: string, actor: string, identity: string) {
    const role = await this.authorize(meetingId, actor, identity, 'remove');
    const { name } = await this.liveTarget(meetingId, identity);
    const id = moderationId(meetingId, identity);
    const entry = await this.prisma.db.MeetingModeration.upsert({
      create: {
        id,
        meetingId,
        identity,
        name,
        blocked: true,
        requested: false,
      },
      // Only a host may overwrite a concurrent promotion. Preserve pending requests on retry.
      update: role === 'host' ? { blocked: true, name } : {},
    });
    if (!entry.blocked) throw new ForbiddenException();
    await this.livekit.removeParticipant(meetingId, identity);
  }

  async setRole(
    meetingId: string,
    actor: string,
    { identity, moderator }: RoleDto,
  ) {
    await this.authorize(meetingId, actor, identity, 'role');
    const { name } = await this.liveTarget(meetingId, identity);
    const id = moderationId(meetingId, identity);
    const rows = this.prisma.db.MeetingModeration;
    if (!moderator) {
      await rows.where({ id, blocked: false }).delete();
      return;
    }

    const entry = await rows.upsert({
      create: {
        id,
        meetingId,
        identity,
        name,
        blocked: false,
        requested: false,
      },
      update: {},
    });
    if (entry.blocked) throw new ForbiddenException();
  }

  async unblock(meetingId: string, actor: string, identity: string) {
    await this.authorize(meetingId, actor, identity, 'unblock');
    const id = moderationId(meetingId, identity);
    await this.prisma.db.MeetingModeration.where({
      id,
      blocked: true,
    }).delete();
  }
}
