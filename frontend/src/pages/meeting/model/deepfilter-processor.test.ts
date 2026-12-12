import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AudioProcessorOptions } from 'livekit-client';

import { DeepFilterLiveKitProcessor } from './deepfilter-processor';

class FakePort {
  private listeners = new Set<(event: MessageEvent) => void>();
  addEventListener = (_type: string, listener: (event: MessageEvent) => void) => this.listeners.add(listener);
  removeEventListener = (_type: string, listener: (event: MessageEvent) => void) => this.listeners.delete(listener);
  start = vi.fn();
  close = vi.fn();
  postMessage = vi.fn((message: { type: string }) => {
    if (message.type === 'dispose') this.emit('disposed');
  });
  emit(type: string, message = '') {
    for (const listener of this.listeners) listener({ data: { type, message } } as MessageEvent);
  }
}

class FakeAudioContext {
  state = 'running';
  audioWorklet = { addModule: vi.fn(async () => {}) };
  close = vi.fn(async () => {});
  resume = vi.fn(async () => {});
  createMediaStreamSource = vi.fn(() => ({ disconnect: vi.fn(), connect: () => fakeNode }));
  createMediaStreamDestination = vi.fn(() => ({
    disconnect: vi.fn(),
    stream: { getAudioTracks: () => [{ id: 'processed-track', stop: vi.fn() }] },
  }));
  constructor(_options?: AudioContextOptions) {}
}

let fakeNode: FakeAudioWorkletNode;
class FakeAudioWorkletNode extends EventTarget {
  port = new FakePort();
  disconnect = vi.fn();
  connect = vi.fn(() => ({ disconnect: vi.fn() }));
  constructor(_context: AudioContext, _name: string, _options: AudioWorkletNodeOptions) {
    super();
    fakeNode = this;
    if (new.target === FakeAudioWorkletNode) queueMicrotask(() => this.port.emit('ready'));
  }
}

afterEach(() => vi.unstubAllGlobals());

describe('DeepFilterLiveKitProcessor', () => {
  it('waits for the worklet ready handshake before exposing an enabled processor', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('AudioWorkletNode', FakeAudioWorkletNode);
    vi.stubGlobal('MediaStream', class { constructor(_tracks: MediaStreamTrack[]) {} });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
    vi.spyOn(WebAssembly, 'compile').mockResolvedValue({} as WebAssembly.Module);
    const processor = new DeepFilterLiveKitProcessor();
    const emit = vi.fn();

    await processor.init({ track: { id: 'mic' } as MediaStreamTrack, localTrack: { emit } } as unknown as AudioProcessorOptions);

    expect(processor.isEnabled()).toBe(true);
    expect(processor.processedTrack?.id).toBe('processed-track');
    fakeNode.dispatchEvent(new Event('processorerror'));
    expect(processor.isEnabled()).toBe(false);
    expect(emit).toHaveBeenCalled();
    await processor.destroy();
    expect(fakeNode.port.postMessage).toHaveBeenCalledWith({ type: 'dispose' });
  });

  it('rejects initialization when the worklet reports an error', async () => {
    class ErrorNode extends FakeAudioWorkletNode {
      constructor(context: AudioContext, name: string, options: AudioWorkletNodeOptions) {
        super(context, name, options);
        queueMicrotask(() => this.port.emit('error', 'invalid model'));
      }
    }
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('AudioWorkletNode', ErrorNode);
    vi.stubGlobal('MediaStream', class { constructor(_tracks: MediaStreamTrack[]) {} });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
    vi.spyOn(WebAssembly, 'compile').mockResolvedValue({} as WebAssembly.Module);
    const processor = new DeepFilterLiveKitProcessor();

    await expect(processor.init({ track: { id: 'mic' } as MediaStreamTrack } as AudioProcessorOptions))
      .rejects.toThrow('invalid model');
    await processor.destroy();
  });
});
