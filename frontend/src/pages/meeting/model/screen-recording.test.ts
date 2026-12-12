import { afterEach, describe, expect, it, vi } from 'vitest';

import { createScreenRecording } from './screen-recording';

class FakeTrack extends EventTarget {
  readyState = 'live';
  stop = vi.fn(() => {
    this.readyState = 'ended';
  });
}

function setup() {
  vi.useFakeTimers();
  const video = new FakeTrack();
  const audio = new FakeTrack();
  const stream = { getTracks: () => [video, audio], getVideoTracks: () => [video] };
  const getDisplayMedia = vi.fn(async () => stream);
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } });

  let recorder!: FakeRecorder;
  class FakeRecorder {
    static isTypeSupported = vi.fn((type: string) => type === 'video/mp4');
    state = 'inactive';
    mimeType: string;
    ondataavailable!: (event: { data: Blob }) => void;
    onerror!: () => void;
    onstop!: () => void;
    constructor(
      public stream: unknown,
      options: MediaRecorderOptions,
    ) {
      this.mimeType = options.mimeType!;
      recorder = this;
    }
    start() {
      this.state = 'recording';
    }
    stop = vi.fn(() => {
      this.state = 'inactive';
    });
    emit(text: string, type = this.mimeType) {
      this.ondataavailable({ data: new Blob([text], { type }) });
    }
  }
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  const link = { download: '', click: vi.fn(), remove: vi.fn() };
  vi.stubGlobal('document', {
    createElement: () => link,
    body: { append: vi.fn() },
  });
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:test');
  const revokeObjectURL = vi.fn();
  vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

  const state = vi.fn();
  const error = vi.fn();
  const recording = createScreenRecording(state, error);
  return {
    recording,
    state,
    error,
    video,
    audio,
    link,
    getDisplayMedia,
    createObjectURL,
    revokeObjectURL,
    get recorder() {
      return recorder;
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('screen recording', () => {
  it.each(['manual', 'ended', 'unmount'])(
    'finalizes once on %s and includes the final chunk',
    async (trigger) => {
      const f = setup();
      await Promise.all([f.recording.start(), f.recording.start()]);
      expect(f.getDisplayMedia).toHaveBeenCalledExactlyOnceWith({
        video: true,
        audio: true,
      });
      expect(f.state.mock.calls).toEqual([['pending'], ['recording']]);
      expect(f.recorder.mimeType).toBe('video/mp4');
      f.recorder.emit('first');
      if (trigger === 'ended') f.video.dispatchEvent(new Event('ended'));
      if (trigger === 'manual') f.recording.stop();
      f.recording.dispose();
      expect(f.recorder.stop).toHaveBeenCalledTimes(1);
      expect(f.audio.stop).toHaveBeenCalledOnce();
      expect(f.video.stop).toHaveBeenCalledOnce();
      expect(f.link.click).not.toHaveBeenCalled();
      f.recorder.emit('last');
      f.recorder.onstop();
      f.recorder.onstop();
      expect(await f.createObjectURL.mock.calls[0][0].text()).toBe('firstlast');
      expect(f.link.download).toMatch(/^Beamly-\d{4}-\d{2}-\d{2}.*\.mp4$/);
      expect(f.link.click).toHaveBeenCalledOnce();
      expect(f.link.remove).toHaveBeenCalledOnce();
      vi.runAllTimers();
      expect(f.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:test');
      expect(f.error).not.toHaveBeenCalled();
    },
  );

  it('uses the actual chunk type when the browser stops the recorder', async () => {
    const f = setup();
    await f.recording.start();
    f.recorder.emit('video', 'video/webm;codecs=vp8');
    f.recorder.onstop();
    expect(f.link.download).toMatch(/\.webm$/);
    expect(f.audio.stop).toHaveBeenCalledOnce();
    expect(f.video.stop).toHaveBeenCalledOnce();
    expect(f.state).toHaveBeenLastCalledWith('idle');
  });

  it('releases the stream if the user leaves during selection', async () => {
    const f = setup();
    const pending = f.recording.start();
    f.recording.dispose();
    await pending;
    expect(f.recorder).toBeUndefined();
    expect(f.audio.stop).toHaveBeenCalledOnce();
    expect(f.video.stop).toHaveBeenCalledOnce();
    expect(f.state).toHaveBeenCalledTimes(1);
  });

  it('handles cancellation and lets the user retry', async () => {
    const f = setup();
    f.getDisplayMedia.mockRejectedValueOnce(new DOMException('', 'NotAllowedError'));
    await f.recording.start();
    expect(f.error).toHaveBeenCalledWith(expect.stringContaining('отменена'));
    expect(f.state).toHaveBeenLastCalledWith('idle');
    await f.recording.start();
    expect(f.state).toHaveBeenLastCalledWith('recording');
  });

  it('reports unsupported recording before requesting capture', async () => {
    const f = setup();
    vi.stubGlobal('MediaRecorder', undefined);
    await f.recording.start();
    expect(f.error).toHaveBeenCalledWith(expect.stringContaining('не поддерживает'));
    expect(f.getDisplayMedia).not.toHaveBeenCalled();
  });

  it('releases tracks on startup failure', async () => {
    const f = setup();
    vi.spyOn(MediaRecorder.prototype, 'start').mockImplementation(() => {
      throw new Error();
    });
    await f.recording.start();
    expect(f.error).toHaveBeenCalledOnce();
    expect(f.audio.stop).toHaveBeenCalledOnce();
    expect(f.video.stop).toHaveBeenCalledOnce();
    expect(f.state).toHaveBeenLastCalledWith('idle');
  });

  it('reports a recording error without downloading an empty file', async () => {
    const f = setup();
    await f.recording.start();
    f.recorder.onerror();
    f.recorder.emit('');
    f.recorder.onstop();
    expect(f.error).toHaveBeenCalledOnce();
    expect(f.createObjectURL).not.toHaveBeenCalled();
    expect(f.state).toHaveBeenLastCalledWith('idle');
  });

  it('cleans up the link and URL even if the download fails', async () => {
    const f = setup();
    f.link.click.mockImplementation(() => {
      throw new Error();
    });
    await f.recording.start();
    f.recording.stop();
    f.recorder.emit('video');
    f.recorder.onstop();
    expect(f.error).toHaveBeenCalledOnce();
    expect(f.link.remove).toHaveBeenCalledOnce();
    vi.runAllTimers();
    expect(f.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:test');
  });
});
