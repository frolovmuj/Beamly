import { describe, expect, it } from 'vitest';

import { sideTiles } from './room-layout';

describe('sideTiles', () => {
  it('keeps extra shares first and preserves speaker selection order', () => {
    expect(
      sideTiles({
        side: ['zoe', 'amy'],
        extraShares: [
          { identity: 'zoe', trackSid: 'z', publishedAt: 2 },
          { identity: 'amy', trackSid: 'a', publishedAt: 1 },
        ],
      }),
    ).toEqual([
      { kind: 'screen', identity: 'zoe', trackSid: 'z' },
      { kind: 'screen', identity: 'amy', trackSid: 'a' },
      { kind: 'camera', identity: 'zoe' },
      { kind: 'camera', identity: 'amy' },
    ]);
  });

  it('keeps distinct track IDs for the same participant', () => {
    expect(
      sideTiles({
        side: [],
        extraShares: [
          { identity: 'me', trackSid: 'first', publishedAt: 1 },
          { identity: 'me', trackSid: 'second', publishedAt: 2 },
        ],
      }),
    ).toEqual([
      { kind: 'screen', identity: 'me', trackSid: 'first' },
      { kind: 'screen', identity: 'me', trackSid: 'second' },
    ]);
  });
});
