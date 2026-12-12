import { useEffect, useState } from 'react';

import { type ConnectionQuality, ParticipantEvent, type Participant } from 'livekit-client';

import {
  toQualityLevel,
  type QualityLevel,
} from '../lib/connection-quality';

export function useConnectionQuality(participant: Participant): QualityLevel {
  const [state, setState] = useState(() => ({
    participant,
    quality: toQualityLevel(participant.connectionQuality),
  }));

  // Avoid showing the previous participant’s quality for one frame.
  if (state.participant !== participant) {
    setState({
      participant,
      quality: toQualityLevel(participant.connectionQuality),
    });
  }

  useEffect(() => {
    const handleQualityChanged = (quality: ConnectionQuality) => {
      setState({ participant, quality: toQualityLevel(quality) });
    };

    participant.on(ParticipantEvent.ConnectionQualityChanged, handleQualityChanged);

    return () => {
      participant.off(
        ParticipantEvent.ConnectionQualityChanged,
        handleQualityChanged,
      );
    };
  }, [participant]);

  return state.quality;
}
