import type { TrackReferenceOrPlaceholder } from '@livekit/components-react';
import type { Participant } from 'livekit-client';

import type { MainTile } from '../lib/select-main-speaker';
import { resolveTileMedia } from '../lib/track-lookup';
import { ParticipantTile } from './ParticipantTile';

export function SideParticipants({
  tiles,
  participants,
  tracks,
  layout,
  onTogglePin,
  className = '',
}: {
  tiles: readonly NonNullable<MainTile>[];
  participants: readonly Participant[];
  tracks: readonly TrackReferenceOrPlaceholder[];
  layout: 'rail' | 'strip';
  onTogglePin: (tile: NonNullable<MainTile>) => void;
  className?: string;
}) {
  if (tiles.length === 0) {
    return null;
  }

  const byIdentity = new Map(
    participants.map((participant) => [participant.identity, participant]),
  );
  const base =
    layout === 'rail'
      ? 'flex w-52 shrink-0 flex-col gap-3 overflow-y-auto xl:w-56'
      : 'flex gap-2 overflow-x-auto pb-1';

  return (
    <div className={`${base} ${className}`}>
      {tiles.map((tile) => {
        const participant = byIdentity.get(tile.identity);
        if (!participant) return null;
        const screen = tile.kind === 'screen';

        return (
          <div
            key={screen ? `screen:${tile.trackSid}` : `camera:${tile.identity}`}
            className={layout === 'strip' ? 'w-36 shrink-0' : undefined}
          >
            <ParticipantTile
              participant={participant}
              {...resolveTileMedia(tracks, tile)}
              variant="card"
              onTogglePin={() => onTogglePin(tile)}
            />
          </div>
        );
      })}
    </div>
  );
}
