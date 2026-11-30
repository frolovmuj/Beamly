import type { TrackReferenceOrPlaceholder } from '@livekit/components-react';
import { Track } from 'livekit-client';

export function findCamera(tracks: readonly TrackReferenceOrPlaceholder[], identity: string) {
  const track = tracks.find(
    (item) => item.participant.identity === identity && item.source === Track.Source.Camera,
  );

  if (!track?.publication?.track) {
    return undefined;
  }

  return track;
}

export function findShare(tracks: readonly TrackReferenceOrPlaceholder[], trackSid: string) {
  const track = tracks.find((item) => item.publication?.trackSid === trackSid);

  if (!track?.publication?.track) {
    return undefined;
  }

  return track;
}
