import { describe, expect, it } from 'vitest';

import {
  REACTIONS_TOPIC,
  REACTION_EMOJI,
  decodeReaction,
  encodeReaction,
} from './reaction-transport';

describe('reaction-transport', () => {
  it('exports the fixed emoji set in display order', () => {
    expect(REACTION_EMOJI).toEqual(['👍', '👎', '❤️', '😂', '😮', '😢', '🎉', '👏']);
    expect(REACTIONS_TOPIC).toBe('reactions');
  });

  it.each(REACTION_EMOJI)('round-trips %s', (emoji) => {
    expect(decodeReaction(encodeReaction(emoji))).toBe(emoji);
  });

  it('rejects invalid JSON', () => {
    expect(decodeReaction(new TextEncoder().encode('{emoji:'))).toBeNull();
  });

  it('rejects an emoji outside the fixed set', () => {
    expect(decodeReaction(encodeReaction('👍👍'))).toBeNull();
    expect(decodeReaction(encodeReaction('🚀'))).toBeNull();
  });

  it.each(['not an object', ['👍'], 1, null, {}, { emoji: '👍', extra: true }])(
    'rejects a wrong payload shape: %j',
    (payload) => {
      expect(
        decodeReaction(new TextEncoder().encode(JSON.stringify(payload))),
      ).toBeNull();
    },
  );

  it('rejects a non-string emoji value', () => {
    expect(decodeReaction(new TextEncoder().encode('{"emoji":5}'))).toBeNull();
  });

  it('rejects an oversized payload', () => {
    const oversized = new TextEncoder().encode(
      `{"emoji":"👍","padding":"${'x'.repeat(300)}"}`,
    );
    expect(oversized.byteLength).toBeGreaterThan(256);
    expect(decodeReaction(oversized)).toBeNull();
  });
});
