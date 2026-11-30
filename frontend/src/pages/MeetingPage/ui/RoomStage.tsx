import type { TrackReferenceOrPlaceholder } from '@livekit/components-react';
import { Track, type Participant } from 'livekit-client';

import type { SpeakerSelection } from '@shared/lib/select-main-speaker';

import { ParticipantTile } from './ParticipantTile';

function findCamera(tracks: readonly TrackReferenceOrPlaceholder[], identity: string) {
  const track = tracks.find(
    (item) => item.participant.identity === identity && item.source === Track.Source.Camera,
  );

  if (!track?.publication?.track) {
    return undefined;
  }

  return track;
}

function findShare(tracks: readonly TrackReferenceOrPlaceholder[], trackSid: string) {
  const track = tracks.find((item) => item.publication?.trackSid === trackSid);

  if (!track?.publication?.track) {
    return undefined;
  }

  return track;
}

export function RoomStage({
  selection,
  participants,
  tracks,
}: {
  selection: SpeakerSelection;
  participants: readonly Participant[];
  tracks: readonly TrackReferenceOrPlaceholder[];
}) {
  const byIdentity = new Map(participants.map((participant) => [participant.identity, participant]));

  if (!selection.main) {
    return <div className="min-h-0 flex-1" />;
  }

  const mainParticipant = byIdentity.get(selection.main.identity);
  const mainTrack =
    selection.main.kind === 'screen'
      ? findShare(tracks, selection.main.trackSid)
      : findCamera(tracks, selection.main.identity);

  return (
    <div className="flex min-h-0 flex-1 gap-4 px-4 pt-4 pb-28">
      <div className="min-h-0 min-w-0 flex-1">
        {mainParticipant ? (
          <ParticipantTile
            participant={mainParticipant}
            track={mainTrack}
            fit={selection.main.kind === 'screen' ? 'contain' : 'cover'}
            large
          />
        ) : null}
      </div>
      {selection.side.length > 0 ? (
        <div className="flex w-56 shrink-0 flex-col gap-3 overflow-y-auto pr-1">
          {selection.side.map((identity) => {
            const participant = byIdentity.get(identity);

            if (!participant) {
              return null;
            }

            return (
              <ParticipantTile
                key={identity}
                participant={participant}
                track={findCamera(tracks, identity)}
                fit="cover"
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}