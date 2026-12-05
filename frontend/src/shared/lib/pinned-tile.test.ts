import { describe, expect, it } from 'vitest';

import { resolvePinnedTile, togglePinnedTile } from './pinned-tile';

describe('togglePinnedTile', () => {
  it('pins a camera when there is no override', () => {
    expect(togglePinnedTile(null, { kind: 'camera', identity: 'ada' })).toEqual({
      kind: 'camera',
      identity: 'ada',
    });
  });

  it('unpins the same camera on a second click', () => {
    expect(
      togglePinnedTile(
        { kind: 'camera', identity: 'ada' },
        { kind: 'camera', identity: 'ada' },
      ),
    ).toBeNull();
  });

  it('switches to a different participant', () => {
    expect(
      togglePinnedTile(
        { kind: 'camera', identity: 'ada' },
        { kind: 'camera', identity: 'bea' },
      ),
    ).toEqual({ kind: 'camera', identity: 'bea' });
  });

  it('distinguishes a camera from the same participant screen share in both directions', () => {
    expect(
      togglePinnedTile(
        { kind: 'camera', identity: 'ada' },
        { kind: 'screen', identity: 'ada', trackSid: 'share-ada' },
      ),
    ).toEqual({ kind: 'screen', identity: 'ada', trackSid: 'share-ada' });

    expect(
      togglePinnedTile(
        { kind: 'screen', identity: 'ada', trackSid: 'share-ada' },
        { kind: 'camera', identity: 'ada' },
      ),
    ).toEqual({ kind: 'camera', identity: 'ada' });
  });

  it('unpins the same screen publication on a second click', () => {
    expect(
      togglePinnedTile(
        { kind: 'screen', identity: 'ada', trackSid: 'share-ada' },
        { kind: 'screen', identity: 'ada', trackSid: 'share-ada' },
      ),
    ).toBeNull();
  });

  it('switches to a new screen publication from the same participant', () => {
    expect(
      togglePinnedTile(
        { kind: 'screen', identity: 'ada', trackSid: 'old-share' },
        { kind: 'screen', identity: 'ada', trackSid: 'new-share' },
      ),
    ).toEqual({ kind: 'screen', identity: 'ada', trackSid: 'new-share' });
  });

  it('compares screen participant identity as well as track SID', () => {
    expect(
      togglePinnedTile(
        { kind: 'screen', identity: 'ada', trackSid: 'share' },
        { kind: 'screen', identity: 'bea', trackSid: 'share' },
      ),
    ).toEqual({ kind: 'screen', identity: 'bea', trackSid: 'share' });
  });
});

describe('resolvePinnedTile', () => {
  it('keeps a camera-off participant pinned while their identity is present', () => {
    expect(
      resolvePinnedTile({ kind: 'camera', identity: 'ada' }, ['ada'], []),
    ).toEqual({
      kind: 'camera',
      identity: 'ada',
    });
  });

  it('releases a camera pin when the participant leaves', () => {
    expect(
      resolvePinnedTile({ kind: 'camera', identity: 'ada' }, ['bea'], []),
    ).toBeNull();
  });

  it('keeps a screen pin while its publication SID exists', () => {
    expect(
      resolvePinnedTile(
        { kind: 'screen', identity: 'ada', trackSid: 'share-ada' },
        ['ada'],
        ['share-ada'],
      ),
    ).toEqual({ kind: 'screen', identity: 'ada', trackSid: 'share-ada' });
  });

  it('releases a screen pin when the publication ends', () => {
    expect(
      resolvePinnedTile(
        { kind: 'screen', identity: 'ada', trackSid: 'share-ada' },
        ['ada'],
        [],
      ),
    ).toBeNull();
  });

  it('does not replace an ended screen pin with a new share from the same participant', () => {
    expect(
      resolvePinnedTile(
        { kind: 'screen', identity: 'ada', trackSid: 'old-share' },
        ['ada'],
        ['new-share'],
      ),
    ).toBeNull();
  });

  it('releases a screen pin when the participant leaves even if a stale publication remains', () => {
    expect(
      resolvePinnedTile(
        { kind: 'screen', identity: 'ada', trackSid: 'share-ada' },
        ['bea'],
        ['share-ada'],
      ),
    ).toBeNull();
  });

  it('releases any target in an empty room', () => {
    expect(
      resolvePinnedTile({ kind: 'camera', identity: 'ada' }, [], []),
    ).toBeNull();
    expect(
      resolvePinnedTile(
        { kind: 'screen', identity: 'ada', trackSid: 'share-ada' },
        [],
        [],
      ),
    ).toBeNull();
  });

  it('preserves a null override', () => {
    expect(resolvePinnedTile(null, ['ada'], ['share-ada'])).toBeNull();
  });
});
