import { afterEach, expect, it, vi } from 'vitest';

import { createJoinSound } from './join-sound';

function mockAudio(state = 'running') {
  const makeTone = () => ({
    frequency: { value: 0 },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    onended: null as (() => void) | null,
  });
  const tones: ReturnType<typeof makeTone>[] = [];
  const gain = {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
  const audio = {
    state,
    currentTime: 1,
    onstatechange: null as (() => void) | null,
    close: vi.fn(async () => {}),
    createOscillator: vi.fn(() => {
      const tone = makeTone();
      tones.push(tone);
      return tone;
    }),
    createGain: () => ({ connect: vi.fn(), gain }),
  };
  const AudioContext = vi.fn(function () {
    return audio;
  });
  vi.stubGlobal('window', { AudioContext });
  return { audio, tones, gain, AudioContext };
}

afterEach(() => vi.unstubAllGlobals());

it('plays two short quiet notes once, then releases the context even after another connection', () => {
  const { audio, tones, gain, AudioContext } = mockAudio();
  const sound = createJoinSound();
  expect(AudioContext).not.toHaveBeenCalled();
  sound.play();
  expect(tones).toHaveLength(2);
  expect(tones[1].frequency.value).toBeGreaterThan(tones[0].frequency.value);
  expect(tones[0].start).toHaveBeenCalledWith(1);
  expect(tones[1].start.mock.calls[0][0]).toBeGreaterThan(1);
  expect(tones[1].stop.mock.calls[0][0]).toBeLessThan(1.4);
  expect(gain.linearRampToValueAtTime).toHaveBeenCalledTimes(2);
  for (const [peak] of gain.linearRampToValueAtTime.mock.calls) {
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThan(0.03);
  }
  tones[1].onended?.();
  sound.play();
  sound.stop();
  expect(AudioContext).toHaveBeenCalledTimes(1);
  expect(audio.close).toHaveBeenCalledTimes(1);
});

it('discards a suspended context without queueing or retrying sound on reconnect', () => {
  const { audio, AudioContext } = mockAudio('suspended');
  const sound = createJoinSound();
  sound.play();
  expect(audio.close).toHaveBeenCalledTimes(1);
  audio.state = 'running';
  sound.play();
  expect(AudioContext).toHaveBeenCalledTimes(1);
  expect(audio.createOscillator).not.toHaveBeenCalled();
});

it('closes immediately during unmount or interruption and tolerates late completion', () => {
  const { audio, tones } = mockAudio();
  const sound = createJoinSound();
  sound.play();
  audio.state = 'suspended';
  audio.onstatechange?.();
  expect(audio.close).toHaveBeenCalledTimes(1);
  sound.stop();
  tones[1].onended?.();
  expect(audio.close).toHaveBeenCalledTimes(1);
});

it('stays safe in SSR, unsupported browsers and browsers denying audio creation', () => {
  expect(() => createJoinSound().play()).not.toThrow();
  vi.stubGlobal('window', {});
  expect(() => createJoinSound().play()).not.toThrow();
  vi.stubGlobal('window', {
    AudioContext: class {
      constructor() {
        throw new Error('blocked');
      }
    },
  });
  expect(() => createJoinSound().play()).not.toThrow();
});
