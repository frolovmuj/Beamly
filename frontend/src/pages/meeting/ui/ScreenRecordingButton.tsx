import { useEffect, useRef, useState } from 'react';

import { CircleDot, CircleStop } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import {
  type RecordingError,
  type RecordingState,
  createScreenRecording,
} from '../model/screen-recording';

const recordingErrorKeys: Record<RecordingError, string> = {
  unsupported: 'meeting.recording.errors.unsupported',
  cancelled: 'meeting.recording.errors.cancelled',
  start_failed: 'meeting.recording.errors.startFailed',
  interrupted: 'meeting.recording.errors.interrupted',
  save_failed: 'meeting.recording.errors.saveFailed',
  stop_failed: 'meeting.recording.errors.stopFailed',
};

export function ScreenRecordingButton({ className }: { className: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<RecordingState>('idle');
  const controller = useRef<ReturnType<typeof createScreenRecording> | null>(null);
  const translate = useRef(t);

  useEffect(() => {
    translate.current = t;
  }, [t]);

  useEffect(() => {
    const recording = createScreenRecording(setState, (error) =>
      toast.error(translate.current(recordingErrorKeys[error])),
    );
    controller.current = recording;
    return () => recording.dispose();
  }, []);

  const active = state === 'recording';
  const Icon = active ? CircleStop : CircleDot;
  const label = active
    ? t('meeting.recording.stop')
    : state === 'pending'
      ? t('meeting.recording.pending')
      : t('meeting.recording.start');

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={state === 'pending'}
      onClick={() =>
        active ? controller.current?.stop() : void controller.current?.start()
      }
      className={`${className} disabled:opacity-50`}
    >
      <Icon aria-hidden="true" className="size-5" strokeWidth={1.5} />
    </button>
  );
}
