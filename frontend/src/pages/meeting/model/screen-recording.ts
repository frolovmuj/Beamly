export type RecordingState = 'idle' | 'pending' | 'recording';

function download(chunks: Blob[], mimeType: string) {
  const type = chunks[0]?.type || mimeType;
  const extension = type.split(';')[0].split('/')[1];
  if (!chunks.length || (extension !== 'mp4' && extension !== 'webm')) {
    throw new Error('Empty or unsupported recording');
  }

  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob(chunks, { type }));
  try {
    link.href = url;
    link.download = `Beamly-${new Date().toISOString().replaceAll(':', '-')}.${extension}`;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    // Give the browser time to start reading the download.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function createScreenRecording(
  onState: (state: RecordingState) => void,
  onError: (message: string) => void,
) {
  let state: RecordingState = 'idle';
  let disposed = false;
  let recorder: MediaRecorder | undefined;

  function update(next: RecordingState) {
    state = next;
    if (!disposed) onState(next);
  }

  function stop() {
    if (!recorder || state !== 'recording') return;
    update('pending');
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch {
      onError('Не удалось штатно завершить запись экрана');
    } finally {
      // Ending all tracks also triggers the final dataavailable and stop events.
      recorder?.stream.getTracks().forEach((track) => track.stop());
    }
  }

  async function start() {
    if (disposed || state !== 'idle') return;
    if (
      !globalThis.navigator?.mediaDevices?.getDisplayMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      onError('Браузер не поддерживает запись экрана');
      return;
    }

    update('pending');
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      const video = stream.getVideoTracks()[0];
      if (disposed) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      if (!video || video.readyState === 'ended') throw new Error('No live video');

      const mimeType = ['video/webm', 'video/mp4'].find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const current = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      let failed = false;

      current.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      current.onerror = () => {
        failed = true;
        onError('Запись экрана прервана из-за ошибки');
        stop();
      };
      current.onstop = () => {
        if (current !== recorder) return;
        recorder = undefined;
        video.removeEventListener('ended', stop);
        current.stream.getTracks().forEach((track) => {
          if (track.readyState !== 'ended') track.stop();
        });
        update('idle');
        if (failed && !chunks.length) return;
        try {
          download(chunks, current.mimeType);
        } catch {
          onError('Не удалось сохранить запись экрана');
        }
      };
      current.start(1000);
      recorder = current;
      video.addEventListener('ended', stop);
      update('recording');
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      update('idle');
      if (disposed) return;
      const cancelled =
        error instanceof DOMException &&
        (error.name === 'NotAllowedError' || error.name === 'AbortError');
      onError(
        cancelled
          ? 'Запись отменена или доступ к экрану запрещён'
          : 'Не удалось начать запись экрана',
      );
    }
  }

  return {
    start,
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
