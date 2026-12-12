import { useEffect, useRef, useState } from 'react';

import { CircleDot, CircleStop } from 'lucide-react';
import { toast } from 'sonner';

import {
  type RecordingState,
  createScreenRecording,
} from '../model/screen-recording';

export function ScreenRecordingButton({ className }: { className: string }) {
  const [state, setState] = useState<RecordingState>('idle');
  const controller = useRef<ReturnType<typeof createScreenRecording> | null>(null);

  useEffect(() => {
    const recording = createScreenRecording(setState, (message) =>
      toast.error(message),
    );
    controller.current = recording;
    return () => recording.dispose();
  }, []);

  const active = state === 'recording';
  const Icon = active ? CircleStop : CircleDot;
  const label = active
    ? 'Остановить запись экрана'
    : state === 'pending'
      ? 'Подождите…'
      : 'Начать запись экрана';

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
