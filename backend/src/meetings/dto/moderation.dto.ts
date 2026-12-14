import { IsBoolean, IsIn, Matches } from 'class-validator';

import { GUEST_IDENTITY_PATTERN } from '../meeting-rules.js';

export class TargetDto {
  @Matches(new RegExp(`^user:[1-9]\\d{0,9}$|${GUEST_IDENTITY_PATTERN.source}`))
  identity: string;
}

export class MuteDto extends TargetDto {
  @IsIn(['microphone', 'camera'])
  source: 'microphone' | 'camera';
}

export class RoleDto extends TargetDto {
  @IsBoolean()
  moderator: boolean;
}
