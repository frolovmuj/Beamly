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
  Video,
  VideoOff,
} from 'lucide-react';
import { toast } from 'sonner';

import { ReactionPicker } from './ReactionPicker';
import { ScreenRecordingButton } from './ScreenRecordingButton';

const ctl =
  'inline-flex size-11 min-w-0 max-w-full items-center justify-center rounded-full border-0 bg-transparent text-white/90 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6e6e6] max-sm:h-[42px]';

export function ControlCapsule({
  onLeave,
  chatOpen,
  onToggleChat,
  settingsOpen,
  onOpenSettings,
  settingsTriggerRef,
  onSendReaction,
}: {
  onLeave: () => void;
  chatOpen: boolean;
  onToggleChat: () => void;
  settingsOpen: boolean;
  onOpenSettings: () => void;
  settingsTriggerRef: RefObject<HTMLButtonElement | null>;
  onSendReaction: (emoji: string) => void;
}) {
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
      toast('Ссылка скопирована');
    } catch {
      toast('Не удалось скопировать ссылку');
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

  const leave = () => {
    onLeave();
    room.disconnect();
  };

  return (
    <div className="flex justify-center max-sm:-mx-2">
      <div
        role="toolbar"
        aria-label="Управление встречей"
        className="flex min-w-0 items-center gap-1 rounded-[28px] border border-white/10 bg-[rgba(20,20,20,.9)] p-1.5 max-sm:gap-0 max-sm:p-1"
      >
        <button
          type="button"
          className={ctl}
          aria-label="Скопировать ссылку"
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
          aria-label="Микрофон"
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
          aria-label="Выбор микрофона"
        >
          <ChevronDown className="size-3.5" strokeWidth={1.75} />
        </MediaDeviceMenu>
        <button
          type="button"
          className={ctl}
          aria-label="Камера"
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
          aria-label="Выбор камеры"
        >
          <ChevronDown className="size-3.5" strokeWidth={1.75} />
        </MediaDeviceMenu>
        <button
          type="button"
          className={isScreenShareEnabled ? `${ctl} bg-white/14 text-white!` : ctl}
          aria-label="Демонстрация экрана"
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
            aria-label="Реакции"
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
          className={chatOpen ? `${ctl} bg-white/14 text-white!` : ctl}
          aria-label="Чат"
          aria-controls="meeting-chat"
          aria-pressed={chatOpen}
          aria-expanded={chatOpen}
          onClick={onToggleChat}
        >
          <MessageSquare className="size-5" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className={settingsOpen ? `${ctl} bg-white/14 text-white!` : ctl}
          aria-label="Настройки"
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
          aria-label="Выйти"
          onClick={leave}
        >
          <Phone className="size-5 rotate-[135deg]" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
