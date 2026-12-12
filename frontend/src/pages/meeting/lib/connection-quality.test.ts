import { describe, expect, it } from 'vitest';

import {
  getConnectionQualityPresentation,
  toQualityLevel,
} from './connection-quality';

describe('getConnectionQualityPresentation', () => {
  it('shows all three bars filled in green for excellent', () => {
    const presentation = getConnectionQualityPresentation('excellent');
    expect(presentation.bars).toBe(3);
    expect(presentation.filled).toBe(3);
    expect(presentation.colorClass).toBe('fill-green-400');
    expect(presentation.label).toBe('Качество связи: отличное');
  });

  it('shows two bars filled in green for good', () => {
    const presentation = getConnectionQualityPresentation('good');
    expect(presentation.bars).toBe(3);
    expect(presentation.filled).toBe(2);
    expect(presentation.colorClass).toBe('fill-green-400');
    expect(presentation.label).toBe('Качество связи: хорошее');
  });

  it('shows one bar filled in red for poor', () => {
    const presentation = getConnectionQualityPresentation('poor');
    expect(presentation.bars).toBe(3);
    expect(presentation.filled).toBe(1);
    expect(presentation.colorClass).toBe('fill-red-400');
    expect(presentation.label).toBe('Качество связи: плохое');
  });

  it('shows no filled bars for unknown', () => {
    const presentation = getConnectionQualityPresentation('unknown');
    expect(presentation.bars).toBe(3);
    expect(presentation.filled).toBe(0);
    expect(presentation.label).toBe('Качество связи: нет данных');
  });
});

describe('toQualityLevel', () => {
  it('passes known levels through', () => {
    expect(toQualityLevel('excellent')).toBe('excellent');
    expect(toQualityLevel('good')).toBe('good');
    expect(toQualityLevel('poor')).toBe('poor');
    expect(toQualityLevel('unknown')).toBe('unknown');
  });

  it('collapses lost connection to poor', () => {
    expect(toQualityLevel('lost')).toBe('poor');
  });

  it('treats unrecognized values as unknown', () => {
    expect(toQualityLevel('surprise')).toBe('unknown');
  });
});
