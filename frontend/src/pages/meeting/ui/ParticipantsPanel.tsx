import { useParticipantTracks } from '@livekit/components-react';
import { type Participant, Track } from 'livekit-client';
import { Mic, MicOff, User, Video, VideoOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { RoomPanelFrame } from './ChatPanel';

function ParticipantRow({ participant }: { participant: Participant }) {
  const { t } = useTranslation();
  useParticipantTracks(
    [Track.Source.Camera, Track.Source.Microphone],
    participant.identity,
  );
  const { isMicrophoneEnabled, isCameraEnabled, isLocal } = participant;
  const Microphone = isMicrophoneEnabled ? Mic : MicOff;
  const Camera = isCameraEnabled ? Video : VideoOff;
  const name =
    participant.name ||
    participant.identity ||
    t('meeting.participant.fallback');

  return (
    <li className="flex items-center gap-3 rounded-2xl px-3 py-3 text-sm">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10">
        <User aria-hidden className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 items-baseline gap-1">
        <span className="truncate" title={name}>
          {name}
        </span>
        {isLocal && (
          <span className="shrink-0 text-xs text-white/60">
            {t('meeting.participant.you')}
          </span>
        )}
      </span>
      <Microphone
        role="img"
        aria-label={
          isMicrophoneEnabled
            ? t('meeting.participant.micOn')
            : t('meeting.participant.micOff')
        }
        className="size-4 shrink-0 text-white/80"
      />
      <Camera
        role="img"
        aria-label={
          isCameraEnabled
            ? t('meeting.participant.cameraOn')
            : t('meeting.participant.cameraOff')
        }
        className="size-4 shrink-0 text-white/80"
      />
    </li>
  );
}

export function ParticipantsPanel({
  participants,
  onClose,
}: {
  participants: readonly Participant[];
  onClose: () => void;
}) {
  const { t } = useTranslation();

  return (
    <RoomPanelFrame
      id="meeting-participants"
      title={t('meeting.participants.title', { total: participants.length })}
      closeLabel={t('meeting.participants.close')}
      open
      onClose={onClose}
    >
      <ul className="flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain">
        {participants.map((participant) => (
          <ParticipantRow key={participant.identity} participant={participant} />
        ))}
      </ul>
    </RoomPanelFrame>
  );
}
