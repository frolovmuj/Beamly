import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { jest } from '@jest/globals';
import {
  ParticipantInfo,
  RoomServiceClient,
  ServerError,
  TokenVerifier,
  TrackInfo,
  TrackSource,
} from 'livekit-server-sdk';
import { randomBytes } from 'node:crypto';

import { LiveKitService } from './livekit.service.js';

const apiSecret = randomBytes(32).toString('hex');
const livekit = new LiveKitService(
  new ConfigService({
    LIVEKIT_URL: 'wss://example.test',
    LIVEKIT_API_KEY: 'test',
    LIVEKIT_API_SECRET: apiSecret,
  }),
);
const sdk = RoomServiceClient.prototype;
const room = 'meeting';
const identity = 'user:2';
const target = new ParticipantInfo({
  identity,
  tracks: [
    { sid: 'screen', source: TrackSource.SCREEN_SHARE },
    { sid: 'audio', source: TrackSource.SCREEN_SHARE_AUDIO },
    { sid: 'mic', source: TrackSource.MICROPHONE },
    { sid: 'cam', source: TrackSource.CAMERA },
  ],
});

describe('LiveKit moderation', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['microphone', 'mic'],
    ['camera', 'cam'],
  ] as const)('mutes only the published %s track', async (source, sid) => {
    const mute = jest
      .spyOn(sdk, 'mutePublishedTrack')
      .mockResolvedValue(new TrackInfo());
    await livekit.mute(room, target, source);
    expect(mute).toHaveBeenCalledTimes(1);
    expect(mute).toHaveBeenCalledWith(room, identity, sid, true);
  });

  it('never falls back to screen share or screen audio', async () => {
    const mute = jest
      .spyOn(sdk, 'mutePublishedTrack')
      .mockResolvedValue(new TrackInfo());
    const sharing = new ParticipantInfo({
      identity,
      tracks: target.tracks.slice(0, 2),
    });
    await expect(livekit.mute(room, sharing, 'camera')).rejects.toThrow(
      NotFoundException,
    );
    await expect(livekit.mute(room, sharing, 'microphone')).rejects.toThrow(
      NotFoundException,
    );
    expect(mute).not.toHaveBeenCalled();
  });

  it('looks up the requested participant and reports missing participants', async () => {
    const get = jest
      .spyOn(sdk, 'getParticipant')
      .mockResolvedValueOnce(target)
      .mockRejectedValueOnce(new ServerError('missing', 'absent', 404));
    expect(await livekit.participant(room, identity)).toBe(target);
    expect(get).toHaveBeenCalledWith(room, identity);
    expect(await livekit.participant(room, identity)).toBeNull();
  });

  it('reports removal errors and allows a retry after the participant left', async () => {
    const remove = jest
      .spyOn(sdk, 'removeParticipant')
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockRejectedValueOnce(new ServerError('missing', 'absent', 404));
    await expect(livekit.removeParticipant(room, identity)).rejects.toThrow(
      ServiceUnavailableException,
    );
    await expect(
      livekit.removeParticipant(room, identity),
    ).resolves.toBeUndefined();
    expect(remove).toHaveBeenCalledWith(
      room,
      identity,
      expect.objectContaining({ revokeTokenTs: expect.any(BigInt) }),
    );
  });

  it('never grants roomAdmin on a participant token', async () => {
    const token = await livekit.createToken({ room, identity, name: 'Ada' });
    const { video } = await new TokenVerifier('test', apiSecret).verify(token);
    expect(video?.roomJoin).toBe(true);
    expect(video?.roomAdmin).toBeUndefined();
  });
});
