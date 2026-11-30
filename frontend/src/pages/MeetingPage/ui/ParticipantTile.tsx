import {
  VideoTrack,
  type TrackReference,
  type TrackReferenceOrPlaceholder,
} from '@livekit/components-react';
import type { Participant } from 'livekit-client';
import { MicOff, User } from 'lucide-react';

const frame =
  'relative overflow-hidden rounded-3xl border border-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]';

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
  large = false,
}: {
  participant: Participant;
  track?: TrackReferenceOrPlaceholder;
  fit: 'cover' | 'contain';
  large?: boolean;
}) {
  const name = participant.name || participant.identity;
  const video = publishedTrack(track);

  return (
    <div className={large ? `${frame} h-full min-h-0` : `${frame} aspect-video w-full`}>
      {video ? (
        <VideoTrack
          trackRef={video}
          className={
            fit === 'cover'
              ? 'h-full w-full object-cover'
              : 'h-full w-full bg-black/40 object-contain'
          }
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-white/10 backdrop-blur-xl">
          <div
            className={
              large
                ? 'flex size-24 items-center justify-center rounded-full bg-white/15'
                : 'flex size-14 items-center justify-center rounded-full bg-white/15'
            }
          >
            <User className={large ? 'size-10' : 'size-6'} />
          </div>
        </div>
      )}
      <div className="absolute bottom-3 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-2.5 py-1 text-xs text-white backdrop-blur-md">
        {participant.isMicrophoneEnabled ? null : <MicOff className="size-3 shrink-0" />}
        <span className="truncate">{name}</span>
      </div>
    </div>
  );
}