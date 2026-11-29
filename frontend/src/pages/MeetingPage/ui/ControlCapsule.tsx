import { MediaDeviceMenu, useLocalParticipant, useRoomContext } from '@livekit/components-react';
import {
  ChevronDown,
  Link2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react';
import { toast } from 'sonner';

const iconButton =
  'inline-flex size-10 items-center justify-center rounded-full text-white hover:bg-white/15';

export function ControlCapsule({
  onLeave,
  chatOpen,
  onToggleChat,
}: {
  onLeave: () => void;
  chatOpen: boolean;
  onToggleChat: () => void;
}) {
  const room = useRoomContext();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } =
    useLocalParticipant();

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast('Ссылка скопирована');
    } catch {
      toast('Не удалось скопировать ссылку');
    }
  };

  const toggleMic = () => {
    void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(() => undefined);
  };

  const toggleCamera = () => {
    void localParticipant.setCameraEnabled(!isCameraEnabled).catch(() => undefined);
  };

  const toggleShare = () => {
    void localParticipant.setScreenShareEnabled(!isScreenShareEnabled).catch(() => undefined);
  };

  const leave = () => {
    onLeave();
    room.disconnect();
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex justify-center">
      <div className="pointer-events-auto relative flex items-center">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-full border border-white/30 bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] backdrop-blur-xl"
        />
        <div className="relative flex items-center gap-1 px-2 py-2">
        <button type="button" className={iconButton} aria-label="Скопировать ссылку" onClick={() => void copyLink()}>
          <Link2 className="size-4" />
        </button>
        <button
          type="button"
          className={iconButton}
          aria-label="Микрофон"
          aria-pressed={isMicrophoneEnabled}
          onClick={toggleMic}
        >
          {isMicrophoneEnabled ? <Mic className="size-4" /> : <MicOff className="size-4" />}
        </button>
        <MediaDeviceMenu kind="audioinput" requestPermissions aria-label="Выбор микрофона">
          <ChevronDown className="size-3" />
        </MediaDeviceMenu>
        <button
          type="button"
          className={iconButton}
          aria-label="Камера"
          aria-pressed={isCameraEnabled}
          onClick={toggleCamera}
        >
          {isCameraEnabled ? <Video className="size-4" /> : <VideoOff className="size-4" />}
        </button>
        <MediaDeviceMenu kind="videoinput" requestPermissions aria-label="Выбор камеры">
          <ChevronDown className="size-3" />
        </MediaDeviceMenu>
        <button
          type="button"
          className={iconButton}
          aria-label="Демонстрация экрана"
          aria-pressed={isScreenShareEnabled}
          onClick={toggleShare}
        >
          <MonitorUp className="size-4" />
        </button>
        <button
          type="button"
          className={chatOpen ? `${iconButton} bg-white/15` : iconButton}
          aria-label="Чат"
          aria-controls="meeting-chat"
          aria-pressed={chatOpen}
          aria-expanded={chatOpen}
          onClick={onToggleChat}
        >
          <MessageSquare className="size-4" />
        </button>
        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-full bg-red-600 text-white hover:bg-red-500"
          aria-label="Выйти"
          onClick={leave}
        >
          <PhoneOff className="size-4" />
        </button>
        </div>
      </div>
    </div>
  );
}
