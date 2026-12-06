import type { TrackReferenceOrPlaceholder } from '@livekit/components-react';
import type { Participant } from 'livekit-client';

import type { ScreenShareView } from '@shared/lib/select-main-speaker';

import { ParticipantTile } from './ParticipantTile';
import { findCamera, findShare } from './track-lookup';

export function SideParticipants({
  identities,
  participants,
  tracks,
  layout,
  onTogglePin,
  onTogglePinScreen,
  shares = [],
  className = '',
}: {
  identities: readonly string[];
  participants: readonly Participant[];
  tracks: readonly TrackReferenceOrPlaceholder[];
  layout: 'rail' | 'strip';
  onTogglePin?: (identity: string) => void;
  onTogglePinScreen?: (share: ScreenShareView) => void;
  shares?: readonly ScreenShareView[];
  className?: string;
}) {
  if (identities.length === 0 && shares.length === 0) {
    return null;
  }

  const byIdentity = new Map(
    participants.map((participant) => [participant.identity, participant]),
  );

  const shareTiles = shares.map((share) => {
    const participant = byIdentity.get(share.identity);

    if (!participant) {
      return null;
    }

    const tile = (
      <ParticipantTile
        participant={participant}
        track={findShare(tracks, share.trackSid)}
        fit="contain"
        variant="card"
        onTogglePin={onTogglePinScreen ? () => onTogglePinScreen(share) : undefined}
      />
    );

    if (layout === 'strip') {
      return (
        <div key={share.trackSid} className="w-36 shrink-0">
          {tile}
        </div>
      );
    }

    return <div key={share.trackSid}>{tile}</div>;
  });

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

  return <div className={`${base} ${className}`}>{[...shareTiles, ...tiles]}</div>;
}
