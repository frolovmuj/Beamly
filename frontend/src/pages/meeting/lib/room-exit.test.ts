import { expect, it, vi } from 'vitest';

import { createRoomExit } from './room-exit';

it.each([
  ['never resolves', () => new Promise<void>(() => {})],
  ['resolves without emitting', () => Promise.resolve()],
  ['rejects', () => Promise.reject(new Error('offline'))],
  [
    'throws',
    () => {
      throw new Error('offline');
    },
  ],
] as const)(
  'leaves immediately if disconnect %s and ignores late events',
  (_, handler) => {
    const exit = createRoomExit();
    const navigate = vi.fn();
    const fatal = vi.fn();
    const disconnect = vi.fn(handler);

    exit.leave(navigate, disconnect);
    expect(navigate).toHaveBeenCalledWith('/', { replace: true });
    expect(navigate).toHaveBeenCalledBefore(disconnect);
    expect(exit.leaving).toBe(true);
    exit.disconnected(fatal);
    exit.leave(navigate, disconnect);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(fatal).not.toHaveBeenCalled();
  },
);

it('marks a manual exit before any synchronous disconnect notification', () => {
  const exit = createRoomExit();
  const fatal = vi.fn();
  exit.leave(vi.fn(), async () => exit.disconnected(fatal));
  expect(fatal).not.toHaveBeenCalled();
});

it('still reports an unexpected disconnect to the meeting page', () => {
  const exit = createRoomExit();
  const fatal = vi.fn();
  exit.disconnected(fatal);
  expect(fatal).toHaveBeenCalledTimes(1);
});
