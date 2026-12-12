import { Module } from '@nestjs/common';

import { UsersService } from './users.service.js';

// User records and creation stay internal to auth and bot flows; they must not
// be exposed over unauthenticated HTTP.
@Module({
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
