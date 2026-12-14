import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {} from 'temporal-spec/global';

import { PrismaService } from '../prisma/prisma.service.js';
import { LiveKitService } from './livekit.service.js';
import {
  GUEST_IDENTITY_PATTERN,
  accountName,
  canIssueToken,
  createMeetingId,
  isMeetingExpired,
  isMeetingId,
  meetingExpiresAt,
  moderationId,
  userIdentity,
} from './meeting-rules.js';

const GUEST_NAME_MAX_LENGTH = 40;

function instantFromDate(date: Date): Temporal.Instant {
  return Temporal.Instant.fromEpochMilliseconds(date.getTime());
}

function dateFromInstant(instant: Temporal.Instant): Date {
  return new Date(instant.epochMilliseconds);
}

export type MeetingUser = {
  id: number;
  email: string | null;
  name: string | null;
  username: string | null;
};

@Injectable()
export class MeetingsService {
  private readonly logger = new Logger(MeetingsService.name);
  private readonly frontendUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly livekit: LiveKitService,
    configService: ConfigService,
  ) {
    this.frontendUrl = configService
      .getOrThrow<string>('FRONTEND_URL')
      .replace(/\/$/, '');
  }

  async create(hostId: number) {
    const id = createMeetingId();
    const createdAt = new Date();
    const expiresAt = meetingExpiresAt(createdAt);

    await this.prisma.db.Meeting.create({
      id,
      hostId,
      createdAt: instantFromDate(createdAt),
      expiresAt: instantFromDate(expiresAt),
    });

    return {
      id,
      url: `${this.frontendUrl}/m/${id}`,
      expiresAt,
    };
  }

  async activeMeeting(id: string) {
    if (!isMeetingId(id)) {
      throw new NotFoundException('meeting_not_found');
    }

    const meeting = await this.prisma.db.Meeting.first({ id });

    if (!meeting) {
      throw new NotFoundException('meeting_not_found');
    }

    if (isMeetingExpired(dateFromInstant(meeting.expiresAt), new Date())) {
      await this.deleteMeeting(meeting.id);
      throw new NotFoundException('meeting_not_found');
    }

    return meeting;
  }

  async issueToken(input: {
    meetingId: string;
    user?: MeetingUser | null;
    displayName?: string;
    guestIdentity?: string;
  }) {
    const participant = this.participant(
      input.user,
      input.displayName,
      input.guestIdentity,
    );
    const meeting = await this.activeMeeting(input.meetingId);
    const id = moderationId(meeting.id, participant.identity);
    await this.checkAdmission(id);
    const identities = await this.livekit.participantIdentities(meeting.id);

    // A block can land while LiveKit is listing participants.
    await this.checkAdmission(id);
    if (!canIssueToken(identities, participant.identity)) {
      throw new ConflictException('meeting_full');
    }

    const token = await this.livekit.createToken({
      room: meeting.id,
      identity: participant.identity,
      name: participant.name,
    });
    // Removal can revoke prior tokens before signing finishes.
    await this.checkAdmission(id);

    return {
      token,
      livekitUrl: this.livekit.url(),
    };
  }

  private async checkAdmission(id: string) {
    const moderation = this.prisma.db.MeetingModeration;
    const entry = await moderation.first({ id });
    if (!entry?.blocked) return;
    if (!entry.requested) {
      await moderation
        .where({ id, blocked: true, requested: false })
        .update({ requested: true });
    }
    throw new ForbiddenException('join_requested');
  }

  async purgeExpired(now = new Date()) {
    const expired = await this.prisma.db.Meeting.where((meeting) =>
      meeting.expiresAt.lte(instantFromDate(now)),
    ).all();

    for (const meeting of expired) {
      try {
        await this.deleteMeeting(meeting.id);
      } catch {
        this.logger.error(`Failed to delete expired meeting ${meeting.id}`);
      }
    }
  }

  private participant(
    user: MeetingUser | null | undefined,
    displayName: string | undefined,
    guestIdentity?: string,
  ) {
    if (user) {
      return {
        identity: userIdentity(user.id),
        name: accountName(user),
      };
    }

    const name = displayName?.trim() ?? '';

    if (!name || name.length > GUEST_NAME_MAX_LENGTH) {
      throw new BadRequestException('display_name_required');
    }

    if (!guestIdentity || !GUEST_IDENTITY_PATTERN.test(guestIdentity)) {
      throw new ForbiddenException();
    }
    return { identity: guestIdentity, name };
  }

  private async deleteMeeting(id: string) {
    await this.prisma.db.MeetingModeration.where({
      meetingId: id,
    }).deleteAndCount();

    if (this.livekit.isConfigured()) {
      await this.livekit.deleteRoom(id);
    }

    await this.prisma.db.Meeting.where({ id }).delete();
  }
}
