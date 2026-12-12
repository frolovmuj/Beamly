import { describe, expect, it } from 'vitest';

import { gridTiles } from './room-layout';

describe('gridTiles', () => {
  const first = { identity: 'me', trackSid: 'a' };
  const second = { identity: 'guest', trackSid: 'b' };

  it('keeps a camera slot for everyone and one tile per live share', () => {
    expect(
      gridTiles(
        ['me', 'guest', 'silent'],
        [first, second, first, { identity: 'gone', trackSid: 'c' }],
      ),
    ).toEqual([
      { kind: 'camera', identity: 'guest' },
      { kind: 'camera', identity: 'me' },
      { kind: 'camera', identity: 'silent' },
      { kind: 'screen', ...first },
      { kind: 'screen', ...second },
    ]);
  });

  it('keeps tile order when participant and share lists reorder', () => {
    expect(gridTiles(['guest', 'me'], [second, first])).toEqual(
      gridTiles(['me', 'guest'], [first, second]),
    );
  });

  it('keeps the camera placeholder when the share ends', () => {
    expect(gridTiles(['me'], [])).toEqual([{ kind: 'camera', identity: 'me' }]);
  });
});
