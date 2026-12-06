import { describe, expect, it } from 'vitest';

import {
  type CameraState,
  type ParticipantView,
  SPEAKER_HOLD_MS,
  type ScreenShareView,
  emptyCameraState,
  selectMainSpeaker,
} from './select-main-speaker';

const person = (
  identity: string,
  joinedAt: number,
  cameraOn = true,
): ParticipantView => ({ identity, joinedAt, cameraOn });

const share = (
  identity: string,
  publishedAt: number,
  trackSid = identity,
): ScreenShareView => ({ identity, publishedAt, trackSid });

const holding = (identity: string, since: number): CameraState => ({
  centerIdentity: identity,
  pending: null,
});

describe('selectMainSpeaker', () => {
  it('puts a screen share in the center while someone is speaking', () => {
    const selection = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1), person('bea', 2)],
      shares: [share('ada', 500, 'share-ada')],
      loudestIdentity: 'bea',
      state: holding('bea', 0),
    });

    expect(selection.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'share-ada',
    });
    expect(selection.side).toEqual(['ada', 'bea']);
  });

  it('keeps the earliest share and breaks a time tie by identity', () => {
    const earliest = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1), person('bea', 2)],
      shares: [share('ada', 100, 'old'), share('bea', 200, 'new')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(earliest.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'old',
    });
    expect(earliest.extraShares).toEqual([share('bea', 200, 'new')]);
    expect(earliest.side).toEqual(['ada', 'bea']);

    const tie = selectMainSpeaker({
      now: 1_000,
      participants: [person('bea', 2), person('ada', 1)],
      shares: [share('bea', 200, 'bea-share'), share('ada', 200, 'ada-share')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(tie.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'ada-share',
    });
    expect(tie.extraShares).toEqual([share('bea', 200, 'bea-share')]);
  });

  it('moves the main stage to the next-earliest share when the first one ends', () => {
    const before = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1), person('bea', 2)],
      shares: [share('ada', 100, 'first'), share('bea', 200, 'second')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(before.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'first',
    });

    const after = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1), person('bea', 2)],
      shares: [share('bea', 200, 'second')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(after.main).toEqual({
      kind: 'screen',
      identity: 'bea',
      trackSid: 'second',
    });
    expect(after.extraShares).toEqual([]);
  });

  it('lists no extra shares without a second concurrent share', () => {
    const none = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1)],
      shares: [],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(none.extraShares).toEqual([]);

    const single = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1)],
      shares: [share('ada', 100, 'share-ada')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(single.extraShares).toEqual([]);
  });

  it('ignores a dead participant in extra shares', () => {
    const selection = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1), person('bea', 2)],
      shares: [share('ada', 100, 'first'), share('ghost', 200, 'ghost-share')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(selection.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'first',
    });
    expect(selection.extraShares).toEqual([]);
  });

  it('orders extra shares by publish time and then identity', () => {
    const selection = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1), person('bea', 2), person('cy', 3)],
      shares: [
        share('cy', 300, 'share-cy'),
        share('bea', 200, 'share-bea'),
        share('ada', 100, 'share-ada'),
      ],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(selection.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'share-ada',
    });
    expect(selection.extraShares).toEqual([
      share('bea', 200, 'share-bea'),
      share('cy', 300, 'share-cy'),
    ]);

    const tie = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1), person('bea', 2), person('cy', 3)],
      shares: [share('cy', 200, 'cy'), share('bea', 200, 'bea')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(tie.main).toEqual({ kind: 'screen', identity: 'bea', trackSid: 'bea' });
    expect(tie.extraShares).toEqual([share('cy', 200, 'cy')]);
  });

  it('ignores a share whose participant is gone', () => {
    const selection = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1)],
      shares: [share('ghost', 999, 'ghost-share')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(selection.main).toEqual({ kind: 'camera', identity: 'ada' });
  });

  it('moves the camera center to a speaker who already waited out the hold during a share', () => {
    const during = selectMainSpeaker({
      now: 5_000,
      participants: [person('ada', 1), person('bea', 2, false)],
      shares: [share('ada', 100, 'share-ada')],
      loudestIdentity: 'bea',
      state: {
        centerIdentity: 'ada',
        pending: { identity: 'bea', since: 5_000 - SPEAKER_HOLD_MS },
      },
    });

    expect(during.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'share-ada',
    });
    expect(during.state).toEqual({ centerIdentity: 'bea', pending: null });

    const after = selectMainSpeaker({
      now: 5_000,
      participants: [person('ada', 1), person('bea', 2, false)],
      shares: [],
      loudestIdentity: 'bea',
      state: during.state,
    });

    expect(after.main).toEqual({ kind: 'camera', identity: 'bea' });
  });

  it('returns no tiles when the room is empty', () => {
    expect(
      selectMainSpeaker({
        now: 0,
        participants: [],
        shares: [],
        loudestIdentity: null,
        state: emptyCameraState,
      }),
    ).toEqual({ main: null, side: [], extraShares: [], state: emptyCameraState });
  });

  it('chooses the earliest camera when nobody is speaking', () => {
    const selection = selectMainSpeaker({
      now: 0,
      participants: [
        person('ada', 1, false),
        person('bea', 2, true),
        person('cy', 3, true),
      ],
      shares: [],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(selection.main).toEqual({ kind: 'camera', identity: 'bea' });
    expect(selection.side).toEqual(['ada', 'cy']);
  });

  it('chooses the earliest person when every camera is off', () => {
    const selection = selectMainSpeaker({
      now: 0,
      participants: [person('bea', 2, false), person('ada', 1, false)],
      shares: [],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(selection.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(selection.side).toEqual(['bea']);
  });

  it('breaks an equal join time by identity', () => {
    const selection = selectMainSpeaker({
      now: 0,
      participants: [person('bea', 1, true), person('ada', 1, true)],
      shares: [],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(selection.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(selection.side).toEqual(['bea']);
  });

  it('gives the center to a camera-off speaker after 1.2 seconds', () => {
    const start = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1, true), person('bea', 2, false)],
      shares: [],
      loudestIdentity: 'bea',
      state: holding('ada', 0),
    });

    expect(start.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(start.state.pending).toEqual({ identity: 'bea', since: 1_000 });

    const tooSoon = selectMainSpeaker({
      now: 1_000 + SPEAKER_HOLD_MS - 1,
      participants: [person('ada', 1, true), person('bea', 2, false)],
      shares: [],
      loudestIdentity: 'bea',
      state: start.state,
    });

    expect(tooSoon.main).toEqual({ kind: 'camera', identity: 'ada' });

    const ready = selectMainSpeaker({
      now: 1_000 + SPEAKER_HOLD_MS,
      participants: [person('ada', 1, true), person('bea', 2, false)],
      shares: [],
      loudestIdentity: 'bea',
      state: start.state,
    });

    expect(ready.main).toEqual({ kind: 'camera', identity: 'bea' });
    expect(ready.state.pending).toBeNull();
  });

  it('restarts the wait when the loudest person changes', () => {
    const first = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1), person('bea', 2), person('cy', 3)],
      shares: [],
      loudestIdentity: 'bea',
      state: holding('ada', 0),
    });

    const restarted = selectMainSpeaker({
      now: 1_000 + SPEAKER_HOLD_MS - 1,
      participants: [person('ada', 1), person('bea', 2), person('cy', 3)],
      shares: [],
      loudestIdentity: 'cy',
      state: first.state,
    });

    expect(restarted.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(restarted.state.pending).toEqual({
      identity: 'cy',
      since: 1_000 + SPEAKER_HOLD_MS - 1,
    });
  });

  it('keeps the center through silence and starts a fresh wait afterwards', () => {
    const quiet = selectMainSpeaker({
      now: 2_000,
      participants: [person('ada', 1, false), person('bea', 2, true)],
      shares: [],
      loudestIdentity: null,
      state: {
        centerIdentity: 'ada',
        pending: { identity: 'bea', since: 1_000 },
      },
    });

    expect(quiet.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(quiet.state.pending).toBeNull();

    const next = selectMainSpeaker({
      now: 3_000,
      participants: [person('ada', 1, false), person('bea', 2, true)],
      shares: [],
      loudestIdentity: 'bea',
      state: quiet.state,
    });

    expect(next.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(next.state.pending).toEqual({ identity: 'bea', since: 3_000 });
  });

  it('fills an empty seat immediately with the speaker, then a camera, then the earliest person', () => {
    const speaker = selectMainSpeaker({
      now: 5_000,
      participants: [person('ada', 1, true), person('bea', 2, false)],
      shares: [],
      loudestIdentity: 'bea',
      state: { centerIdentity: 'gone', pending: { identity: 'bea', since: 5_000 } },
    });

    expect(speaker.main).toEqual({ kind: 'camera', identity: 'bea' });
    expect(speaker.state.pending).toBeNull();

    const camera = selectMainSpeaker({
      now: 5_000,
      participants: [person('ada', 1, false), person('bea', 2, true)],
      shares: [],
      loudestIdentity: null,
      state: { centerIdentity: 'gone', pending: null },
    });

    expect(camera.main).toEqual({ kind: 'camera', identity: 'bea' });

    const earliest = selectMainSpeaker({
      now: 5_000,
      participants: [person('bea', 2, false), person('ada', 1, false)],
      shares: [],
      loudestIdentity: 'ghost',
      state: { centerIdentity: 'gone', pending: null },
    });

    expect(earliest.main).toEqual({ kind: 'camera', identity: 'ada' });
  });

  it('hides the column for one person and shows their camera beside their own share', () => {
    const alone = selectMainSpeaker({
      now: 0,
      participants: [person('ada', 1)],
      shares: [],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(alone).toMatchObject({
      main: { kind: 'camera', identity: 'ada' },
      side: [],
    });

    const sharing = selectMainSpeaker({
      now: 0,
      participants: [person('ada', 1)],
      shares: [share('ada', 10, 'share-ada')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(sharing.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'share-ada',
    });
    expect(sharing.side).toEqual(['ada']);
  });
});
