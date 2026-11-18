import { useEffect, useRef } from 'react';

import { useNavigate } from 'react-router';

import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';

import { meetingStageStore } from '@shared/meeting/meeting-stage-store';

import { ControlCapsule } from './ControlCapsule';
import { LiquidMetalBackground } from './LiquidMetalBackground';
import { RoomStage } from './RoomStage';
import { useSpeakerSelection } from './use-speaker-selection';

import './meeting-room.css';

function RoomBody({ onLeave }: { onLeave: () => void }) {
  const { selection, participants, tracks } = useSpeakerSelection();

  return (
    <>
      <RoomAudioRenderer />
      <RoomStage selection={selection} participants={participants} tracks={tracks} />
      <ControlCapsule onLeave={onLeave} />
    </>
  );
}

export function MeetingRoom({
  token,
  livekitUrl,
  onFatal,
}: {
  token: string;
  livekitUrl: string;
  onFatal: () => void;
}) {
  const navigate = useNavigate();
  const leaving = useRef(false);

  useEffect(() => {
    meetingStageStore.setOpen(true);
    return () => meetingStageStore.setOpen(false);
  }, []);

  return (
    <div className="meeting-room fixed inset-0 z-50 text-white">
      <LiquidMetalBackground />
      <LiveKitRoom
        serverUrl={livekitUrl}
        token={token}
        connect
        audio
        video
        className="relative flex h-full flex-col bg-transparent"
        onDisconnected={() => {
          if (leaving.current) {
            navigate('/');
            return;
          }

          onFatal();
        }}
      >
        <RoomBody
          onLeave={() => {
            leaving.current = true;
          }}
        />
      </LiveKitRoom>
    </div>
  );
}
