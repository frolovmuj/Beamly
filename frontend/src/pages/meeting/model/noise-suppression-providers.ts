import { DeepFilterLiveKitProcessor } from './deepfilter-processor';

export const isDeepFilterSupported = (): boolean =>
  DeepFilterLiveKitProcessor.isSupported();

export const createDeepFilterProcessor = (): DeepFilterLiveKitProcessor =>
  new DeepFilterLiveKitProcessor();
