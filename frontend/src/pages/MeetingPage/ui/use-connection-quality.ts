import { useEffect, useState } from 'react';

import { type ConnectionQuality, ParticipantEvent, type Participant } from 'livekit-client';

import {
  toQualityLevel,
  type QualityLevel,
} from '../../../shared/lib/connection-quality';

/**
 * Returns the current connection quality of a participant as a presentation
 * level. The initial value comes from `participant.connectionQuality`; later
 * updates arrive through `ParticipantEvent.ConnectionQualityChanged`. The
 * subscription is re-attached when the participant prop changes and removed on
 * unmount.
 */
export function useConnectionQuality(participant: Participant): QualityLevel {
  const [state, setState] = useState(() => ({
    participant,
    quality: toQualityLevel(participant.connectionQuality),
  }));

  // Adjust state during render when the participant prop changes, so the level
  // never lags a frame behind the new participant.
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
