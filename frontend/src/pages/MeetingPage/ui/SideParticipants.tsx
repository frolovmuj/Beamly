import type { TrackReferenceOrPlaceholder } from '@livekit/components-react';
import type { Participant } from 'livekit-client';

import { ParticipantTile } from './ParticipantTile';
import { findCamera } from './track-lookup';

export function SideParticipants({
  identities,
  participants,
  tracks,
  layout,
  onTogglePin,
  className = '',
}: {
  identities: readonly string[];
  participants: readonly Participant[];
  tracks: readonly TrackReferenceOrPlaceholder[];
  layout: 'rail' | 'strip';
  onTogglePin?: (identity: string) => void;
  className?: string;
}) {
  if (identities.length === 0) {
    return null;
  }

  const byIdentity = new Map(
    participants.map((participant) => [participant.identity, participant]),
  );

  const tiles = identities.map((identity) => {
    const participant = byIdentity.get(identity);

    if (!participant) {
      return null;
    }

    const tile = (
      <ParticipantTile
        participant={participant}
        track={findCamera(tracks, identity)}
        fit="cover"
        variant="card"
        onTogglePin={onTogglePin ? () => onTogglePin(identity) : undefined}
      />
    );

    if (layout === 'strip') {
      return (
        <div key={identity} className="w-36 shrink-0">
          {tile}
        </div>
      );
    }

    return <div key={identity}>{tile}</div>;
  });

  const base =
    layout === 'rail'
      ? 'flex w-52 shrink-0 flex-col gap-3 overflow-y-auto xl:w-56'
      : 'flex gap-2 overflow-x-auto pb-1';

  return <div className={`${base} ${className}`}>{tiles}</div>;
}
