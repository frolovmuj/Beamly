import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';

import { AuthModule } from '../auth/auth.module.js';
import { GuestIdentityService } from './guest-identity.service.js';
import { LiveKitService } from './livekit.service.js';
import {
  CREATE_MEETING_LIMIT,
  CREATE_MEETING_WINDOW_MS,
} from './meeting-throttle.js';
import { MeetingsController } from './meetings.controller.js';
import { MeetingsCron } from './meetings.cron.js';
import { MeetingsService } from './meetings.service.js';
import { ModerationController } from './moderation.controller.js';
import { ModerationService } from './moderation.service.js';

const ONE_MINUTE_MS = 60 * 1000;

@Module({
  imports: [
    AuthModule,
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: 'create-meeting',
          ttl: CREATE_MEETING_WINDOW_MS,
          limit: CREATE_MEETING_LIMIT,
        },
        { name: 'issue-token', ttl: ONE_MINUTE_MS, limit: 30 },
        { name: 'moderation', ttl: ONE_MINUTE_MS, limit: 30 },
      ],
    }),
    ScheduleModule.forRoot(),
  ],
  controllers: [MeetingsController, ModerationController],
  providers: [
    MeetingsService,
    LiveKitService,
    MeetingsCron,
    GuestIdentityService,
    ModerationService,
  ],
  exports: [MeetingsService],
})
export class MeetingsModule {}
