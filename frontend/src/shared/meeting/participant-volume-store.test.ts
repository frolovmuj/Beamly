import { beforeEach, describe, expect, it } from 'vitest';

import { participantVolumeStore } from './participant-volume-store';

describe('participant-volume-store', () => {
  beforeEach(() => {
    participantVolumeStore.reset();
  });

  it('returns the default volume of 1 for unknown identities', () => {
    expect(participantVolumeStore.volume('alice')).toBe(1);
  });

  it('round-trips a set volume', () => {
    participantVolumeStore.setVolume('alice', 0.4);
    expect(participantVolumeStore.volume('alice')).toBe(0.4);
  });

  it('clamps volumes below zero and above one', () => {
    participantVolumeStore.setVolume('alice', -1);
    expect(participantVolumeStore.volume('alice')).toBe(0);

    participantVolumeStore.setVolume('alice', 2);
    expect(participantVolumeStore.volume('alice')).toBe(1);
  });

  it('reflects set values in a snapshot copy', () => {
    participantVolumeStore.setVolume('alice', 0.25);
    participantVolumeStore.setVolume('bob', 0.75);
    expect(participantVolumeStore.snapshot()).toEqual({
      alice: 0.25,
      bob: 0.75,
    });
  });

  it('restores defaults after reset', () => {
    participantVolumeStore.setVolume('alice', 0.1);
    participantVolumeStore.reset();
    expect(participantVolumeStore.volume('alice')).toBe(1);
    expect(participantVolumeStore.snapshot()).toEqual({});
  });
});
