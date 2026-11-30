import {
  useIsSpeaking,
  VideoTrack,
  type TrackReference,
  type TrackReferenceOrPlaceholder,
} from '@livekit/components-react';
import { Track, type Participant } from 'livekit-client';
import { MicOff, User } from 'lucide-react';

function publishedTrack(track?: TrackReferenceOrPlaceholder): TrackReference | undefined {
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
}: {
  participant: Participant;
  track?: TrackReferenceOrPlaceholder;
  fit: 'cover' | 'contain';
  variant: 'stage' | 'card';
}) {
  const name = participant.name || participant.identity;
  const video = publishedTrack(track);
  const mirror = participant.isLocal && video?.source === Track.Source.Camera;
  const isSpeaking = useIsSpeaking(participant);
  const stage = variant === 'stage';

  const videoFit =
    fit === 'cover' ? 'h-full w-full object-cover' : 'h-full w-full bg-black/40 object-contain';

  const root = stage
    ? 'participant-tile participant-tile--stage absolute inset-0 rounded-3xl'
    : 'participant-tile participant-tile--card relative aspect-video w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101010]';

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
      <div className={chip}>
        {participant.isMicrophoneEnabled ? null : (
          <MicOff className={stage ? 'size-3.5 shrink-0' : 'size-3 shrink-0'} />
        )}
        <span className="truncate">{name}</span>
      </div>
    </div>
  );
}
