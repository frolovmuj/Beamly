import {
  CREATE_MEETING_LIMIT,
  CREATE_MEETING_WINDOW_MS,
} from '../meetings/meeting-throttle';
import { TelegramCreationLimiter } from './telegram-creation-limiter';

describe('TelegramCreationLimiter', () => {
  const start = 1_000_000;

  it('allows the configured number of creations in the window', () => {
    const limiter = new TelegramCreationLimiter();

    for (let index = 0; index < CREATE_MEETING_LIMIT; index += 1) {
      expect(limiter.allow(1, start + index)).toBe(true);
    }
  });

  it('denies the creation after the limit is reached', () => {
    const limiter = new TelegramCreationLimiter();

    for (let index = 0; index < CREATE_MEETING_LIMIT; index += 1) {
      limiter.allow(1, start + index);
    }

    expect(limiter.allow(1, start + CREATE_MEETING_LIMIT)).toBe(false);
  });

  it('allows again once old creations fall out of the window', () => {
    const limiter = new TelegramCreationLimiter();

    for (let index = 0; index < CREATE_MEETING_LIMIT; index += 1) {
      limiter.allow(1, start + index);
    }

    expect(limiter.allow(1, start + CREATE_MEETING_LIMIT)).toBe(false);
    expect(
      limiter.allow(1, start + CREATE_MEETING_LIMIT + CREATE_MEETING_WINDOW_MS),
    ).toBe(true);
  });

  it('tracks users independently', () => {
    const limiter = new TelegramCreationLimiter();

    for (let index = 0; index < CREATE_MEETING_LIMIT; index += 1) {
      limiter.allow(1, start + index);
    }

    expect(limiter.allow(1, start + CREATE_MEETING_LIMIT)).toBe(false);
    expect(limiter.allow(2, start + CREATE_MEETING_LIMIT)).toBe(true);
  });
});
