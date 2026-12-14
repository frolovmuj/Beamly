import { ConfigService } from '@nestjs/config';

import { jest } from '@jest/globals';
import 'temporal-polyfill/full/global';

import type { PrismaService } from '../prisma/prisma.service.js';
import type { LiveKitService } from './livekit.service.js';
import { createMeetingId, moderationId, userIdentity } from './meeting-rules.js';

jest.unstable_mockModule('../prisma/prisma.service.js', () => ({
  PrismaService: class {},
}));
const { MeetingsService } = await import('./meetings.service.js');
const { ModerationService } = await import('./moderation.service.js');

type Block = { id: string; blocked: boolean; requested: boolean };

it.each(['participant lookup', 'token signing'])(
  'withholds the token and requests re-entry when removed during %s',
  async (stage) => {
    const meetingId = createMeetingId();
    const user = { id: 2, name: 'Ada', username: null, email: null };
    const identity = userIdentity(user.id);
    const meeting = {
      id: meetingId,
      hostId: 1,
      expiresAt: Temporal.Now.instant().add({ hours: 1 }),
    };
    let block: Block | undefined;
    const db = {
      Meeting: { first: async () => meeting },
      MeetingModeration: {
        first: async ({ id }: { id: string }) =>
          block?.id === id ? block : undefined,
        upsert: async ({ create }: { create: Block }) => {
          block = create;
          return block;
        },
        where: (filter: Partial<Block>) => ({
          all: async () => (block ? [block] : []),
          update: async (data: Partial<Block>) => {
            if (
              block &&
              block.id === filter.id &&
              block.blocked === filter.blocked &&
              block.requested === filter.requested
            ) {
              Object.assign(block, data);
            }
          },
        }),
      },
    };
    const prisma = { db } as unknown as PrismaService;
    const sdk = {
      participant: async () => ({ identity, name: user.name }),
      removeParticipant: jest.fn<LiveKitService['removeParticipant']>(),
      participantIdentities: jest.fn<LiveKitService['participantIdentities']>(),
      createToken: jest.fn<LiveKitService['createToken']>(),
      url: () => 'wss://example.test',
    };
    const livekit = sdk as unknown as LiveKitService;
    const config = new ConfigService({ FRONTEND_URL: 'https://example.test' });
    const meetings = new MeetingsService(prisma, livekit, config);
    const moderation = new ModerationService(meetings, prisma, livekit);
    const remove = () =>
      moderation.remove(meetingId, userIdentity(meeting.hostId), identity);

    sdk.participantIdentities.mockImplementation(async () => {
      if (stage === 'participant lookup') await remove();
      return [identity];
    });
    sdk.createToken.mockImplementation(async () => {
      if (stage === 'token signing') await remove();
      return 'stub';
    });

    await expect(
      meetings.issueToken({ meetingId, user }),
    ).rejects.toMatchObject({
      status: 403,
      message: 'join_requested',
    });
    expect(sdk.removeParticipant).toHaveBeenCalledWith(meetingId, identity);
    expect(block).toMatchObject({
      id: moderationId(meetingId, identity),
      blocked: true,
      requested: true,
    });
  },
);
