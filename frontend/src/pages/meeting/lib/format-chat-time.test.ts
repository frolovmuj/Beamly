import { describe, expect, it } from 'vitest';

import { formatChatTime } from './format-chat-time';

describe('formatChatTime', () => {
  it('formats 09:05 with zero padding', () => {
    expect(formatChatTime(new Date(2026, 0, 15, 9, 5).getTime())).toBe('09:05');
  });

  it('formats midnight as 00:00', () => {
    expect(formatChatTime(new Date(2026, 0, 15, 0, 0).getTime())).toBe('00:00');
  });

  it('formats 23:59', () => {
    expect(formatChatTime(new Date(2026, 0, 15, 23, 59).getTime())).toBe('23:59');
  });

  it('returns empty string for NaN', () => {
    expect(formatChatTime(Number.NaN)).toBe('');
  });

  it('returns empty string for non-finite input', () => {
    expect(formatChatTime(Number.POSITIVE_INFINITY)).toBe('');
    expect(formatChatTime(Number.NEGATIVE_INFINITY)).toBe('');
  });

  it('returns empty string for invalid dates', () => {
    expect(formatChatTime(Number.MAX_SAFE_INTEGER)).toBe('');
  });
});
