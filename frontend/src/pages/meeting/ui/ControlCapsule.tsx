import type { RefObject } from 'react';
import { useRef, useState } from 'react';

import {
  MediaDeviceMenu,
  useLocalParticipant,
  useRoomContext,
} from '@livekit/components-react';
import {
  ChevronDown,
  Link2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  Phone,
  Settings,
  Smile,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import type { RoomPanel } from '../lib/room-panel';
import { ReactionPicker } from './ReactionPicker';
import { ScreenRecordingButton } from './ScreenRecordingButton';

const ctl =
  'inline-flex size-11 min-w-0 max-w-full items-center justify-center rounded-full border-0 bg-transparent text-white/90 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6e6e6] max-sm:h-[42px]';

export function ControlCapsule({
  onLeave,
  panel,
  onTogglePanel,
  unread,
  settingsOpen,
  onOpenSettings,
  settingsTriggerRef,
  onSendReaction,
}: {
  onLeave: (disconnect: () => Promise<void>) => void;
  panel: RoomPanel | null;
  onTogglePanel: (panel: RoomPanel) => void;
  unread: number;
  settingsOpen: boolean;
  onOpenSettings: () => void;
  settingsTriggerRef: RefObject<HTMLButtonElement | null>;
  onSendReaction: (emoji: string) => void;
}) {
  const { t } = useTranslation();
  const room = useRoomContext();
  const {
    localParticipant,
    isMicrophoneEnabled,
    isCameraEnabled,
    isScreenShareEnabled,
  } = useLocalParticipant();
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const reactionsAnchorRef = useRef<HTMLDivElement>(null);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast(t('meeting.room.linkCopied'));
    } catch {
      toast(t('meeting.room.copyFailed'));
    }
  };

  const toggleMic = () => {
    void localParticipant
      .setMicrophoneEnabled(!isMicrophoneEnabled)
      .catch(() => undefined);
  };

  const toggleCamera = () => {
    void localParticipant.setCameraEnabled(!isCameraEnabled).catch(() => undefined);
  };

  const toggleShare = () => {
    void localParticipant
      .setScreenShareEnabled(
        !isScreenShareEnabled,
        isScreenShareEnabled ? undefined : { audio: { restrictOwnAudio: true } },
      )
      .catch(() => undefined);
  };

  const chatOpen = panel === 'chat';
  const participantsOpen = panel === 'participants';
  const showUnread = !chatOpen && unread > 0;

  return (
    <div className="flex justify-center max-sm:-mx-2">
      <div
        role="toolbar"
        aria-label={t('meeting.room.toolbar')}
        className="flex max-w-full min-w-0 items-center gap-1 rounded-[28px] border border-white/10 bg-[rgba(20,20,20,.9)] p-1.5 max-sm:gap-0 max-sm:p-1"
      >
        <button
          type="button"
          className={ctl}
          aria-label={t('meeting.room.copyLink')}
          onClick={() => void copyLink()}
        >
          <Link2 className="size-5" strokeWidth={1.5} />
        </button>
        <span
          className="mx-1.5 h-5 w-px shrink-0 bg-white/[0.12] max-sm:hidden"
          aria-hidden
        />
        <button
          type="button"
          className={ctl}
          aria-label={t('meeting.room.microphone')}
          aria-pressed={isMicrophoneEnabled}
          onClick={toggleMic}
        >
          {isMicrophoneEnabled ? (
            <Mic className="size-5" strokeWidth={1.5} />
          ) : (
            <MicOff className="size-5" strokeWidth={1.5} />
          )}
        </button>
        <MediaDeviceMenu
          kind="audioinput"
          requestPermissions
          aria-label={t('meeting.room.selectMicrophone')}
        >
          <ChevronDown className="size-3.5" strokeWidth={1.75} />
        </MediaDeviceMenu>
        <button
          type="button"
          className={ctl}
          aria-label={t('meeting.room.camera')}
          aria-pressed={isCameraEnabled}
          onClick={toggleCamera}
        >
          {isCameraEnabled ? (
            <Video className="size-5" strokeWidth={1.5} />
          ) : (
            <VideoOff className="size-5" strokeWidth={1.5} />
          )}
        </button>
        <MediaDeviceMenu
          kind="videoinput"
          requestPermissions
          aria-label={t('meeting.room.selectCamera')}
        >
          <ChevronDown className="size-3.5" strokeWidth={1.75} />
        </MediaDeviceMenu>
        <button
          type="button"
          className={isScreenShareEnabled ? `${ctl} bg-white/14 text-white!` : ctl}
          aria-label={t('meeting.room.screenShare')}
          aria-pressed={isScreenShareEnabled}
          onClick={toggleShare}
        >
          <MonitorUp className="size-5" strokeWidth={1.5} />
        </button>
        <ScreenRecordingButton className={ctl} />
        <div ref={reactionsAnchorRef} className="relative flex w-11 min-w-0">
          <button
            type="button"
            className={ctl}
            aria-label={t('meeting.room.reactions')}
            aria-haspopup="dialog"
            aria-expanded={reactionsOpen}
            onClick={() => setReactionsOpen((open) => !open)}
          >
            <Smile className="size-5" strokeWidth={1.5} />
          </button>
          {reactionsOpen ? (
            <ReactionPicker
              boundaryRef={reactionsAnchorRef}
              onPick={(emoji) => {
                onSendReaction(emoji);
                setReactionsOpen(false);
              }}
              onClose={() => setReactionsOpen(false)}
            />
          ) : null}
        </div>
        <button
          type="button"
          className={`${ctl} relative`}
          aria-label={t('meeting.room.participants')}
          aria-controls={participantsOpen ? 'meeting-participants' : undefined}
          aria-pressed={participantsOpen}
          aria-expanded={participantsOpen}
          onClick={() => onTogglePanel('participants')}
        >
          <Users aria-hidden className="size-5" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className={`${ctl} relative`}
          aria-label={t('meeting.room.chat')}
          aria-describedby={showUnread ? 'meeting-chat-unread' : undefined}
          aria-controls="meeting-chat"
          aria-pressed={chatOpen}
          aria-expanded={chatOpen}
          onClick={() => onTogglePanel('chat')}
        >
          <MessageSquare className="size-5" strokeWidth={1.5} />
          {showUnread && (
            <span
              aria-hidden
              className="absolute top-1 right-1 size-2 rounded-full bg-rose-400 ring-1 ring-[#141414]"
            />
          )}
        </button>
        <span id="meeting-chat-unread" className="sr-only" role="status">
          {showUnread ? t('meeting.room.unreadMessages') : ''}
        </span>
        <button
          type="button"
          className={settingsOpen ? `${ctl} bg-white/14 text-white!` : ctl}
          aria-label={t('meeting.room.settings')}
          aria-haspopup="dialog"
          aria-expanded={settingsOpen}
          aria-controls="meeting-settings"
          ref={settingsTriggerRef}
          onClick={onOpenSettings}
        >
          <Settings className="size-5" strokeWidth={1.5} />
        </button>
        <span
          className="mx-1.5 h-5 w-px shrink-0 bg-white/[0.12] max-sm:hidden"
          aria-hidden
        />
        <button
          type="button"
          className="inline-flex h-11 w-16 min-w-0 items-center justify-center rounded-[22px] border-0 bg-[#d9363e] text-white hover:bg-[#e5484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6e6e6] max-sm:h-[42px] max-sm:w-[49px]"
          aria-label={t('meeting.room.leave')}
          onClick={() => onLeave(() => room.disconnect())}
        >
          <Phone className="size-5 rotate-[135deg]" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
