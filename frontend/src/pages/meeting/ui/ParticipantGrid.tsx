import type { TrackReferenceOrPlaceholder } from '@livekit/components-react';
import type { Participant } from 'livekit-client';
import { useTranslation } from 'react-i18next';

import type { MainTile } from '../lib/select-main-speaker';

import { ParticipantTile } from './ParticipantTile';
import { resolveTileMedia } from '../lib/track-lookup';

export function ParticipantGrid({
  participants,
  tracks,
  tiles,
  onTogglePin,
}: {
  participants: readonly Participant[];
  tracks: readonly TrackReferenceOrPlaceholder[];
  tiles: readonly NonNullable<MainTile>[];
  onTogglePin: (tile: NonNullable<MainTile>) => void;
}) {
  const { t } = useTranslation();
  const byIdentity = new Map(participants.map((p) => [p.identity, p]));
  const columns = Math.max(1, Math.ceil(Math.sqrt(tiles.length)));
  const minWidth = `min(100%, max(9rem, calc(100% / ${columns} - 0.75rem)))`;

  return (
    <section
      aria-label={t('meeting.grid')}
      className="grid min-h-0 flex-1 auto-rows-[minmax(8rem,1fr)] gap-3 overflow-y-auto"
      style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${minWidth}, 1fr))` }}
    >
      {tiles.map((tile) => {
        const participant = byIdentity.get(tile.identity);
        if (!participant) return null;
        const screen = tile.kind === 'screen';

        return (
          <ParticipantTile
            key={screen ? `screen:${tile.trackSid}` : `camera:${tile.identity}`}
            participant={participant}
            {...resolveTileMedia(tracks, tile)}
            variant="card"
            grid
            onTogglePin={() => onTogglePin(tile)}
          />
        );
      })}
    </section>
  );
}
