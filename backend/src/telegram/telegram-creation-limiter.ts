import { Injectable } from '@nestjs/common';

import {
  CREATE_MEETING_LIMIT,
  CREATE_MEETING_WINDOW_MS,
} from '../meetings/meeting-throttle.js';

const MAX_TRACKED_USERS = 10_000;

@Injectable()
export class TelegramCreationLimiter {
  private readonly windows = new Map<number, number[]>();

  allow(userId: number, now = Date.now()): boolean {
    const cutoff = now - CREATE_MEETING_WINDOW_MS;
    const recent = (this.windows.get(userId) ?? []).filter(
      (timestamp) => timestamp > cutoff,
    );

    if (recent.length >= CREATE_MEETING_LIMIT) {
      this.windows.set(userId, recent);
      return false;
    }

    recent.push(now);
    this.windows.set(userId, recent);
    this.prune(now);

    return true;
  }

  private prune(now: number): void {
    if (this.windows.size <= MAX_TRACKED_USERS) {
      return;
    }

    const cutoff = now - CREATE_MEETING_WINDOW_MS;

    for (const [userId, timestamps] of this.windows) {
      const recent = timestamps.filter((timestamp) => timestamp > cutoff);

      if (recent.length === 0) {
        this.windows.delete(userId);
      } else {
        this.windows.set(userId, recent);
      }
    }

    while (this.windows.size > MAX_TRACKED_USERS) {
      const oldest = this.windows.keys().next().value;

      if (oldest === undefined) {
        break;
      }

      this.windows.delete(oldest);
    }
  }
}
