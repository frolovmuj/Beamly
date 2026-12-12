import { type LocalAudioTrack, TrackEvent } from 'livekit-client';
import { describe, expect, it, vi } from 'vitest';

import {
  type KrispModule,
  type NoiseSuppressionSnapshot,
  createNoiseSuppressionController,
} from './noise-suppression-controller';

const ENABLE_ERROR = 'Не удалось включить подавление голосов. Попробуйте ещё раз.';
const DISABLE_ERROR = 'Не удалось выключить подавление голосов. Попробуйте ещё раз.';
const UNSUPPORTED_ERROR = 'В этом браузере функция недоступна';

type Deferred<T> = {
  promise: Promise<T>;
  resolve(value: T | PromiseLike<T>): void;
  reject(reason?: unknown): void;
};

const deferred = <T>(): Deferred<T> => {
  let resolve!: Deferred<T>['resolve'];
  let reject!: Deferred<T>['reject'];
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
};

class FakeProcessor {
  readonly name = 'livekit-noise-filter';
  readonly options: { useBVC?: boolean };
  processedTrack = undefined;
  enabled = false;
  destroyed = false;

  constructor(options: { useBVC?: boolean } = {}) {
    this.options = options;
  }

  init = vi.fn(async (): Promise<void> => {});
  restart = vi.fn(async (): Promise<void> => {});
  onPublish = vi.fn(async (): Promise<void> => {});

  destroy = vi.fn(async (): Promise<void> => {
    this.destroyed = true;
  });

  setEnabled = vi.fn(async (enabled: boolean): Promise<boolean | undefined> => {
    this.enabled = enabled;
    return true;
  });

  isEnabled = (): boolean => this.enabled;
}

type FakeHandler = (...args: unknown[]) => void;

class FakeTrack {
  processor: FakeProcessor | undefined;
  enhancedNoiseCancellation = false;
  isMuted = false;

  stop = vi.fn();
  mute = vi.fn(async () => this);
  unmute = vi.fn(async () => this);

  setProcessorImpl: ((processor: FakeProcessor) => Promise<void>) | undefined;
  stopProcessorImpl: (() => Promise<void>) | undefined;

  private readonly listeners = new Map<string, Set<FakeHandler>>();

  setProcessor = vi.fn(async (processor: FakeProcessor): Promise<void> => {
    if (this.setProcessorImpl) {
      await this.setProcessorImpl(processor);
    } else {
      this.processor = processor;
    }
    this.emit(TrackEvent.TrackProcessorUpdate, this.processor);
  });

  stopProcessor = vi.fn(async (): Promise<void> => {
    if (this.stopProcessorImpl) {
      await this.stopProcessorImpl();
    } else {
      const current = this.processor;
      this.processor = undefined;
      await current?.destroy();
    }
    this.emit(TrackEvent.TrackProcessorUpdate, this.processor);
  });

  getProcessor = (): FakeProcessor | undefined => this.processor;

  on = (event: string, handler: FakeHandler): this => {
    const handlers = this.listeners.get(event) ?? new Set<FakeHandler>();
    handlers.add(handler);
    this.listeners.set(event, handlers);
    return this;
  };

  off = (event: string, handler: FakeHandler): this => {
    this.listeners.get(event)?.delete(handler);
    return this;
  };

  emit(event: string, ...args: unknown[]): void {
    for (const handler of [...(this.listeners.get(event) ?? [])]) {
      handler(...args);
    }
  }

  listenerCount(): number {
    let count = 0;
    for (const handlers of this.listeners.values()) count += handlers.size;
    return count;
  }
}

const asTrack = (track: FakeTrack): LocalAudioTrack =>
  track as unknown as LocalAudioTrack;

type ModuleOptions = {
  supported?: boolean;
  factoryFailures?: number;
  configure?: (processor: FakeProcessor, index: number) => void;
};

const createKrispModule = (options: ModuleOptions = {}) => {
  const processors: FakeProcessor[] = [];
  let factoryCalls = 0;

  const factory = vi.fn((factoryOptions?: { useBVC?: boolean }) => {
    if (factoryCalls < (options.factoryFailures ?? 0)) {
      factoryCalls += 1;
      throw new Error('factory failed');
    }
    factoryCalls += 1;

    const processor = new FakeProcessor(factoryOptions);
    options.configure?.(processor, processors.length);
    processors.push(processor);
    return processor;
  });

  const isKrispNoiseFilterSupported = vi.fn(
    (): boolean => options.supported ?? true,
  );

  const module = {
    KrispNoiseFilter: factory,
    isKrispNoiseFilterSupported,
  } as unknown as KrispModule;

  return { module, factory, isKrispNoiseFilterSupported, processors };
};

const settle = async (): Promise<void> => {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
};

const waitFor = async (predicate: () => boolean): Promise<void> => {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (predicate()) return;
    await settle();
  }

  throw new Error('Timed out waiting for condition');
};

const loadModule = (module: KrispModule) =>
  vi.fn(async (): Promise<KrispModule> => module);

describe('createNoiseSuppressionController', () => {
  it('starts off without loading Krisp', () => {
    const loader = vi.fn<() => Promise<KrispModule>>();
    const controller = createNoiseSuppressionController(loader);
    const track = new FakeTrack();

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'off',
      error: null,
    });
    expect(loader).not.toHaveBeenCalled();

    controller.setMicrophone(asTrack(track), true);
    expect(loader).not.toHaveBeenCalled();
    expect(track.setProcessor).not.toHaveBeenCalled();
  });

  it('switches providers only after the current processor has stopped', async () => {
    const krisp = createKrispModule();
    const deepfilter = createKrispModule();
    const controller = createNoiseSuppressionController(
      loadModule(krisp.module),
      loadModule(deepfilter.module),
    );
    const track = new FakeTrack();
    controller.setMicrophone(asTrack(track), true);

    await controller.setEnabled(true, 'krisp');
    const first = krisp.processors[0];
    expect(track.getProcessor()).toBe(first);

    await controller.setEnabled(true, 'deepfilter');

    expect(first.destroyed).toBe(true);
    expect(track.getProcessor()).toBe(deepfilter.processors[0]);
    expect(controller.getSnapshot().provider).toBe('deepfilter');
    track.emit(TrackEvent.AudioTrackFeatureUpdate, asTrack(track));
    await settle();
    expect(controller.getSnapshot().status).toBe('on');

    await controller.setEnabled(true, 'krisp');
    expect(deepfilter.processors[0].destroyed).toBe(true);
    expect(track.getProcessor()).toBe(krisp.processors[1]);
    expect(controller.getSnapshot().provider).toBe('krisp');
    await controller.dispose();
  });

  it('keeps a selected provider waiting while muted without loading it', async () => {
    const krisp = createKrispModule();
    const deepfilter = createKrispModule();
    const krispLoader = loadModule(krisp.module);
    const deepFilterLoader = loadModule(deepfilter.module);
    const controller = createNoiseSuppressionController(krispLoader, deepFilterLoader);
    const track = new FakeTrack();
    controller.setMicrophone(asTrack(track), false);

    await controller.setEnabled(true, 'deepfilter');

    expect(controller.getSnapshot()).toEqual({
      provider: 'deepfilter', requested: true, status: 'waiting', error: null,
    });
    expect(krispLoader).not.toHaveBeenCalled();
    expect(deepFilterLoader).not.toHaveBeenCalled();
    controller.setMicrophone(asTrack(track), true);
    await waitFor(() => controller.getSnapshot().status === 'on');
    expect(deepFilterLoader).toHaveBeenCalledTimes(1);
    await controller.dispose();
  });

  it('keeps the active provider checked and aborts a switch when cleanup fails', async () => {
    const krisp = createKrispModule();
    const deepfilter = createKrispModule();
    const controller = createNoiseSuppressionController(
      loadModule(krisp.module),
      loadModule(deepfilter.module),
    );
    const track = new FakeTrack();
    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true, 'krisp');
    track.stopProcessorImpl = vi.fn(async () => { throw new Error('stop failed'); });

    await controller.setEnabled(true, 'deepfilter');

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'error',
      error: DISABLE_ERROR,
    });
    expect(deepfilter.factory).not.toHaveBeenCalled();
    expect(track.getProcessor()).toBe(krisp.processors[0]);
    await controller.dispose();
  });

  it('does not activate a new provider after interrupted cleanup of the old one', async () => {
    const cleanup = deferred<void>();
    const krisp = createKrispModule();
    const deepfilter = createKrispModule();
    const controller = createNoiseSuppressionController(
      loadModule(krisp.module),
      loadModule(deepfilter.module),
    );
    const track = new FakeTrack();
    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true, 'krisp');
    track.stopProcessorImpl = vi.fn(async () => cleanup.promise);

    const switching = controller.setEnabled(true, 'deepfilter');
    await waitFor(() => track.stopProcessor.mock.calls.length === 1);
    controller.setMicrophone(asTrack(track), false);
    cleanup.reject(new Error('cleanup failed'));
    await switching;
    controller.setMicrophone(asTrack(track), true);

    await waitFor(() => controller.getSnapshot().status === 'error');
    expect(controller.getSnapshot().provider).toBe('krisp');
    expect(track.getProcessor()).toBe(krisp.processors[0]);
    expect(deepfilter.factory).not.toHaveBeenCalled();
    await controller.dispose();
  });

  it('does not attach a provider whose pending load became stale', async () => {
    const loading = deferred<KrispModule>();
    const deepFilterLoader = vi.fn(() => loading.promise);
    const deepfilter = createKrispModule();
    const controller = createNoiseSuppressionController(
      vi.fn(async () => { throw new Error('unexpected Krisp load'); }),
      deepFilterLoader,
    );
    const track = new FakeTrack();
    controller.setMicrophone(asTrack(track), true);
    const enabling = controller.setEnabled(true, 'deepfilter');
    await waitFor(() => deepFilterLoader.mock.calls.length === 1);
    await controller.setEnabled(false, 'deepfilter');
    loading.resolve(deepfilter.module);
    await enabling;

    expect(controller.getSnapshot()).toEqual({
      provider: 'deepfilter',
      requested: false,
      status: 'off',
      error: null,
    });
    expect(deepfilter.factory).not.toHaveBeenCalled();
    expect(track.getProcessor()).toBeUndefined();
    await controller.dispose();
  });

  it('keeps DeepFilterNet unsupported separate from Krisp support', async () => {
    const krisp = createKrispModule();
    const deepfilter = createKrispModule({ supported: false });
    const controller = createNoiseSuppressionController(
      loadModule(krisp.module),
      loadModule(deepfilter.module),
    );
    const track = new FakeTrack();
    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true, 'deepfilter');
    expect(controller.getSnapshot().status).toBe('unsupported');
    await controller.setEnabled(true, 'krisp');
    await waitFor(() => controller.getSnapshot().status === 'on');
    expect(controller.getSnapshot().provider).toBe('krisp');
    expect(track.getProcessor()).toBe(krisp.processors[0]);
    await controller.dispose();
  });

  it('detaches DeepFilterNet after a runtime processor failure', async () => {
    const deepfilter = createKrispModule();
    const controller = createNoiseSuppressionController(
      vi.fn<() => Promise<KrispModule>>(),
      loadModule(deepfilter.module),
    );
    const track = new FakeTrack();
    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true, 'deepfilter');
    const processor = deepfilter.processors[0];
    processor.enabled = false;
    processor.setEnabled.mockResolvedValueOnce(false);

    track.emit(TrackEvent.TrackProcessorUpdate, processor);

    await waitFor(() => controller.getSnapshot().status === 'error');
    expect(controller.getSnapshot().requested).toBe(false);
    expect(track.getProcessor()).toBeUndefined();
    await controller.dispose();
  });

  it('detaches DeepFilterNet after a runtime processor failure', async () => {
    const deepfilter = createKrispModule();
    const controller = createNoiseSuppressionController(
      vi.fn<() => Promise<KrispModule>>(),
      loadModule(deepfilter.module),
    );
    const track = new FakeTrack();
    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true, 'deepfilter');
    const processor = deepfilter.processors[0];
    processor.enabled = false;
    processor.setEnabled.mockResolvedValueOnce(false);

    track.emit(TrackEvent.TrackProcessorUpdate, processor);

    await waitFor(() => controller.getSnapshot().status === 'error');
    expect(controller.getSnapshot().requested).toBe(false);
    expect(track.getProcessor()).toBeUndefined();
    await controller.dispose();
  });

  it('waits without capturing audio', async () => {
    const loader = vi.fn<() => Promise<KrispModule>>();
    const controller = createNoiseSuppressionController(loader);

    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'waiting',
      error: null,
    });
    expect(loader).not.toHaveBeenCalled();
    await controller.dispose();
  });

  it('waits while the microphone is disabled, then activates on unmute', async () => {
    const krisp = createKrispModule();
    const loader = loadModule(krisp.module);
    const controller = createNoiseSuppressionController(loader);
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), false);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'waiting',
      error: null,
    });
    expect(loader).not.toHaveBeenCalled();
    expect(track.setProcessor).not.toHaveBeenCalled();

    controller.setMicrophone(asTrack(track), true);
    await waitFor(() => controller.getSnapshot().status === 'on');

    expect(loader).toHaveBeenCalledTimes(1);
    expect(track.setProcessor).toHaveBeenCalledTimes(1);
    expect(track.mute).not.toHaveBeenCalled();
    expect(track.unmute).not.toHaveBeenCalled();
    await controller.dispose();
  });

  it('instantiates Krisp with BVC and attaches before activating', async () => {
    const activation = deferred<boolean | undefined>();
    const krisp = createKrispModule({
      configure: (processor) => {
        processor.setEnabled.mockReturnValueOnce(activation.promise);
      },
    });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    const enabling = controller.setEnabled(true);

    expect(controller.getSnapshot().status).toBe('loading');

    await waitFor(
      () =>
        krisp.processors.length === 1 &&
        track.setProcessor.mock.calls.length === 1 &&
        krisp.processors[0].setEnabled.mock.calls.length === 1,
    );

    const processor = krisp.processors[0];
    expect(krisp.factory).toHaveBeenCalledWith({ useBVC: true });
    expect(track.setProcessor.mock.invocationCallOrder[0]).toBeLessThan(
      processor.setEnabled.mock.invocationCallOrder[0],
    );
    expect(controller.getSnapshot().status).toBe('loading');

    activation.resolve(true);
    await enabling;

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'on',
      error: null,
    });
    await controller.dispose();
  });

  it('does not confirm activation after the SDK detaches the current processor', async () => {
    const activation = deferred<boolean | undefined>();
    const krisp = createKrispModule({
      configure: (processor) => {
        processor.setEnabled.mockReturnValueOnce(activation.promise);
      },
    });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();
    const snapshots: NoiseSuppressionSnapshot[] = [];
    controller.subscribe(() => snapshots.push(controller.getSnapshot()));

    controller.setMicrophone(asTrack(track), true);
    const enabling = controller.setEnabled(true);
    await waitFor(() => krisp.processors[0]?.setEnabled.mock.calls.length === 1);

    track.processor = undefined;
    activation.resolve(true);
    await enabling;
    expect(controller.getSnapshot().status).not.toBe('on');

    track.emit(TrackEvent.TrackProcessorUpdate, undefined);
    await waitFor(() => krisp.processors.length === 2);
    await waitFor(() => controller.getSnapshot().status === 'on');

    expect(snapshots[0]?.status).toBe('loading');
    expect(track.getProcessor()).toBe(krisp.processors[1]);
    await controller.dispose();
  });

  it('reports unsupported browsers without constructing a processor', async () => {
    const krisp = createKrispModule({ supported: false });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'unsupported',
      error: UNSUPPORTED_ERROR,
    });
    expect(krisp.factory).not.toHaveBeenCalled();
    expect(track.setProcessor).not.toHaveBeenCalled();
    await controller.dispose();
  });

  it('treats a false activation result as an error', async () => {
    const krisp = createKrispModule({
      configure: (processor) => {
        processor.setEnabled.mockResolvedValueOnce(false);
      },
    });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(track.stopProcessor).toHaveBeenCalledTimes(1);
    expect(track.getProcessor()).toBeUndefined();
    expect(krisp.processors[0].destroyed).toBe(true);
    await controller.dispose();
  });

  it('treats undefined with an inactive processor as an error', async () => {
    const krisp = createKrispModule({
      configure: (processor) => {
        processor.setEnabled.mockResolvedValueOnce(undefined);
      },
    });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(track.stopProcessor).toHaveBeenCalledTimes(1);
    await controller.dispose();
  });

  it('accepts undefined when the processor reports active', async () => {
    const krisp = createKrispModule({
      configure: (processor) => {
        processor.setEnabled.mockImplementationOnce(async () => {
          processor.enabled = true;
          return undefined;
        });
      },
    });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'on',
      error: null,
    });
    await controller.dispose();
  });

  it('accepts undefined when the track reports enhanced noise cancellation', async () => {
    const track = new FakeTrack();
    const krisp = createKrispModule({
      configure: (processor) => {
        track.enhancedNoiseCancellation = true;
        processor.setEnabled.mockResolvedValueOnce(undefined);
      },
    });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'on',
      error: null,
    });
    await controller.dispose();
  });

  it('recovers from a support check failure', async () => {
    const krisp = createKrispModule();
    krisp.isKrispNoiseFilterSupported.mockImplementationOnce(() => {
      throw new Error('support check failed');
    });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(krisp.factory).not.toHaveBeenCalled();

    await controller.setEnabled(true);

    expect(controller.getSnapshot().status).toBe('on');
    expect(krisp.factory).toHaveBeenCalledTimes(1);
    await controller.dispose();
  });

  it('recovers from an import failure', async () => {
    const krisp = createKrispModule();
    const loader = vi
      .fn<() => Promise<KrispModule>>()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(krisp.module);
    const controller = createNoiseSuppressionController(loader);
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(track.setProcessor).not.toHaveBeenCalled();
    expect(track.mute).not.toHaveBeenCalled();
    expect(track.unmute).not.toHaveBeenCalled();

    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'on',
      error: null,
    });
    expect(loader).toHaveBeenCalledTimes(2);
    expect(track.setProcessor).toHaveBeenCalledTimes(1);
    await controller.dispose();
  });

  it('recovers from an initialization failure', async () => {
    const krisp = createKrispModule({ factoryFailures: 1 });
    const loader = loadModule(krisp.module);
    const controller = createNoiseSuppressionController(loader);
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(track.setProcessor).not.toHaveBeenCalled();

    await controller.setEnabled(true);

    expect(controller.getSnapshot().status).toBe('on');
    expect(krisp.factory).toHaveBeenCalledTimes(2);
    await controller.dispose();
  });

  it('destroys an unattached processor after an attachment failure and retries', async () => {
    const krisp = createKrispModule();
    const loader = loadModule(krisp.module);
    const controller = createNoiseSuppressionController(loader);
    const track = new FakeTrack();
    let failAttachment = true;

    track.setProcessorImpl = async (processor) => {
      if (failAttachment) {
        failAttachment = false;
        throw new Error('attachment failed');
      }
      track.processor = processor;
    };

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(krisp.processors[0].destroyed).toBe(true);
    expect(track.stopProcessor).not.toHaveBeenCalled();
    expect(track.getProcessor()).toBeUndefined();

    await controller.setEnabled(true);

    expect(controller.getSnapshot().status).toBe('on');
    expect(track.setProcessor).toHaveBeenCalledTimes(2);
    expect(track.getProcessor()).toBe(krisp.processors[1]);
    await controller.dispose();
  });

  it('stops an attached processor when attachment fails after storing it', async () => {
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    track.setProcessorImpl = async (processor) => {
      track.processor = processor;
      throw new Error('replace track failed');
    };

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot().status).toBe('error');
    expect(track.stopProcessor).toHaveBeenCalledTimes(1);
    expect(track.getProcessor()).toBeUndefined();
    expect(krisp.processors[0].destroyed).toBe(true);
    await controller.dispose();
  });

  it('retains ownership when partial attachment cleanup fails so off can retry', async () => {
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();
    let cleanupAttempts = 0;
    track.setProcessorImpl = async (processor) => {
      track.processor = processor;
      throw new Error('partial attachment failure');
    };
    track.stopProcessorImpl = async () => {
      cleanupAttempts += 1;
      if (cleanupAttempts < 3) throw new Error('cleanup failed');
      const current = track.processor;
      track.processor = undefined;
      await current?.destroy();
    };

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(track.getProcessor()).toBe(krisp.processors[0]);

    await controller.setEnabled(false);

    expect(controller.getSnapshot().status).toBe('off');
    expect(track.getProcessor()).toBeUndefined();
    expect(krisp.processors[0].destroyed).toBe(true);
    await controller.dispose();
  });

  it('recovers from an activation failure without ever reporting on', async () => {
    const krisp = createKrispModule({
      configure: (processor, index) => {
        if (index === 0) {
          processor.setEnabled.mockRejectedValueOnce(new Error('activation'));
        }
      },
    });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();
    const statuses: string[] = [];

    controller.subscribe(() => {
      statuses.push(controller.getSnapshot().status);
    });

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(statuses).not.toContain('on');
    expect(track.stopProcessor).toHaveBeenCalledTimes(1);
    expect(track.getProcessor()).toBeUndefined();

    await controller.setEnabled(true);

    expect(controller.getSnapshot().status).toBe('on');
    expect(krisp.processors).toHaveLength(2);
    await controller.dispose();
  });

  it('keeps an active processor checked when failed-enable cleanup cannot stop it', async () => {
    const krisp = createKrispModule({
      configure: (processor) => {
        processor.setEnabled.mockImplementationOnce(async () => {
          processor.enabled = true;
          throw new Error('activation confirmation failed');
        });
      },
    });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();
    let failCleanup = true;
    track.stopProcessorImpl = async () => {
      if (failCleanup) throw new Error('cleanup failed');
      const current = track.processor;
      track.processor = undefined;
      await current?.destroy();
    };

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'error',
      error: DISABLE_ERROR,
    });
    expect(track.getProcessor()).toBe(krisp.processors[0]);

    failCleanup = false;
    await controller.setEnabled(false);

    expect(controller.getSnapshot().status).toBe('off');
    expect(track.getProcessor()).toBeUndefined();
    await controller.dispose();
  });

  it('does not let stale activation cleanup overwrite a newer enable request', async () => {
    const cleanup = deferred<void>();
    const krisp = createKrispModule({
      configure: (processor, index) => {
        if (index === 0) {
          processor.setEnabled.mockResolvedValueOnce(false);
        }
      },
    });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();
    const snapshots: NoiseSuppressionSnapshot[] = [];
    controller.subscribe(() => snapshots.push(controller.getSnapshot()));
    track.stopProcessorImpl = async () => {
      await cleanup.promise;
      const current = track.processor;
      track.processor = undefined;
      await current?.destroy();
    };

    controller.setMicrophone(asTrack(track), true);
    const firstEnable = controller.setEnabled(true);
    await waitFor(() => track.stopProcessor.mock.calls.length === 1);

    const snapshotCountBeforeRetry = snapshots.length;
    const secondEnable = controller.setEnabled(true);
    cleanup.resolve();
    await Promise.all([firstEnable, secondEnable]);
    await waitFor(() => controller.getSnapshot().status === 'on');

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'on',
      error: null,
    });
    expect(snapshots.slice(snapshotCountBeforeRetry)).not.toContainEqual({
      provider: 'krisp',
      requested: false,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(snapshots.slice(snapshotCountBeforeRetry)).not.toContainEqual({
      provider: 'krisp',
      requested: true,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(krisp.processors).toHaveLength(2);
    await controller.dispose();
  });

  it('does not dispose or replace a foreign processor', async () => {
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();
    const foreign = new FakeProcessor();

    track.processor = foreign;

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot()).toMatchObject({
      provider: 'krisp',
      requested: false,
      status: 'error',
    });
    expect(foreign.destroy).not.toHaveBeenCalled();
    expect(track.stopProcessor).not.toHaveBeenCalled();
    expect(track.getProcessor()).toBe(foreign);
    expect(krisp.processors[0].destroyed).toBe(true);
    await controller.dispose();
  });

  it('keeps intent while muted and rechecks the same processor on unmute', async () => {
    const krisp = createKrispModule();
    const loader = loadModule(krisp.module);
    const controller = createNoiseSuppressionController(loader);
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);

    expect(controller.getSnapshot().status).toBe('on');
    expect(track.setProcessor).toHaveBeenCalledTimes(1);

    controller.setMicrophone(asTrack(track), false);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'waiting',
      error: null,
    });
    expect(track.stopProcessor).not.toHaveBeenCalled();

    krisp.processors[0].enabled = false;
    controller.setMicrophone(asTrack(track), true);
    await waitFor(() => controller.getSnapshot().status === 'on');

    expect(track.setProcessor).toHaveBeenCalledTimes(1);
    expect(krisp.processors[0].setEnabled).toHaveBeenCalledTimes(2);
    expect(track.mute).not.toHaveBeenCalled();
    expect(track.unmute).not.toHaveBeenCalled();
    await controller.dispose();
  });

  it('rechecks the same processor after a same-track restart', async () => {
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);
    await settle();

    const processor = krisp.processors[0];
    processor.enabled = false;
    track.enhancedNoiseCancellation = false;
    track.emit(TrackEvent.Restarted, asTrack(track));

    await waitFor(() => controller.getSnapshot().status === 'on');

    expect(track.setProcessor).toHaveBeenCalledTimes(1);
    expect(processor.setEnabled).toHaveBeenCalledTimes(2);
    expect(track.getProcessor()).toBe(processor);
    await controller.dispose();
  });

  it('replaces a processor destroyed by the SDK', async () => {
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);
    await settle();

    const first = krisp.processors[0];
    track.processor = undefined;
    first.destroyed = true;
    track.emit(TrackEvent.TrackProcessorUpdate, undefined);

    await waitFor(
      () =>
        track.setProcessor.mock.calls.length === 2 &&
        controller.getSnapshot().status === 'on',
    );
    await settle();

    const second = krisp.processors[1];
    expect(second).not.toBe(first);
    expect(track.getProcessor()).toBe(second);
    expect(first.destroy).not.toHaveBeenCalled();
    expect(krisp.factory).toHaveBeenCalledTimes(2);
    await controller.dispose();
  });

  it('keeps processor ownership across Ended and same-track restart', async () => {
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);
    await settle();

    const processor = krisp.processors[0];
    track.emit(TrackEvent.Ended, asTrack(track));
    await settle();
    expect(track.listenerCount()).toBe(4);

    track.emit(TrackEvent.Restarted, asTrack(track));
    await waitFor(() => controller.getSnapshot().status === 'on');

    await controller.setEnabled(false);

    expect(track.getProcessor()).toBeUndefined();
    expect(track.stopProcessor).toHaveBeenCalledTimes(1);
    expect(processor.destroyed).toBe(true);
    await controller.dispose();
  });

  it('follows only the newest track and ignores stale deferred results', async () => {
    const activationB = deferred<boolean | undefined>();
    const activationC = deferred<boolean | undefined>();
    const krisp = createKrispModule({
      configure: (processor, index) => {
        if (index === 1) {
          processor.setEnabled.mockReturnValueOnce(activationB.promise);
        }
        if (index === 2) {
          processor.setEnabled.mockReturnValueOnce(activationC.promise);
        }
      },
    });
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const trackA = new FakeTrack();
    const trackB = new FakeTrack();
    const trackC = new FakeTrack();

    controller.setMicrophone(asTrack(trackA), true);
    await controller.setEnabled(true);
    await settle();
    expect(controller.getSnapshot().status).toBe('on');

    controller.setMicrophone(asTrack(trackB), true);
    await waitFor(
      () =>
        krisp.processors[1] !== undefined &&
        krisp.processors[1].setEnabled.mock.calls.length === 1,
    );

    controller.setMicrophone(asTrack(trackC), true);
    expect(controller.getSnapshot().status).toBe('loading');

    activationB.resolve(true);
    await waitFor(
      () =>
        krisp.processors[2] !== undefined &&
        krisp.processors[2].setEnabled.mock.calls.length === 1,
    );

    expect(controller.getSnapshot().status).toBe('loading');
    expect(trackA.getProcessor()).toBeUndefined();
    expect(trackB.getProcessor()).toBeUndefined();
    expect(trackC.getProcessor()).toBe(krisp.processors[2]);

    trackA.enhancedNoiseCancellation = false;
    trackA.emit(TrackEvent.AudioTrackFeatureUpdate, asTrack(trackA), 0, false);
    trackA.emit(TrackEvent.Restarted, asTrack(trackA));
    await settle();
    expect(controller.getSnapshot().status).toBe('loading');

    activationC.resolve(true);
    await waitFor(() => controller.getSnapshot().status === 'on');
    await settle();

    expect(trackA.listenerCount()).toBe(0);
    expect(trackB.listenerCount()).toBe(0);
    expect(trackC.listenerCount()).toBe(4);
    expect(trackC.getProcessor()).toBe(krisp.processors[2]);
    expect(controller.getSnapshot().error).toBeNull();
    await controller.dispose();
  });

  it('disables only the owned processor without touching microphone state', async () => {
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);
    await settle();

    await controller.setEnabled(false);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'off',
      error: null,
    });
    expect(track.stopProcessor).toHaveBeenCalledTimes(1);
    expect(track.getProcessor()).toBeUndefined();
    expect(krisp.processors[0].destroyed).toBe(true);
    expect(track.stop).not.toHaveBeenCalled();
    expect(track.mute).not.toHaveBeenCalled();
    expect(track.unmute).not.toHaveBeenCalled();
    await controller.dispose();
  });

  it('keeps the disable error and allows retrying cleanup', async () => {
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);
    await settle();

    const processor = krisp.processors[0];
    track.stopProcessorImpl = async () => {
      throw new Error('cannot stop');
    };

    await controller.setEnabled(false);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'error',
      error: DISABLE_ERROR,
    });
    expect(track.getProcessor()).toBe(processor);

    track.stopProcessorImpl = undefined;
    await controller.setEnabled(false);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'off',
      error: null,
    });
    expect(track.stopProcessor).toHaveBeenCalledTimes(2);
    expect(track.getProcessor()).toBeUndefined();
    expect(track.mute).not.toHaveBeenCalled();
    expect(track.unmute).not.toHaveBeenCalled();
    await controller.dispose();
  });

  it('reports an asynchronous SDK disable for the current track', async () => {
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);
    await settle();

    const processor = krisp.processors[0];
    processor.enabled = false;
    track.enhancedNoiseCancellation = false;
    track.emit(TrackEvent.AudioTrackFeatureUpdate, asTrack(track), 0, false);

    await waitFor(() => controller.getSnapshot().status === 'error');

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(track.stopProcessor).toHaveBeenCalledTimes(1);
    expect(track.getProcessor()).toBeUndefined();
    await controller.dispose();
  });

  it('does not let stale SDK-disable cleanup overwrite a newer enable request', async () => {
    const cleanup = deferred<void>();
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();
    const snapshots: NoiseSuppressionSnapshot[] = [];
    controller.subscribe(() => snapshots.push(controller.getSnapshot()));

    controller.setMicrophone(asTrack(track), true);
    await controller.setEnabled(true);
    await settle();

    track.stopProcessorImpl = async () => {
      await cleanup.promise;
      const current = track.processor;
      track.processor = undefined;
      await current?.destroy();
      track.emit(TrackEvent.TrackProcessorUpdate, undefined);
    };
    krisp.processors[0].enabled = false;
    track.enhancedNoiseCancellation = false;
    track.emit(TrackEvent.AudioTrackFeatureUpdate, asTrack(track), 0, false);
    await waitFor(() => track.stopProcessor.mock.calls.length === 1);

    const snapshotCountBeforeRetry = snapshots.length;
    const retry = controller.setEnabled(true);
    cleanup.resolve();
    await retry;
    await waitFor(() => controller.getSnapshot().status === 'on');

    expect(snapshots.slice(snapshotCountBeforeRetry)).not.toContainEqual({
      provider: 'krisp',
      requested: false,
      status: 'error',
      error: ENABLE_ERROR,
    });
    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'on',
      error: null,
    });
    expect(krisp.processors).toHaveLength(2);
    await controller.dispose();
  });

  it('ignores asynchronous SDK events from an old track', async () => {
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const trackA = new FakeTrack();
    const trackB = new FakeTrack();

    controller.setMicrophone(asTrack(trackA), true);
    await controller.setEnabled(true);
    await settle();

    controller.setMicrophone(asTrack(trackB), true);
    await waitFor(
      () =>
        controller.getSnapshot().status === 'on' &&
        trackB.getProcessor() === krisp.processors[1],
    );
    await settle();

    trackA.enhancedNoiseCancellation = false;
    trackA.emit(TrackEvent.AudioTrackFeatureUpdate, asTrack(trackA), 0, false);
    await settle();

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'on',
      error: null,
    });
    await controller.dispose();
  });

  it('releases late resources and never reports on after disposal during import', async () => {
    const modulePromise = deferred<KrispModule>();
    const loader = vi.fn(() => modulePromise.promise);
    const controller = createNoiseSuppressionController(loader);
    const krisp = createKrispModule();
    const track = new FakeTrack();
    const statuses: string[] = [];

    controller.subscribe(() => {
      statuses.push(controller.getSnapshot().status);
    });

    controller.setMicrophone(asTrack(track), true);
    const enabling = controller.setEnabled(true);
    expect(controller.getSnapshot().status).toBe('loading');

    await waitFor(() => loader.mock.calls.length === 1);
    const disposing = controller.dispose();
    expect(controller.getSnapshot().status).toBe('off');

    modulePromise.resolve(krisp.module);
    await Promise.all([enabling, disposing]);

    expect(krisp.factory).not.toHaveBeenCalled();
    expect(track.setProcessor).not.toHaveBeenCalled();
    expect(track.listenerCount()).toBe(0);
    expect(statuses).not.toContain('on');

    await controller.dispose();
    const fresh = createNoiseSuppressionController(
      vi.fn<() => Promise<KrispModule>>(),
    );
    expect(fresh.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'off',
      error: null,
    });
  });

  it('retains a late attachment through mute when stale cleanup fails', async () => {
    const attachment = deferred<void>();
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();
    let cleanupAttempts = 0;
    track.setProcessorImpl = async (processor) => {
      await attachment.promise;
      track.processor = processor;
    };
    track.stopProcessorImpl = async () => {
      cleanupAttempts += 1;
      if (cleanupAttempts === 1) throw new Error('transient cleanup failure');
      const current = track.processor;
      track.processor = undefined;
      await current?.destroy();
    };

    controller.setMicrophone(asTrack(track), true);
    const enabling = controller.setEnabled(true);
    await waitFor(() => track.setProcessor.mock.calls.length === 1);
    controller.setMicrophone(asTrack(track), false);

    attachment.resolve();
    await enabling;

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: true,
      status: 'waiting',
      error: null,
    });
    expect(track.getProcessor()).toBe(krisp.processors[0]);

    controller.setMicrophone(asTrack(track), true);
    await waitFor(() => controller.getSnapshot().status === 'on');
    await controller.setEnabled(false);

    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'off',
      error: null,
    });
    expect(track.stopProcessor).toHaveBeenCalledTimes(2);
    expect(track.getProcessor()).toBeUndefined();
    expect(krisp.processors[0].destroyed).toBe(true);
    await controller.dispose();
  });

  it('detaches a processor attached after disposal', async () => {
    const attachment = deferred<void>();
    const krisp = createKrispModule();
    const controller = createNoiseSuppressionController(loadModule(krisp.module));
    const track = new FakeTrack();
    const statuses: string[] = [];

    track.setProcessorImpl = async (processor) => {
      await attachment.promise;
      track.processor = processor;
    };

    controller.subscribe(() => {
      statuses.push(controller.getSnapshot().status);
    });

    controller.setMicrophone(asTrack(track), true);
    const enabling = controller.setEnabled(true);

    await waitFor(() => track.setProcessor.mock.calls.length === 1);
    const disposing = controller.dispose();

    attachment.resolve();
    await Promise.all([enabling, disposing]);

    expect(track.stopProcessor).toHaveBeenCalledTimes(1);
    expect(track.getProcessor()).toBeUndefined();
    expect(controller.getSnapshot()).toEqual({
      provider: 'krisp',
      requested: false,
      status: 'off',
      error: null,
    });
    expect(statuses).not.toContain('on');
    expect(track.listenerCount()).toBe(0);

    await controller.dispose();
  });

  it('keeps snapshots stable and notifies only after replacement', async () => {
    const loader = vi.fn<() => Promise<KrispModule>>();
    const controller = createNoiseSuppressionController(loader);
    const listener = vi.fn();
    const initial = controller.getSnapshot();

    expect(controller.getSnapshot()).toBe(initial);

    const unsubscribe = controller.subscribe(listener);
    await controller.setEnabled(true);

    const waiting = controller.getSnapshot();
    expect(waiting).not.toBe(initial);
    expect(listener).toHaveBeenCalledTimes(1);

    await controller.setEnabled(true);
    expect(controller.getSnapshot()).toBe(waiting);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    await controller.setEnabled(false);

    expect(controller.getSnapshot().status).toBe('off');
    expect(listener).toHaveBeenCalledTimes(1);
    await controller.dispose();
  });
});
