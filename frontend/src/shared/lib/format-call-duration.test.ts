import { describe, expect, it } from 'vitest';

import { formatCallDuration } from './format-call-duration';

describe('formatCallDuration', () => {
  it('formats zero as mm:ss', () => {
    expect(formatCallDuration(0)).toBe('00:00');
  });

  it('formats seconds under a minute', () => {
    expect(formatCallDuration(12_000)).toBe('00:12');
  });

  it('floors partial seconds', () => {
    expect(formatCallDuration(59_999)).toBe('00:59');
  });

  it('formats one minute', () => {
    expect(formatCallDuration(60_000)).toBe('01:00');
  });

  it('formats minutes and seconds under an hour', () => {
    expect(formatCallDuration(3_599_000)).toBe('59:59');
  });

  it('formats one hour as h:mm:ss', () => {
    expect(formatCallDuration(3_600_000)).toBe('1:00:00');
  });

  it('formats hours, minutes and seconds', () => {
    expect(formatCallDuration(3_661_000)).toBe('1:01:01');
  });

  it('clamps negative values to 00:00', () => {
    expect(formatCallDuration(-1)).toBe('00:00');
    expect(formatCallDuration(-12_000)).toBe('00:00');
  });

  it('clamps NaN to 00:00', () => {
    expect(formatCallDuration(Number.NaN)).toBe('00:00');
  });
});
