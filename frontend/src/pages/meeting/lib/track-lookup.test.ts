import type { TrackReference } from '@livekit/components-react';
import { type Participant, Track } from 'livekit-client';
import { expect, it } from 'vitest';

import { resolveTileMedia } from './track-lookup';

const participant = { identity: 'alex' } as Participant;
const camera = { kind: 'camera', identity: 'alex' } as const;
const screen = { kind: 'screen', identity: 'alex', trackSid: 'share' } as const;
const cameraTrack = {
  participant,
  source: Track.Source.Camera,
  publication: { trackSid: 'camera', track: {} },
} as TrackReference;
const shareTrack = {
  participant,
  source: Track.Source.ScreenShare,
  publication: { trackSid: 'share', track: {} },
} as TrackReference;

it('matches a camera by participant and source', () => {
  const other = { ...cameraTrack, participant: { identity: 'sam' } as Participant };
  expect(resolveTileMedia([other, shareTrack, cameraTrack], camera)).toEqual({
    track: cameraTrack,
    fit: 'cover',
  });
});

it('selects the requested screen share by SID', () => {
  const other = { ...shareTrack, publication: { trackSid: 'other', track: {} } } as TrackReference;
  expect(resolveTileMedia([other, shareTrack], screen)).toEqual({
    track: shareTrack,
    fit: 'contain',
  });
});

it('keeps the fit for placeholders, missing tracks and inactive publications', () => {
  const placeholder = { participant, source: Track.Source.Camera };
  const inactive = { ...shareTrack, publication: { trackSid: 'share' } } as TrackReference;
  expect(resolveTileMedia([placeholder], camera)).toStrictEqual({ track: undefined, fit: 'cover' });
  expect(resolveTileMedia([], screen)).toStrictEqual({ track: undefined, fit: 'contain' });
  expect(resolveTileMedia([inactive], screen)).toStrictEqual({ track: undefined, fit: 'contain' });
});
