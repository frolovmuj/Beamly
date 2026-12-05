import { type AudioProcessorOptions, type LocalAudioTrack, TrackEvent } from 'livekit-client';

export type NoiseSuppressionStatus =
  'off' | 'waiting' | 'loading' | 'on' | 'unsupported' | 'error';

export type NoiseSuppressionProvider = 'krisp' | 'deepfilter';

export type NoiseSuppressionSnapshot = Readonly<{
  provider: NoiseSuppressionProvider;
  requested: boolean;
  status: NoiseSuppressionStatus;
  error: string | null;
}>;

export type KrispModule = Pick<
  typeof import('@livekit/krisp-noise-filter'),
  'KrispNoiseFilter' | 'isKrispNoiseFilterSupported'
>;

type NoiseFilterProcessor = {
  name: string;
  processedTrack?: MediaStreamTrack;
  init(opts: AudioProcessorOptions): Promise<void>;
  restart(opts: AudioProcessorOptions): Promise<void>;
  destroy(): Promise<void>;
  setEnabled(enabled: boolean): Promise<boolean | undefined>;
  isEnabled(): boolean;
};

type NoiseFilterModule = {
  isSupported(): boolean;
  createProcessor(): NoiseFilterProcessor;
};

type EventKind = 'restart' | 'ended' | 'processor-update' | 'feature-update';

const ENABLE_ERROR = 'Не удалось включить подавление голосов. Попробуйте ещё раз.';
const DISABLE_ERROR = 'Не удалось выключить подавление голосов. Попробуйте ещё раз.';
const UNSUPPORTED_ERROR = 'В этом браузере функция недоступна';

const OFF_SNAPSHOT: NoiseSuppressionSnapshot = Object.freeze({
  provider: 'krisp',
  requested: false,
  status: 'off',
  error: null,
});

const defaultLoadModule = (): Promise<KrispModule> =>
  import('@livekit/krisp-noise-filter');

const defaultLoadDeepFilterModule = async (): Promise<NoiseFilterModule> => {
  const { createDeepFilterProcessor, isDeepFilterSupported } =
    await import('./noise-suppression-providers');
  return {
    isSupported: isDeepFilterSupported,
    createProcessor: createDeepFilterProcessor,
  };
};

const asFilterModule = (module: KrispModule | NoiseFilterModule): NoiseFilterModule =>
  'createProcessor' in module
    ? module
    : {
        isSupported: module.isKrispNoiseFilterSupported,
        createProcessor: () => module.KrispNoiseFilter({ useBVC: true }),
      };

export function createNoiseSuppressionController(
  loadModule: () => Promise<KrispModule> = defaultLoadModule,
  loadDeepFilterModule: () => Promise<NoiseFilterModule | KrispModule> = defaultLoadDeepFilterModule,
) {
  let snapshot: NoiseSuppressionSnapshot = OFF_SNAPSHOT;
  const listeners = new Set<() => void>();

  let disposed = false;
  let disposePromise: Promise<void> | undefined;

  let requested = false;
  let selectedProvider: NoiseSuppressionProvider = 'krisp';
  let track: LocalAudioTrack | undefined;
  let microphoneEnabled = false;
  let trackEnded = false;

  let processor: NoiseFilterProcessor | undefined;
  const processorProviders = new WeakMap<object, NoiseSuppressionProvider>();
  let activationConfirmed = false;
  const destroyedProcessors = new WeakSet<object>();

  const modulePromises: Partial<Record<NoiseSuppressionProvider, Promise<NoiseFilterModule>>> = {};
  let generation = 0;
  let mutation: Promise<void> = Promise.resolve();

  let boundTrack: LocalAudioTrack | undefined;

  const getSnapshot = (): NoiseSuppressionSnapshot => snapshot;

  const subscribe = (listener: () => void): (() => void) => {
    if (disposed) return () => {};

    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const replaceSnapshot = (
    nextRequested: boolean,
    status: NoiseSuppressionStatus,
    error: string | null,
  ): void => {
    if (
      snapshot.requested === nextRequested &&
      snapshot.provider === selectedProvider &&
      snapshot.status === status &&
      snapshot.error === error
    ) {
      return;
    }

    snapshot = Object.freeze({ provider: selectedProvider, requested: nextRequested, status, error });
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch {
        // A subscriber must not break the controller or other subscribers.
      }
    }
  };

  const enqueue = (work: () => Promise<void>): Promise<void> => {
    const run = mutation.then(work, work);
    mutation = run.catch(() => {});
    return mutation;
  };

  const isCurrent = (
    token: number,
    expectedTrack: LocalAudioTrack | undefined,
  ): boolean => !disposed && token === generation && expectedTrack === track;

  const hasEnabledMicrophone = (): boolean =>
    !!track && microphoneEnabled && !trackEnded;

  const isAttachedTo = (
    expectedTrack: LocalAudioTrack | undefined,
    expectedProcessor: NoiseFilterProcessor | undefined,
  ): boolean => {
    if (!expectedTrack || !expectedProcessor) return false;

    try {
      return expectedTrack.getProcessor() === expectedProcessor;
    } catch {
      return false;
    }
  };

  const isProcessingActive = (
    expectedTrack: LocalAudioTrack,
    expectedProcessor: NoiseFilterProcessor,
  ): boolean => {
    try {
      return (
        expectedProcessor.isEnabled() ||
        (processorProviders.get(expectedProcessor) === 'krisp' && expectedTrack.enhancedNoiseCancellation)
      );
    } catch {
      return false;
    }
  };

  const isDestroyed = (candidate: NoiseFilterProcessor): boolean =>
    destroyedProcessors.has(candidate);

  /**
   * Stops an owned processor when LiveKit has it attached, otherwise destroys the
   * unattached instance. Returns false when cleanup failed and the processor may
   * still be active.
   */
  const releaseProcessor = async (
    expectedTrack: LocalAudioTrack | undefined,
    expectedProcessor: NoiseFilterProcessor,
    destroyUnattached = true,
  ): Promise<boolean> => {
    if (isDestroyed(expectedProcessor)) return true;

    try {
      if (isAttachedTo(expectedTrack, expectedProcessor)) {
        await expectedTrack!.stopProcessor();
      } else if (destroyUnattached) {
        await expectedProcessor.destroy();
      } else {
        // The track no longer references it, so LiveKit has already destroyed
        // it (for example during a restart) or an in-flight operation owns its
        // cleanup. Never destroy an attached processor twice.
        return true;
      }
      destroyedProcessors.add(expectedProcessor);
      return true;
    } catch {
      return false;
    }
  };

  const publishWaitingOrOff = (): void => {
    if (requested) {
      replaceSnapshot(true, 'waiting', null);
    } else {
      replaceSnapshot(false, 'off', null);
    }
  };

  const getModule = async (provider: NoiseSuppressionProvider): Promise<NoiseFilterModule> => {
    if (!modulePromises[provider]) {
      const load: () => Promise<KrispModule | NoiseFilterModule> =
        provider === 'krisp' ? loadModule : loadDeepFilterModule;
      modulePromises[provider] = Promise.resolve().then(load).then(asFilterModule);
    }

    try {
      return await modulePromises[provider]!;
    } catch (error) {
      // A failed import must be retryable.
      modulePromises[provider] = undefined;
      throw error;
    }
  };

  const failEnable = async (): Promise<void> => {
    requested = false;
    activationConfirmed = false;
    generation += 1;
    const cleanupGeneration = generation;
    const failureTrack = track;

    const currentTrack = track;
    const failedProcessor = processor;

    const released = failedProcessor
      ? await releaseProcessor(currentTrack, failedProcessor)
      : true;

    const activeAfterCleanupFailure =
      !!failedProcessor &&
      !released &&
      isAttachedTo(currentTrack, failedProcessor) &&
      !!currentTrack &&
      isProcessingActive(currentTrack, failedProcessor);

    if (
      processor === failedProcessor &&
      (!failedProcessor || !isAttachedTo(currentTrack, failedProcessor))
    ) {
      processor = undefined;
    }

    if (
      !disposed &&
      generation === cleanupGeneration &&
      track === failureTrack
    ) {
      if (activeAfterCleanupFailure) {
        requested = true;
        replaceSnapshot(true, 'error', DISABLE_ERROR);
      } else {
        replaceSnapshot(false, 'error', ENABLE_ERROR);
      }
    }
  };

  const activateAttached = async (
    token: number,
    expectedTrack: LocalAudioTrack,
    expectedProcessor: NoiseFilterProcessor,
  ): Promise<void> => {
    if (
      !isCurrent(token, expectedTrack) ||
      !requested ||
      !microphoneEnabled ||
      trackEnded
    ) {
      return;
    }

    let activated: boolean | undefined;
    try {
      activated = await expectedProcessor.setEnabled(true);
    } catch {
      if (isCurrent(token, expectedTrack) && requested) {
        await failEnable();
      }
      return;
    }

    if (!isCurrent(token, expectedTrack) || !requested) {
      return;
    }

    if (!microphoneEnabled || trackEnded) {
      replaceSnapshot(true, 'waiting', null);
      return;
    }

    if (!isAttachedTo(expectedTrack, expectedProcessor)) {
      if (processor === expectedProcessor) processor = undefined;
      replaceSnapshot(true, 'loading', null);
      return;
    }

    if (activated === true) {
      activationConfirmed = true;
      replaceSnapshot(true, 'on', null);
      return;
    }

    if (
      activated === undefined &&
      isProcessingActive(expectedTrack, expectedProcessor)
    ) {
      activationConfirmed = true;
      replaceSnapshot(true, 'on', null);
      return;
    }

    await failEnable();
  };

  const activateFresh = async (
    token: number,
    expectedTrack: LocalAudioTrack,
  ): Promise<void> => {
    if (!isCurrent(token, expectedTrack) || !requested) return;

    let filterModule: NoiseFilterModule;
    try {
      filterModule = await getModule(selectedProvider);
    } catch {
      if (isCurrent(token, expectedTrack) && requested) {
        await failEnable();
      }
      return;
    }

    if (!isCurrent(token, expectedTrack) || !requested) return;

    let supported: boolean;
    try {
      supported = filterModule.isSupported();
    } catch {
      if (isCurrent(token, expectedTrack) && requested) {
        await failEnable();
      }
      return;
    }

    if (!isCurrent(token, expectedTrack) || !requested) return;

    if (!supported) {
      requested = false;
      activationConfirmed = false;
      generation += 1;
      replaceSnapshot(false, 'unsupported', UNSUPPORTED_ERROR);
      return;
    }

    let nextProcessor: NoiseFilterProcessor;
    try {
      nextProcessor = filterModule.createProcessor();
    } catch {
      if (isCurrent(token, expectedTrack) && requested) {
        await failEnable();
      }
      return;
    }

    if (!isCurrent(token, expectedTrack) || !requested) {
      await releaseProcessor(undefined, nextProcessor);
      return;
    }

    let existingProcessor: unknown;
    try {
      existingProcessor = expectedTrack.getProcessor();
    } catch {
      existingProcessor = undefined;
    }

    // Never replace or dispose a processor this controller does not own.
    if (existingProcessor && existingProcessor !== processor) {
      await releaseProcessor(undefined, nextProcessor);
      if (isCurrent(token, expectedTrack) && requested) {
        await failEnable();
      }
      return;
    }

    processor = nextProcessor;
    processorProviders.set(nextProcessor, selectedProvider);

    try {
      await expectedTrack.setProcessor(nextProcessor);
    } catch {
      const attached = isAttachedTo(expectedTrack, nextProcessor);
      const released = await releaseProcessor(
        attached ? expectedTrack : undefined,
        nextProcessor,
      );

      if (processor === nextProcessor && released) processor = undefined;

      if (isCurrent(token, expectedTrack) && requested) {
        await failEnable();
      }
      return;
    }

    if (!isCurrent(token, expectedTrack) || !requested) {
      const released = await releaseProcessor(
        expectedTrack,
        nextProcessor,
        false,
      );
      if (processor === nextProcessor && released) processor = undefined;
      return;
    }

    if (!microphoneEnabled || trackEnded) {
      replaceSnapshot(true, 'waiting', null);
      return;
    }

    await activateAttached(token, expectedTrack, nextProcessor);
  };

  const startActivation = async (
    token: number,
    expectedTrack: LocalAudioTrack,
  ): Promise<void> => {
    if (!isCurrent(token, expectedTrack) || !requested) return;

    if (!microphoneEnabled || trackEnded) {
      replaceSnapshot(true, 'waiting', null);
      return;
    }

    const attachedProcessor = isAttachedTo(expectedTrack, processor)
      ? processor
      : undefined;

    if (attachedProcessor) {
      const owner = processorProviders.get(attachedProcessor);
      if (owner && owner !== selectedProvider) {
        const released = await releaseProcessor(expectedTrack, attachedProcessor, false);
        if (!isCurrent(token, expectedTrack) || !requested) return;
        if (!released) {
          selectedProvider = owner;
          requested = true;
          replaceSnapshot(true, 'error', DISABLE_ERROR);
          return;
        }
        if (processor === attachedProcessor) processor = undefined;
        await activateFresh(token, expectedTrack);
        return;
      }
      await activateAttached(token, expectedTrack, attachedProcessor);
      return;
    }

    if (processor) {
      // A previous instance is no longer owned by the track (LiveKit may have
      // destroyed it during a restart), so it must not be reused.
      processor = undefined;
    }

    await activateFresh(token, expectedTrack);
  };

  const beginActivation = (): Promise<void> => {
    if (!hasEnabledMicrophone()) {
      replaceSnapshot(true, 'waiting', null);
      return Promise.resolve();
    }

    const expectedTrack = track!;
    activationConfirmed = false;
    generation += 1;
    const token = generation;
    replaceSnapshot(true, 'loading', null);

    return enqueue(async () => {
      if (!isCurrent(token, expectedTrack) || !requested) return;
      await startActivation(token, expectedTrack);
    });
  };

  const reconcileEvent = async (
    eventTrack: LocalAudioTrack,
    kind: EventKind,
  ): Promise<void> => {
    if (!isCurrent(generation, eventTrack)) return;

    if (kind === 'ended') {
      trackEnded = true;
      activationConfirmed = false;
      generation += 1;
      publishWaitingOrOff();
      return;
    }

    if (kind === 'restart') {
      trackEnded = false;
    }

    if (!requested) return;

    if (!microphoneEnabled || trackEnded) {
      replaceSnapshot(true, 'waiting', null);
      return;
    }

    const currentProcessor = processor;
    const attached = isAttachedTo(eventTrack, currentProcessor);
    const active =
      attached && currentProcessor
        ? isProcessingActive(eventTrack, currentProcessor)
        : false;

    if (
      kind === 'processor-update' &&
      attached &&
      currentProcessor &&
      snapshot.status === 'error'
    ) {
      return;
    }

    if (
      kind === 'feature-update' &&
      currentProcessor &&
      processorProviders.get(currentProcessor) === 'krisp' &&
      attached &&
      currentProcessor &&
      !eventTrack.enhancedNoiseCancellation &&
      snapshot.status === 'on'
    ) {
      // The SDK disabled processing asynchronously. Keep the switch unchecked
      // and retryable, while removing our processor to restore plain capture.
      requested = false;
      activationConfirmed = false;
      generation += 1;
      const disableGeneration = generation;
      const released = await releaseProcessor(eventTrack, currentProcessor, false);
      if (processor === currentProcessor) {
        processor = released
          ? undefined
          : isAttachedTo(eventTrack, currentProcessor)
            ? currentProcessor
            : undefined;
      }
      if (
        !disposed &&
        generation === disableGeneration &&
        track === eventTrack
      ) {
        replaceSnapshot(false, 'error', ENABLE_ERROR);
      }
      return;
    }

    if (active) {
      activationConfirmed = true;
      replaceSnapshot(true, 'on', null);
      return;
    }

    if (
      kind === 'processor-update' &&
      attached &&
      currentProcessor &&
      processorProviders.get(currentProcessor) === 'krisp' &&
      activationConfirmed &&
      snapshot.status === 'on'
    ) {
      // This update was emitted by our own successful attachment. The
      // activation result, not a second setEnabled call, is the confirmation.
      return;
    }

    if (attached && currentProcessor) {
      // Same track, same owned processor: re-check/activate it instead of
      // allocating a second processor.
      activationConfirmed = false;
      generation += 1;
      const token = generation;
      replaceSnapshot(true, 'loading', null);
      await activateAttached(token, eventTrack, currentProcessor);
      return;
    }

    if (currentProcessor) {
      // LiveKit destroyed or detached the processor. A destroyed instance must
      // never be attached to another stream, so allocate a fresh one.
      processor = undefined;
    }

    activationConfirmed = false;
    generation += 1;
    const token = generation;
    replaceSnapshot(true, 'loading', null);
    await startActivation(token, eventTrack);
  };

  const scheduleEvent = (eventTrack: LocalAudioTrack, kind: EventKind): void => {
    if (disposed || eventTrack !== track) return;

    void enqueue(async () => {
      if (disposed || eventTrack !== track) return;
      await reconcileEvent(eventTrack, kind);
    });
  };

  const handleRestarted = (): void => {
    if (boundTrack) scheduleEvent(boundTrack, 'restart');
  };

  const handleEnded = (): void => {
    if (boundTrack) scheduleEvent(boundTrack, 'ended');
  };

  const handleProcessorUpdate = (): void => {
    if (boundTrack) scheduleEvent(boundTrack, 'processor-update');
  };

  const handleFeatureUpdate = (eventTrack: LocalAudioTrack): void => {
    scheduleEvent(eventTrack, 'feature-update');
  };

  const bindTrack = (nextTrack: LocalAudioTrack): void => {
    if (boundTrack === nextTrack) return;

    unbindTrack();
    boundTrack = nextTrack;
    nextTrack.on(TrackEvent.Restarted, handleRestarted);
    nextTrack.on(TrackEvent.Ended, handleEnded);
    nextTrack.on(TrackEvent.TrackProcessorUpdate, handleProcessorUpdate);
    nextTrack.on(TrackEvent.AudioTrackFeatureUpdate, handleFeatureUpdate);
  };

  function unbindTrack(): void {
    if (!boundTrack) return;

    boundTrack.off(TrackEvent.Restarted, handleRestarted);
    boundTrack.off(TrackEvent.Ended, handleEnded);
    boundTrack.off(TrackEvent.TrackProcessorUpdate, handleProcessorUpdate);
    boundTrack.off(TrackEvent.AudioTrackFeatureUpdate, handleFeatureUpdate);
    boundTrack = undefined;
  }

  const setMicrophone = (
    nextTrack: LocalAudioTrack | undefined,
    enabled: boolean,
  ): void => {
    if (disposed) return;

    if (nextTrack && nextTrack === track) {
      const wasEnabled = microphoneEnabled;
      microphoneEnabled = enabled;

      if (!enabled) {
        if (requested) {
          // Cancel pending activation work, but keep an already attached
          // processor so unmuting can re-check it without rebuilding.
          generation += 1;
          replaceSnapshot(true, 'waiting', null);
        }
        return;
      }

      if (requested && (!wasEnabled || trackEnded)) {
        const wasEnded = trackEnded;
        trackEnded = false;
        if (wasEnded) bindTrack(nextTrack);
        void beginActivation();
      }
      return;
    }

    const previousTrack = track;
    const previousProcessor = processor;

    generation += 1;
    activationConfirmed = false;
    unbindTrack();
    track = nextTrack;
    microphoneEnabled = enabled;
    trackEnded = false;
    processor = undefined;

    if (previousProcessor) {
      // If an operation still owns this processor it will release it when its
      // stale result is unwound; this queued cleanup is a no-op in that case.
      void enqueue(async () => {
        await releaseProcessor(previousTrack, previousProcessor, false);
      });
    }

    if (nextTrack) {
      bindTrack(nextTrack);
    }

    if (!requested) {
      if (snapshot.status !== 'error' && snapshot.status !== 'unsupported') {
        replaceSnapshot(false, 'off', null);
      }
      return;
    }

    if (nextTrack && enabled) {
      const expectedTrack = nextTrack;
      activationConfirmed = false;
      generation += 1;
      const token = generation;
      replaceSnapshot(true, 'loading', null);
      void enqueue(async () => {
        if (!isCurrent(token, expectedTrack) || !requested) return;
        await startActivation(token, expectedTrack);
      });
    } else {
      replaceSnapshot(true, 'waiting', null);
    }
  };

  const switchProvider = async (provider: NoiseSuppressionProvider): Promise<void> => {
    if (disposed || provider === selectedProvider) return;
    const previousProvider = selectedProvider;
    const expectedTrack = track;
    selectedProvider = provider;
    requested = true;
    activationConfirmed = false;
    generation += 1;
    const token = generation;
    replaceSnapshot(true, hasEnabledMicrophone() ? 'loading' : 'waiting', null);
    await enqueue(async () => {
      if (!isCurrent(token, expectedTrack) || !requested) return;
      const currentProcessor = processor;
      if (currentProcessor) {
        const released = await releaseProcessor(expectedTrack, currentProcessor, false);
        if (!isCurrent(token, expectedTrack) || !requested) return;
        if (!released) {
          selectedProvider = previousProvider;
          requested = true;
          replaceSnapshot(true, 'error', DISABLE_ERROR);
          return;
        }
        if (processor === currentProcessor) processor = undefined;
      }
      if (!isCurrent(token, expectedTrack) || !requested) return;
      selectedProvider = provider;
      if (!hasEnabledMicrophone()) {
        replaceSnapshot(true, 'waiting', null);
        return;
      }
      replaceSnapshot(true, 'loading', null);
      await startActivation(token, expectedTrack!);
    });
  };

  const setEnabled = async (
    enabled: boolean,
    provider: NoiseSuppressionProvider = selectedProvider,
  ): Promise<void> => {
    if (disposed) return;

    if (enabled && provider !== selectedProvider) {
      await switchProvider(provider);
      return;
    }

    if (enabled) {
      if (snapshot.status === 'unsupported') {
        replaceSnapshot(false, 'unsupported', UNSUPPORTED_ERROR);
        return;
      }

      if (requested && snapshot.status === 'loading' && hasEnabledMicrophone()) {
        return;
      }

      if (requested && snapshot.status === 'on' && hasEnabledMicrophone()) {
        return;
      }

      requested = true;

      if (!hasEnabledMicrophone()) {
        replaceSnapshot(true, 'waiting', null);
        return;
      }

      await beginActivation();
      return;
    }

    if (snapshot.status === 'unsupported') {
      replaceSnapshot(false, 'unsupported', UNSUPPORTED_ERROR);
      return;
    }

    requested = false;
    activationConfirmed = false;
    generation += 1;
    const token = generation;
    const expectedTrack = track;
    const expectedProcessor = processor;

    if (!expectedProcessor) {
      replaceSnapshot(false, 'off', null);
      return;
    }

    await enqueue(async () => {
      if (expectedProcessor !== processor) {
        if (token === generation && !disposed) {
          replaceSnapshot(false, 'off', null);
        }
        return;
      }

      const released = await releaseProcessor(
        expectedTrack,
        expectedProcessor,
        false,
      );

      if (released) {
        if (processor === expectedProcessor) processor = undefined;

        if (token === generation && !disposed) {
          replaceSnapshot(false, 'off', null);
        }
        return;
      }

      // Processing may still be active, so do not claim success.
      if (token === generation && !disposed) {
        requested = true;
        replaceSnapshot(true, 'error', DISABLE_ERROR);
      }
    });
  };

  const dispose = (): Promise<void> => {
    if (disposePromise) return disposePromise;

    disposed = true;
    requested = false;
    activationConfirmed = false;
    generation += 1;
    unbindTrack();

    const expectedTrack = track;
    const expectedProcessor = processor;
    track = undefined;
    microphoneEnabled = false;
    trackEnded = false;
    processor = undefined;

    replaceSnapshot(false, 'off', null);
    listeners.clear();

    disposePromise = enqueue(async () => {
      if (expectedProcessor) {
        await releaseProcessor(expectedTrack, expectedProcessor, false);
      }
    });

    return disposePromise;
  };

  return {
    getSnapshot,
    subscribe,
    setMicrophone,
    setEnabled,
    dispose,
  };
}
