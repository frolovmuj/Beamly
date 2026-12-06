import { makeAutoObservable } from 'mobx';

class ParticipantVolumeStore {
  private volumes = new Map<string, number>();

  constructor() {
    makeAutoObservable(this);
  }

  volume(identity: string): number {
    return this.volumes.get(identity) ?? 1;
  }

  setVolume(identity: string, volume: number): void {
    this.volumes.set(identity, Math.min(1, Math.max(0, volume)));
  }

  reset(): void {
    this.volumes.clear();
  }

  snapshot(): Record<string, number> {
    const snapshot: Record<string, number> = {};

    for (const [identity, volume] of this.volumes) {
      snapshot[identity] = volume;
    }

    return snapshot;
  }
}

export const participantVolumeStore = new ParticipantVolumeStore();
