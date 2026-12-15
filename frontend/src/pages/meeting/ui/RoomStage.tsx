import type { TrackReferenceOrPlaceholder } from '@livekit/components-react';
import type { Participant } from 'livekit-client';
import { useTranslation } from 'react-i18next';

import type { MainTile } from '../lib/select-main-speaker';

import { ParticipantTile } from './ParticipantTile';
import { StageDotGrid } from './StageDotGrid';
import { resolveTileMedia } from '../lib/track-lookup';

const CENTER_GLOW =
  'radial-gradient(ellipse 34% 44% at 50% 50%, rgba(255,255,255,.1), rgba(255,255,255,0) 100%)';

export function RoomStage({
  main,
  participants,
  tracks,
  pinned,
  onTogglePin,
  className = '',
}: {
  main: MainTile;
  participants: readonly Participant[];
  tracks: readonly TrackReferenceOrPlaceholder[];
  pinned?: boolean;
  onTogglePin?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const mainParticipant = main
    ? participants.find((participant) => participant.identity === main.identity)
    : undefined;

  return (
    <section
      aria-label={t('meeting.stage')}
      className={`relative min-h-0 flex-1 overflow-hidden rounded-3xl border border-white/[0.08] bg-[#101010] ${className}`}
    >
      <div
        aria-hidden
        className="stage-ambient-glow pointer-events-none absolute inset-0"
        style={{ background: CENTER_GLOW }}
      />
      <StageDotGrid />
      {main && mainParticipant ? (
        <ParticipantTile
          participant={mainParticipant}
          {...resolveTileMedia(tracks, main)}
          variant="stage"
          pinned={pinned}
          onTogglePin={onTogglePin}
        />
      ) : null}
    </section>
  );
}
