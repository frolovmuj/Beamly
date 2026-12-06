import { useEffect, useRef, useState } from 'react';

import { useNavigate } from 'react-router';

import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import { Track } from 'livekit-client';

import { resolvePinnedTile, togglePinnedTile } from '@shared/lib/pinned-tile';
import type { MainTile } from '@shared/lib/select-main-speaker';
import { meetingStageStore } from '@shared/meeting/meeting-stage-store';
import { participantVolumeStore } from '@shared/meeting/participant-volume-store';

import { AudioSettingsDialog } from './AudioSettingsDialog';
import { CallTimer } from './CallTimer';
import { ChatPanel } from './ChatPanel';
import { ControlCapsule } from './ControlCapsule';
import { ParticipantVolumeSync } from './ParticipantVolumeSync';
import { ReactionLayer } from './ReactionLayer';
import { RoomStage } from './RoomStage';
import { SideParticipants } from './SideParticipants';
import './meeting-room.css';
import { useNoiseSuppression } from './use-noise-suppression';
import { useReactions } from './use-reactions';
import { useSpeakerSelection } from './use-speaker-selection';

const ROOM_FONT_FAMILY =
  "'Fredoka Variable', 'Inter Variable', system-ui, sans-serif";
const TOP_GLOW =
  'radial-gradient(ellipse 60% 32% at 40% 0%, rgba(255,255,255,.07), rgba(255,255,255,0) 100%)';

function RoomBody({
  onLeave,
  startedAt,
}: {
  onLeave: () => void;
  startedAt: number | null;
}) {
  const { selection, participants, tracks } = useSpeakerSelection();
  const [pinnedTile, setPinnedTile] = useState<MainTile>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsTriggerRef = useRef<HTMLButtonElement>(null);
  const { snapshot, setEnabled } = useNoiseSuppression();
  const { reactions, sendReaction } = useReactions();
  const toggleChat = () => setChatOpen((open) => !open);
  const validPin = resolvePinnedTile(
    pinnedTile,
    participants.map((participant) => participant.identity),
    tracks.flatMap((track) =>
      track.source === Track.Source.ScreenShare && track.publication
        ? [track.publication.trackSid]
        : [],
    ),
  );

  if (pinnedTile && !validPin) {
    setPinnedTile(null);
  }

  const renderedSelection = validPin
    ? { ...selection, main: validPin, side: [] }
    : selection;
  const mainTile = renderedSelection.main;
  const togglePin = (target: NonNullable<MainTile>) =>
    setPinnedTile((current) => togglePinnedTile(current, target));

  return (
    <>
      <RoomAudioRenderer />
      <ParticipantVolumeSync />
      <div className="flex min-h-0 flex-1 gap-4 p-4 sm:p-5">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-none justify-center">
            <CallTimer startedAt={startedAt} />
          </div>
          <RoomStage
            className="min-h-0 flex-1"
            selection={renderedSelection}
            participants={participants}
            tracks={tracks}
            pinned={validPin !== null}
            onTogglePin={mainTile ? () => togglePin(mainTile) : undefined}
          />
          {!validPin ? (
            <SideParticipants
              layout="strip"
              className="lg:hidden"
              identities={renderedSelection.side}
              participants={participants}
              tracks={tracks}
              shares={renderedSelection.extraShares}
              onTogglePin={(identity) => togglePin({ kind: 'camera', identity })}
              onTogglePinScreen={(share) =>
                togglePin({
                  kind: 'screen',
                  identity: share.identity,
                  trackSid: share.trackSid,
                })
              }
            />
          ) : null}
          <div className="relative">
            <ReactionLayer reactions={reactions} />
            <ControlCapsule
              onLeave={onLeave}
              chatOpen={chatOpen}
              onToggleChat={toggleChat}
              settingsOpen={settingsOpen}
              onOpenSettings={() => setSettingsOpen(true)}
              settingsTriggerRef={settingsTriggerRef}
              onSendReaction={sendReaction}
            />
          </div>
        </div>
        {!validPin ? (
          <SideParticipants
            layout="rail"
            className="hidden lg:flex"
            identities={renderedSelection.side}
            participants={participants}
            tracks={tracks}
            shares={renderedSelection.extraShares}
            onTogglePin={(identity) => togglePin({ kind: 'camera', identity })}
            onTogglePinScreen={(share) =>
              togglePin({
                kind: 'screen',
                identity: share.identity,
                trackSid: share.trackSid,
              })
            }
          />
        ) : null}
        <ChatPanel open={chatOpen} onClose={() => setChatOpen(false)} />
        <AudioSettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          triggerRef={settingsTriggerRef}
          snapshot={snapshot}
          onEnabledChange={(provider, enabled) => void setEnabled(enabled, provider)}
        />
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
    return () => {
      meetingStageStore.setOpen(false);
      participantVolumeStore.reset();
    };
  }, []);

  return (
    <div
      className="meeting-room fixed inset-0 z-50 h-dvh overflow-hidden bg-[#0a0a0a] font-medium tracking-[.01em] text-white"
      style={{ fontFamily: ROOM_FONT_FAMILY }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: TOP_GLOW }}
      />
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
