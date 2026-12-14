import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../../shared/api/client';
import { meetingJoinFailure } from './meetings';

vi.mock('@shared/api', () => import('../../../shared/api/client'));

describe('meetingJoinFailure', () => {
  it('recognizes a recorded join request', () => {
    expect(meetingJoinFailure(new ApiError('join_requested', 403))).toBe('requested');
  });

  it.each([
    new ApiError('forbidden', 403),
    new ApiError('join_requested_again', 403),
    new ApiError('join_requested', 401),
    { status: 403, message: 'join_requested' },
  ])('keeps unrelated failures generic for %o', (error) => {
    expect(meetingJoinFailure(error)).toBe('other');
  });

  it.each([
    [400, 'name'],
    [404, 'not_found'],
    [409, 'full'],
  ] as const)('preserves the existing mapping for HTTP %i', (status, failure) => {
    expect(meetingJoinFailure(new ApiError('join_requested', status))).toBe(failure);
  });
});
