import {
  type TrackReference,
  type TrackReferenceOrPlaceholder,
  VideoTrack,
  useIsSpeaking,
  useParticipantTracks,
} from '@livekit/components-react';
import { type Participant, Track } from 'livekit-client';
import { Maximize2, Mic, MicOff, Minimize2, User, Video, VideoOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { QualityBars } from './QualityBars';
import { TileVolumeControl } from './TileVolumeControl';

function publishedTrack(
  track?: TrackReferenceOrPlaceholder,
): TrackReference | undefined {
  if (track?.publication?.track && !track.publication.isMuted) {
    return track as TrackReference;
  }

  return undefined;
}

export function ParticipantTile({
  participant,
  track,
  fit,
  variant,
  grid = false,
  pinned = false,
  onTogglePin,
}: {
  participant: Participant;
  track?: TrackReferenceOrPlaceholder;
  fit: 'cover' | 'contain';
  variant: 'stage' | 'card';
  grid?: boolean;
  pinned?: boolean;
  onTogglePin?: () => void;
}) {
  const { t } = useTranslation();
  // Subscribe once for both device getters, even when the tile shows a screen share.
  useParticipantTracks([Track.Source.Camera, Track.Source.Microphone], participant.identity);
  const { isCameraEnabled, isMicrophoneEnabled } = participant;
  const CameraIcon = isCameraEnabled ? Video : VideoOff;
  const MicIcon = isMicrophoneEnabled ? Mic : MicOff;
  const name = participant.name || participant.identity;
  const video = publishedTrack(track);
  const mirror = participant.isLocal && video?.source === Track.Source.Camera;
  const isSpeaking = useIsSpeaking(participant);
  const stage = variant === 'stage';
  const iconClass = stage ? 'size-3.5 shrink-0' : 'size-3 shrink-0';
  const pinLabel = t(
    pinned ? 'meeting.participant.unpin' : 'meeting.participant.pin',
    { name },
  );

  const videoFit =
    fit === 'cover'
      ? 'h-full w-full object-cover'
      : 'h-full w-full bg-black/40 object-contain';

  const cardSize = grid ? 'h-full w-full min-h-0 min-w-0' : 'aspect-video w-full';
  const root = stage
    ? 'participant-tile participant-tile--stage absolute inset-0 rounded-3xl'
    : `participant-tile participant-tile--card relative ${cardSize} overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101010]`;

  const avatarCircle = stage
    ? 'flex size-[104px] items-center justify-center rounded-full border border-white/14 bg-white/5 text-white/90'
    : 'flex size-10 items-center justify-center rounded-full bg-white/5';

  const chip = stage
    ? 'absolute bottom-4 left-4 z-10 flex h-9 max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-[18px] border border-white/10 bg-[rgba(10,10,10,.7)] px-3.5 text-base text-white'
    : 'absolute bottom-2 left-2 z-10 flex h-7 max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-[14px] border border-white/30 bg-white/15 px-2.5 text-xs text-white';

  return (
    <div className={root} data-speaking={isSpeaking}>
      {video ? (
        <VideoTrack
          trackRef={video}
          className={mirror ? `${videoFit} -scale-x-100` : videoFit}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className={avatarCircle}>
            <User className={stage ? 'size-10' : 'size-6'} />
          </div>
        </div>
      )}
      {onTogglePin ? (
        <button
          type="button"
          className={`absolute top-2 right-2 z-20 flex touch-manipulation items-center justify-center rounded-full border border-white/10 bg-black/60 text-white transition-colors hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${stage ? 'size-11' : 'size-9'}`}
          aria-label={pinLabel}
          title={pinLabel}
          aria-pressed={pinned}
          onClick={onTogglePin}
        >
          {pinned ? (
            <Minimize2 aria-hidden className="size-4" />
          ) : (
            <Maximize2 aria-hidden className="size-4" />
          )}
        </button>
      ) : null}
      <TileVolumeControl participant={participant} variant={variant} />
      <div className={chip}>
        <CameraIcon
          role="img"
          aria-label={
            isCameraEnabled
              ? t('meeting.participant.cameraOn')
              : t('meeting.participant.cameraOff')
          }
          className={iconClass}
        />
        <MicIcon
          role="img"
          aria-label={
            isMicrophoneEnabled
              ? t('meeting.participant.micOn')
              : t('meeting.participant.micOff')
          }
          className={iconClass}
        />
        <QualityBars participant={participant} stage={stage} />
        <span className="truncate">{name}</span>
      </div>
    </div>
  );
}
