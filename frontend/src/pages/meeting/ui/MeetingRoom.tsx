import { useEffect, useRef, useState } from 'react';

import { useNavigate } from 'react-router';

import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';

import { meetingStageStore } from '@entities/meeting';

import { createJoinSound } from '../lib/join-sound';
import { resolvePinnedTile, togglePinnedTile } from '../lib/pinned-tile';
import { createRoomExit } from '../lib/room-exit';
import { type RoomPanel, toggleRoomPanel } from '../lib/room-panel';
import type { MainTile } from '../lib/select-main-speaker';
import { participantVolumeStore } from '../model/participant-volume-store';
import { type RoomLayout, gridTiles, sideTiles } from '../model/room-layout';
import { useNoiseSuppression } from '../model/use-noise-suppression';
import { useReactions } from '../model/use-reactions';
import { useSpeakerSelection } from '../model/use-speaker-selection';
import { AudioSettingsDialog } from './AudioSettingsDialog';
import { CallTimer } from './CallTimer';
import { ChatPanel } from './ChatPanel';
import { ControlCapsule } from './ControlCapsule';
import { LayoutPicker } from './LayoutPicker';
import { ParticipantGrid } from './ParticipantGrid';
import { ParticipantVolumeSync } from './ParticipantVolumeSync';
import { ParticipantsPanel } from './ParticipantsPanel';
import { ReactionLayer } from './ReactionLayer';
import { RoomStage } from './RoomStage';
import { SideParticipants } from './SideParticipants';
import './meeting-room.css';

const ROOM_FONT_FAMILY =
  "'Fredoka Variable', 'Inter Variable', system-ui, sans-serif";
const TOP_GLOW =
  'radial-gradient(ellipse 60% 32% at 40% 0%, rgba(255,255,255,.07), rgba(255,255,255,0) 100%)';

function RoomBody({
  onLeave,
  startedAt,
}: {
  onLeave: (disconnect: () => Promise<void>) => void;
  startedAt: number | null;
}) {
  const { selection, participants, tracks, shares } = useSpeakerSelection();
  const [layout, setLayout] = useState<RoomLayout>('speaker');
  const [pinnedTile, setPinnedTile] = useState<MainTile>(null);
  const [panel, setPanel] = useState<RoomPanel | null>(null);
  const [unread, setUnread] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsTriggerRef = useRef<HTMLButtonElement>(null);
  const { snapshot, setEnabled } = useNoiseSuppression();
  const { reactions, sendReaction } = useReactions();
  const togglePanel = (target: RoomPanel) =>
    setPanel((current) => toggleRoomPanel(current, target));
  const closePanel = () => setPanel(null);
  const identities = participants.map((participant) => participant.identity);
  const validPin = resolvePinnedTile(
    pinnedTile,
    identities,
    shares.map((share) => share.trackSid),
  );

  if (pinnedTile && !validPin) {
    setPinnedTile(null);
  }

  const mainTile = validPin ?? selection.main;
  const togglePin = (target: NonNullable<MainTile>) =>
    setPinnedTile((current) => togglePinnedTile(current, target));
  const showSide = !validPin && layout === 'speaker';
  const sideProps = {
    tiles: sideTiles(selection),
    participants,
    tracks,
    onTogglePin: togglePin,
  };

  return (
    <>
      <RoomAudioRenderer />
      <ParticipantVolumeSync />
      <header className="grid grid-cols-[1fr_auto_1fr] items-center px-4 pt-4 sm:px-5 sm:pt-5 [&>time]:col-start-2">
        <CallTimer startedAt={startedAt} />
        <LayoutPicker
          layout={layout}
          onLayout={(mode) => {
            setPinnedTile(null);
            setLayout(mode);
          }}
        />
      </header>
      <div className="flex min-h-0 flex-1 gap-4 p-4 sm:p-5">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {!validPin && layout === 'grid' ? (
            <ParticipantGrid
              participants={participants}
              tracks={tracks}
              tiles={gridTiles(identities, shares)}
              onTogglePin={togglePin}
            />
          ) : (
            <RoomStage
              main={mainTile}
              participants={participants}
              tracks={tracks}
              pinned={validPin !== null}
              onTogglePin={mainTile ? () => togglePin(mainTile) : undefined}
            />
          )}
          {showSide && (
            <SideParticipants layout="strip" className="lg:hidden" {...sideProps} />
          )}
          <div className="relative">
            <ReactionLayer reactions={reactions} />
            <ControlCapsule
              onLeave={onLeave}
              panel={panel}
              onTogglePanel={togglePanel}
              unread={unread}
              settingsOpen={settingsOpen}
              onOpenSettings={() => setSettingsOpen(true)}
              settingsTriggerRef={settingsTriggerRef}
              onSendReaction={sendReaction}
            />
          </div>
        </div>
        {showSide && (
          <SideParticipants
            layout="rail"
            className="hidden lg:flex"
            {...sideProps}
          />
        )}
        <ChatPanel
          open={panel === 'chat'}
          onClose={closePanel}
          onUnreadChange={setUnread}
        />
        {panel === 'participants' && (
          <ParticipantsPanel participants={participants} onClose={closePanel} />
        )}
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
  const [exit] = useState(createRoomExit);
  const [joinSound] = useState(createJoinSound);
  const [startedAt, setStartedAt] = useState<number | null>(null);

  useEffect(() => {
    meetingStageStore.setOpen(true);
    return () => {
      joinSound.stop();
      meetingStageStore.setOpen(false);
      participantVolumeStore.reset();
    };
  }, [joinSound]);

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
        onConnected={() => {
          if (exit.leaving) return;
          setStartedAt((current) => current ?? Date.now());
          joinSound.play();
        }}
        onDisconnected={() => {
          exit.disconnected(onFatal);
        }}
      >
        <RoomBody
          startedAt={startedAt}
          onLeave={(disconnect) => exit.leave(navigate, disconnect)}
        />
      </LiveKitRoom>
    </div>
  );
}
