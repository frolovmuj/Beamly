import type { TrackReferenceOrPlaceholder } from '@livekit/components-react';
import { Track } from 'livekit-client';

import type { MainTile } from './select-main-speaker';

export function resolveTileMedia(
  tracks: readonly TrackReferenceOrPlaceholder[],
  tile: NonNullable<MainTile>,
) {
  const screen = tile.kind === 'screen';
  const track = tracks.find((item) =>
    screen
      ? item.publication?.trackSid === tile.trackSid
      : item.participant.identity === tile.identity && item.source === Track.Source.Camera,
  );

  return {
    track: track?.publication?.track ? track : undefined,
    fit: screen ? 'contain' : 'cover',
  } as const;
}
