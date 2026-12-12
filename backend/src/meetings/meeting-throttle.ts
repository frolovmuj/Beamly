export const CREATE_MEETING_LIMIT = 10;
export const CREATE_MEETING_WINDOW_MS = 60 * 60 * 1000;

export function createMeetingTracker(req: Record<string, any>): string {
  const user = req.user;

  if (
    user &&
    typeof user === 'object' &&
    'id' in user &&
    typeof user.id === 'number'
  ) {
    return `user:${user.id}`;
  }

  return 'anonymous';
}
