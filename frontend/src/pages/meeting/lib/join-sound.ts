export function createJoinSound() {
  let attempted = false;
  let context: AudioContext | undefined;

  function stop() {
    const audio = context;
    context = undefined;
    if (!audio) return;
    audio.onstatechange = null;
    if (audio.state !== 'closed') void audio.close().catch(() => undefined);
  }

  function play() {
    if (attempted) return;
    attempted = true;
    if (typeof window === 'undefined' || !window.AudioContext) return;

    try {
      const audio = new window.AudioContext();
      context = audio;
      // Never resume or queue audio for the next user gesture.
      if (audio.state !== 'running') return stop();
      audio.onstatechange = () => {
        if (audio.state !== 'running') stop();
      };

      const start = audio.currentTime;
      for (const [index, frequency] of [440, 659.25].entries()) {
        const at = start + index * 0.095;
        const tone = audio.createOscillator();
        const gain = audio.createGain();
        tone.type = 'sine';
        tone.frequency.value = frequency;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.018, at + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
        tone.connect(gain);
        gain.connect(audio.destination);
        if (index === 1) tone.onended = stop;
        tone.start(at);
        tone.stop(at + 0.17);
      }
    } catch {
      stop();
    }
  }

  return { play, stop };
}
