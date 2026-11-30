import { useEffect, useRef, useState } from 'react';

import { useNavigate } from 'react-router';

import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';

import { meetingStageStore } from '@shared/meeting/meeting-stage-store';

import { CallTimer } from './CallTimer';
import { ChatPanel } from './ChatPanel';
import { ControlCapsule } from './ControlCapsule';
import { RoomStage } from './RoomStage';
import { SideParticipants } from './SideParticipants';
import { useSpeakerSelection } from './use-speaker-selection';

import './meeting-room.css';

const ROOM_FONT_FAMILY = "'Fredoka Variable', 'Inter Variable', system-ui, sans-serif";
const TOP_GLOW =
  'radial-gradient(ellipse 60% 32% at 40% 0%, rgba(255,255,255,.07), rgba(255,255,255,0) 100%)';

function RoomBody({ onLeave, startedAt }: { onLeave: () => void; startedAt: number | null }) {
  const { selection, participants, tracks } = useSpeakerSelection();
  const [chatOpen, setChatOpen] = useState(false);
  const toggleChat = () => setChatOpen((open) => !open);

  return (
    <>
      <RoomAudioRenderer />
      <div className="flex min-h-0 flex-1 gap-4 p-4 sm:p-5">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-none justify-center">
            <CallTimer startedAt={startedAt} />
          </div>
          <RoomStage
            className="min-h-0 flex-1"
            selection={selection}
            participants={participants}
            tracks={tracks}
          />
          <SideParticipants
            layout="strip"
            className="lg:hidden"
            identities={selection.side}
            participants={participants}
            tracks={tracks}
          />
          <ControlCapsule onLeave={onLeave} chatOpen={chatOpen} onToggleChat={toggleChat} />
        </div>
        <SideParticipants
          layout="rail"
          className="hidden lg:flex"
          identities={selection.side}
          participants={participants}
          tracks={tracks}
        />
        <ChatPanel open={chatOpen} onClose={() => setChatOpen(false)} />
      </div>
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
  const [startedAt, setStartedAt] = useState<number | null>(null);

  useEffect(() => {
    meetingStageStore.setOpen(true);
    return () => meetingStageStore.setOpen(false);
  }, []);

  return (
    <div
      className="meeting-room fixed inset-0 z-50 h-dvh overflow-hidden bg-[#0a0a0a] font-medium tracking-[.01em] text-white"
      style={{ fontFamily: ROOM_FONT_FAMILY }}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: TOP_GLOW }} />
      <LiveKitRoom
        serverUrl={livekitUrl}
        token={token}
        connect
        audio={false}
        video={false}
        className="relative flex h-full flex-col bg-transparent"
        onConnected={() => setStartedAt((current) => current ?? Date.now())}
        onDisconnected={() => {
          if (leaving.current) {
            navigate('/');
            return;
          }

          onFatal();
        }}
      >
        <RoomBody
          startedAt={startedAt}
          onLeave={() => {
            leaving.current = true;
          }}
        />
      </LiveKitRoom>
    </div>
  );
}
