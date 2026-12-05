import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { useLocalParticipant } from '@livekit/components-react';
import { LocalAudioTrack } from 'livekit-client';

import {
  type NoiseSuppressionSnapshot,
  createNoiseSuppressionController,
} from '../model/noise-suppression-controller';

const INITIAL_SNAPSHOT: NoiseSuppressionSnapshot = Object.freeze({
  requested: false,
  status: 'off',
  error: null,
});

const subscribeToNothing = () => () => {};

const getInitialSnapshot = () => INITIAL_SNAPSHOT;

type NoiseSuppressionController = ReturnType<
  typeof createNoiseSuppressionController
>;

export function useNoiseSuppression(): {
  snapshot: NoiseSuppressionSnapshot;
  setEnabled(enabled: boolean): Promise<void>;
} {
  const { isMicrophoneEnabled, microphoneTrack } = useLocalParticipant();
  const [controller, setController] = useState<NoiseSuppressionController | null>(
    null,
  );

  useEffect(() => {
    const nextController = createNoiseSuppressionController();
    setController(nextController);

    return () => {
      setController(null);
      void nextController.dispose();
    };
  }, []);

  const microphone = microphoneTrack?.track;
  const track = microphone instanceof LocalAudioTrack ? microphone : undefined;

  useEffect(() => {
    controller?.setMicrophone(track, isMicrophoneEnabled);
  }, [controller, isMicrophoneEnabled, track]);

  const snapshot = useSyncExternalStore(
    controller ? controller.subscribe : subscribeToNothing,
    controller ? controller.getSnapshot : getInitialSnapshot,
    getInitialSnapshot,
  );

  const setEnabled = useCallback(
    async (enabled: boolean): Promise<void> => {
      await controller?.setEnabled(enabled);
    },
    [controller],
  );

  return { snapshot, setEnabled };
}
