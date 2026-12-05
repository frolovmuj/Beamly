import type { AudioProcessorOptions, LocalAudioTrack, TrackProcessor } from 'livekit-client';
import { Track, TrackEvent } from 'livekit-client';

import wasmUrl from '@lofcz/deepfilternet-web/df_bg.wasm?url';
import workletUrl from './deepfilter-worklet.js?url';

const READY_TIMEOUT_MS = 10_000;
const ATTENUATION_LIMIT_DB = 80;

export class DeepFilterLiveKitProcessor
  implements TrackProcessor<Track.Kind.Audio, AudioProcessorOptions>
{
  readonly name = 'deepfilternet-web';
  processedTrack?: MediaStreamTrack;
  private context?: AudioContext;
  private source?: MediaStreamAudioSourceNode;
  private destination?: MediaStreamAudioDestinationNode;
  private node?: AudioWorkletNode;
  private enabled = false;
  private ready = false;
  private localTrack?: LocalAudioTrack;
  private processorErrorHandler?: () => void;

  static isSupported(): boolean {
    return typeof AudioContext !== 'undefined' && typeof WebAssembly !== 'undefined';
  }

  async init(opts: AudioProcessorOptions): Promise<void> {
    await this.attach(opts.track, opts.localTrack as LocalAudioTrack | undefined);
  }

  async restart(opts: AudioProcessorOptions): Promise<void> {
    await this.attach(opts.track, opts.localTrack as LocalAudioTrack | undefined);
  }

  async setEnabled(enabled: boolean): Promise<boolean> {
    if (!this.node || !this.ready) return false;
    this.enabled = enabled;
    this.node.port.postMessage({ type: 'setEnabled', value: enabled });
    return this.isEnabled();
  }

  isEnabled(): boolean {
    return this.ready && this.enabled;
  }

  async destroy(): Promise<void> {
    const node = this.node;
    const processedTrack = this.processedTrack;
    if (node) {
      await new Promise<void>((resolve) => {
        let timer: ReturnType<typeof setTimeout>;
        const onDisposed = (event: MessageEvent) => {
          if (event.data?.type === 'disposed') {
            clearTimeout(timer);
            node.port.removeEventListener('message', onDisposed);
            resolve();
          }
        };
        timer = setTimeout(() => {
          node.port.removeEventListener('message', onDisposed);
          resolve();
        }, 1000);
        node.port.addEventListener('message', onDisposed);
        node.port.postMessage({ type: 'dispose' });
      });
      if (this.processorErrorHandler) {
        node.removeEventListener('processorerror', this.processorErrorHandler);
        this.processorErrorHandler = undefined;
      }
      node.disconnect();
      node.port.close();
    }
    this.source?.disconnect();
    this.destination?.disconnect();
    await this.context?.close().catch(() => undefined);
    this.node = undefined;
    this.source = undefined;
    this.destination = undefined;
    this.context = undefined;
    this.processedTrack = undefined;
    processedTrack?.stop();
    this.localTrack = undefined;
    this.ready = false;
    this.enabled = false;
  }

  private async attach(track: MediaStreamTrack, localTrack?: LocalAudioTrack): Promise<void> {
    await this.destroy();
    this.localTrack = localTrack;
    const context = new AudioContext({ sampleRate: 48_000 });
    this.context = context;
    await context.audioWorklet.addModule(workletUrl);
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error(`DeepFilter WASM request failed: ${response.status}`);
    const wasmModule = await WebAssembly.compile(await response.arrayBuffer());
    const node = new AudioWorkletNode(context, 'deepfilternet-processor', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      processorOptions: { wasmModule, attenuationLimit: ATTENUATION_LIMIT_DB },
    });
    this.node = node;
    this.processorErrorHandler = () => {
      const wasReady = this.ready;
      this.ready = false;
      this.enabled = false;
      if (wasReady) this.localTrack?.emit(TrackEvent.TrackProcessorUpdate, this);
    };
    node.addEventListener('processorerror', this.processorErrorHandler);
    await new Promise<void>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout>;
      const onMessage = (event: MessageEvent) => {
        if (event.data?.type === 'ready') {
          clearTimeout(timer);
          node.port.removeEventListener('message', onMessage);
          resolve();
        } else if (event.data?.type === 'error') {
          clearTimeout(timer);
          node.port.removeEventListener('message', onMessage);
          reject(new Error(event.data.message || 'DeepFilter initialization failed'));
        }
      };
      const onStartupError = () => {
        clearTimeout(timer);
        node.port.removeEventListener('message', onMessage);
        reject(new Error('DeepFilter worklet failed during initialization'));
      };
      timer = setTimeout(() => {
        node.port.removeEventListener('message', onMessage);
        node.removeEventListener('processorerror', onStartupError);
        reject(new Error('DeepFilter initialization timed out'));
      }, READY_TIMEOUT_MS);
      node.port.addEventListener('message', onMessage);
      node.addEventListener('processorerror', onStartupError, { once: true });
      node.port.start();
    });
    const source = context.createMediaStreamSource(new MediaStream([track]));
    const destination = context.createMediaStreamDestination();
    source.connect(node).connect(destination);
    this.source = source;
    this.destination = destination;
    this.processedTrack = destination.stream.getAudioTracks()[0];
    this.ready = true;
    this.enabled = true;
    if (context.state !== 'running') await context.resume();
  }
}
