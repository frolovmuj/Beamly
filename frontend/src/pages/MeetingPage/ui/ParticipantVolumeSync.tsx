import { useEffect } from 'react';

import { useTracks } from '@livekit/components-react';
import { RemoteAudioTrack, Track } from 'livekit-client';
import { observer } from 'mobx-react-lite';

import { participantVolumeStore } from '@shared/meeting/participant-volume-store';

export const ParticipantVolumeSync = observer(() => {
  const tracks = useTracks(
    [
      { source: Track.Source.Microphone, withPlaceholder: false },
      { source: Track.Source.ScreenShareAudio, withPlaceholder: false },
    ],
    { onlySubscribed: true },
  );
  const snapshot = participantVolumeStore.snapshot();

  useEffect(() => {
    for (const reference of tracks) {
      if (reference.participant.isLocal) {
        continue;
      }

      const track = reference.publication?.track;

      if (!(track instanceof RemoteAudioTrack)) {
        continue;
      }

      const target = participantVolumeStore.volume(reference.participant.identity);

      if ((track.getVolume() ?? 1) === target) {
        continue;
      }

      try {
        track.setVolume(target);
      } catch {
        // A failing track must not break the remaining ones.
      }
    }
  }, [tracks, snapshot]);

  return null;
});
