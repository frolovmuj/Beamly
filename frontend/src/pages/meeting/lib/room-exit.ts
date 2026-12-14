import type { NavigateFunction } from 'react-router';

export function createRoomExit() {
  let leaving = false;

  return {
    get leaving() {
      return leaving;
    },
    leave(navigate: NavigateFunction, disconnect: () => Promise<void>) {
      if (leaving) return;
      leaving = true;

      // Neither navigation nor recording cleanup should wait for the SDK.
      void navigate('/', { replace: true });
      try {
        void disconnect().catch(() => undefined);
      } catch {
        // LiveKitRoom also attempts cleanup on unmount.
      }
    },
    disconnected(onFatal: () => void) {
      if (!leaving) onFatal();
    },
  };
}
