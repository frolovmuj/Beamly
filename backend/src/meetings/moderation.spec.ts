import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import { jest } from '@jest/globals';
import { validateSync } from 'class-validator';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import 'temporal-polyfill/full/global';

import type { PrismaService } from '../prisma/prisma.service.js';
import { MuteDto, RoleDto, TargetDto } from './dto/moderation.dto.js';
import { GuestIdentityService } from './guest-identity.service.js';
import type { LiveKitService } from './livekit.service.js';
import {
  createGuestIdentity,
  createMeetingId,
  moderationId,
} from './meeting-rules.js';

jest.unstable_mockModule('../prisma/prisma.service.js', () => ({
  PrismaService: class {},
}));
const { MeetingsController } = await import('./meetings.controller.js');
const { MeetingsService } = await import('./meetings.service.js');
const { ModerationController } = await import('./moderation.controller.js');
const { ModerationService } = await import('./moderation.service.js');

const id = createMeetingId();
const host = 'user:1';
const member = 'user:2';
const guest = createGuestIdentity();
const user = { id: 2, name: 'Ada', username: null, email: null };

type Row = {
  id: string;
  meetingId: string;
  identity: string;
  name: string;
  blocked: boolean;
  requested: boolean;
};

function setup() {
  const entries = new Map<string, Row>();
  const meeting = {
    id,
    hostId: 1,
    expiresAt: Temporal.Now.instant().add({ hours: 2 }),
  };
  const deleteMeeting = jest.fn();
  const update = jest.fn();
  const db = {
    Meeting: {
      first: async () => meeting,
      where: () => ({ delete: deleteMeeting }),
    },
    MeetingModeration: {
      first: async ({ id }: { id: string }) => entries.get(id),
      where: (filter: Partial<Row>) => {
        const rows = [...entries.values()].filter((row) =>
          Object.entries(filter).every(
            ([key, value]) => row[key as keyof Row] === value,
          ),
        );
        return {
          all: async () => rows,
          delete: () => rows[0] && entries.delete(rows[0].id),
          deleteAndCount: () => rows.forEach((row) => entries.delete(row.id)),
          update: (data: Partial<Row>) => {
            update(data);
            if (rows[0]) Object.assign(rows[0], data);
          },
        };
      },
      upsert: async ({
        create,
        update,
      }: {
        create: Row;
        update: Partial<Row>;
      }) => {
        const current = entries.get(create.id);
        const row = current ? { ...current, ...update } : create;
        entries.set(row.id, row);
        return row;
      },
    },
  };
  const live = new Set([member, guest]);
  const sdk = {
    participant: jest.fn(async (_room: string, identity: string) =>
      live.has(identity)
        ? { identity, name: 'Live name', metadata: '{"role":"host"}' }
        : null,
    ),
    mute: jest.fn(),
    removeParticipant: jest.fn<LiveKitService['removeParticipant']>(),
    participantIdentities: jest.fn(async () => [...live]),
    createToken: jest.fn<LiveKitService['createToken']>(),
    url: () => 'wss://example.test',
    isConfigured: () => true,
    deleteRoom: jest.fn(),
  };
  const prisma = { db } as unknown as PrismaService;
  const livekit = sdk as unknown as LiveKitService;
  const config = new ConfigService({
    FRONTEND_URL: 'https://example.test',
    JWT_SECRET: randomBytes(32).toString('hex'),
  });
  const meetings = new MeetingsService(prisma, livekit, config);
  const service = new ModerationService(meetings, prisma, livekit);
  const guests = new GuestIdentityService(new JwtService(), config);
  const controller = new ModerationController(service, guests);
  const tokens = new MeetingsController(meetings, guests);
  return {
    entries,
    meeting,
    deleteMeeting,
    update,
    live,
    sdk,
    meetings,
    service,
    controller,
    tokens,
  };
}

describe('meeting moderation', () => {
  it('requires membership except for the host, ignores metadata and hides blocks from regular participants', async () => {
    const { service, live } = setup();
    await service.remove(id, host, guest);
    expect(await service.state(id, host)).toEqual({
      role: 'host',
      hostIdentity: host,
      moderators: [],
      blocked: [{ identity: guest, name: 'Live name', requested: false }],
    });
    expect(await service.state(id, member)).toEqual({
      role: 'participant',
      hostIdentity: host,
      moderators: [],
      blocked: [],
    });
    await expect(service.state(id, guest)).rejects.toThrow(ForbiddenException);
    live.delete(member);
    await expect(service.state(id, member)).rejects.toThrow(ForbiddenException);
  });

  it('rejects forged identities, actions and roles', () => {
    const { controller } = setup();
    const forged = {
      method: 'GET',
      cookies: { meeting_guest: host },
      role: 'host',
    } as unknown as Request;
    expect(() => controller.state(id, forged)).toThrow(ForbiddenException);
    for (const body of [
      Object.assign(new TargetDto(), { identity: 'guest:bad' }),
      Object.assign(new MuteDto(), { identity: guest, source: 'screen_share' }),
      Object.assign(new MuteDto(), {
        identity: guest,
        source: 'camera',
        trackSid: 'screen',
        role: 'host',
      }),
      Object.assign(new RoleDto(), { identity: member, moderator: 'false' }),
    ]) {
      expect(
        validateSync(body, { whitelist: true, forbidNonWhitelisted: true })
          .length,
      ).toBeGreaterThan(0);
    }
  });

  it('forbids regular users, self or host targets and delegated role changes', async () => {
    const { service, sdk } = setup();
    await expect(
      service.mute(id, member, { identity: guest, source: 'camera' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.remove(id, member, guest)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.unblock(id, member, guest)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.setRole(id, member, { identity: guest, moderator: true }),
    ).rejects.toThrow(ForbiddenException);
    await service.setRole(id, host, { identity: guest, moderator: true });
    await expect(
      service.setRole(id, guest, { identity: member, moderator: true }),
    ).rejects.toThrow(ForbiddenException);
    for (const identity of [guest, host]) {
      await expect(service.remove(id, guest, identity)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(
        service.mute(id, guest, { identity, source: 'camera' }),
      ).rejects.toThrow(ForbiddenException);
    }
    await expect(
      service.setRole(id, host, { identity: host, moderator: true }),
    ).rejects.toThrow(ForbiddenException);
    expect(sdk.removeParticipant).not.toHaveBeenCalled();
    expect(sdk.mute).not.toHaveBeenCalled();
  });

  it('only lets the host moderate or demote moderators, and only while live', async () => {
    const { service, sdk, live } = setup();
    for (const identity of [member, guest]) {
      await service.setRole(id, host, { identity, moderator: true });
    }
    expect((await service.state(id, guest)).moderators).toEqual([
      member,
      guest,
    ]);
    await expect(service.remove(id, guest, member)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.mute(id, guest, { identity: member, source: 'camera' }),
    ).rejects.toThrow(ForbiddenException);
    await service.mute(id, host, { identity: member, source: 'camera' });
    expect(sdk.mute).toHaveBeenCalledWith(
      id,
      expect.objectContaining({ identity: member }),
      'camera',
    );
    live.delete(member);
    await expect(
      service.setRole(id, host, { identity: member, moderator: false }),
    ).rejects.toThrow(NotFoundException);
    await expect(service.remove(id, host, member)).rejects.toThrow(
      NotFoundException,
    );
    live.add(member);
    await service.setRole(id, host, { identity: member, moderator: false });
    expect((await service.state(id, member)).role).toBe('participant');
    await service.mute(id, guest, { identity: member, source: 'microphone' });
    await service.remove(id, guest, member);
    expect(sdk.removeParticipant).toHaveBeenCalledWith(id, member);
    live.delete(guest);
    await expect(service.unblock(id, guest, member)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('persists blocks before removal, retries safely and records a single request before capacity checks', async () => {
    const { service, meetings, entries, sdk, update, live } = setup();
    await service.setRole(id, host, { identity: member, moderator: true });
    await service.setRole(id, host, { identity: guest, moderator: true });
    sdk.removeParticipant.mockImplementationOnce(async () => {
      expect(entries.get(moderationId(id, member))?.blocked).toBe(true);
      throw new Error('removal failed');
    });
    await expect(service.remove(id, host, member)).rejects.toThrow(
      'removal failed',
    );
    await expect(
      service.setRole(id, host, { identity: member, moderator: true }),
    ).rejects.toThrow(ForbiddenException);
    for (let attempt = 0; attempt < 2; attempt++) {
      await expect(
        meetings.issueToken({ meetingId: id, user }),
      ).rejects.toMatchObject({
        status: 403,
        message: 'join_requested',
      });
    }
    expect(update).toHaveBeenCalledTimes(1);
    expect(sdk.participantIdentities).not.toHaveBeenCalled();
    expect(sdk.createToken).not.toHaveBeenCalled();
    await service.remove(id, host, member);
    expect(sdk.removeParticipant).toHaveBeenCalledTimes(2);
    expect(await service.state(id, guest)).toMatchObject({
      role: 'moderator',
      moderators: [guest],
      blocked: [{ identity: member, name: 'Live name', requested: true }],
    });
    live.delete(member);
    await service.unblock(id, guest, member);
    expect(entries.has(moderationId(id, member))).toBe(false);
    await meetings.issueToken({ meetingId: id, user });
    expect(sdk.createToken).toHaveBeenCalledWith({
      room: id,
      identity: member,
      name: user.name,
    });
  });

  it('catches a block during the capacity lookup before minting a token', async () => {
    const { sdk, meetings, service } = setup();
    sdk.participantIdentities.mockImplementationOnce(async () => {
      await service.remove(id, host, member);
      return [];
    });
    await expect(meetings.issueToken({ meetingId: id, user })).rejects.toThrow(
      'join_requested',
    );
    expect(sdk.createToken).not.toHaveBeenCalled();
  });

  it('reuses the verified guest across requests, validates names and prioritizes accounts', async () => {
    const { tokens, controller, service, sdk, live } = setup();
    const req = {
      method: 'POST',
      cookies: {},
      is: () => true,
    } as unknown as Request;
    const cookie = jest.fn((name: string, value: string) => {
      req.cookies[name] = value;
    });
    const res = { cookie } as unknown as Response;
    const body = { displayName: '  Guest  ', identity: host };
    await expect(
      tokens.issueToken(id, { displayName: '  ' }, req, res),
    ).rejects.toThrow(BadRequestException);
    expect(cookie).not.toHaveBeenCalled();
    await tokens.issueToken(id, body, req, res);
    const { identity, name } = sdk.createToken.mock.calls[0][0];
    expect(name).toBe('Guest');
    expect(identity).toMatch(/^guest:[A-Za-z0-9_-]{22}$/);
    live.add(identity);
    await service.setRole(id, host, { identity, moderator: true });
    expect((await controller.state(id, req)).role).toBe('moderator');
    await controller.remove(id, req, { identity: guest });
    await service.remove(id, host, identity);
    await expect(tokens.issueToken(id, body, req, res)).rejects.toThrow(
      'join_requested',
    );
    await service.unblock(id, host, identity);
    await tokens.issueToken(id, body, req, res);
    expect(sdk.createToken.mock.calls[1][0].identity).toBe(identity);
    await service.setRole(id, host, { identity, moderator: true });
    req.user = user;
    await tokens.issueToken(id, body, req, res);
    expect(sdk.createToken.mock.calls[2][0].identity).toBe(member);
    expect((await controller.state(id, req)).role).toBe('participant');
    expect(cookie).toHaveBeenCalledTimes(1);
  });

  it('rejects expired meetings on every path and deletes all their moderation rows', async () => {
    const { service, meetings, sdk, meeting, entries, deleteMeeting } = setup();
    await service.setRole(id, host, { identity: guest, moderator: true });
    await service.remove(id, host, member);
    meeting.expiresAt = Temporal.Now.instant();
    for (const operation of [
      () => service.state(id, host),
      () => service.mute(id, host, { identity: guest, source: 'camera' }),
      () => service.remove(id, host, guest),
      () => service.setRole(id, host, { identity: guest, moderator: false }),
      () => service.unblock(id, host, member),
      () => meetings.issueToken({ meetingId: id, user }),
    ]) {
      await expect(operation()).rejects.toThrow(NotFoundException);
    }
    expect(entries.size).toBe(0);
    expect(deleteMeeting).toHaveBeenCalled();
    expect(sdk.deleteRoom).toHaveBeenCalledWith(id);
    expect(sdk.mute).not.toHaveBeenCalled();
    expect(sdk.createToken).not.toHaveBeenCalled();
  });
});
