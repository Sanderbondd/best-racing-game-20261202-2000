// Sound, synthesised live with WebAudio: no audio files, nothing to download. An engine hum
// that follows the player's speed, tyre noise while drifting, and beeps for the countdown,
// the lap line and the finish. Silent until the first key or click (the browser's rule), and
// M toggles it off.
export function makeSound() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return;
    started = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      context = new AC();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      engineOsc2.start();
      const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = noise;
      skidSource.loop = true;
      const skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidFilter.Q.value = 0.8;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(context.destination);
      skidSource.start();
    } catch {
      context = null;
    }
  }

  function beep(freq, seconds, when = 0, volume = 0.16) {
    if (!context || muted) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = context.currentTime + when;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.05);
    } catch {
      // Sound is garnish; a failure here never stops the race.
    }
  }

  return {
    unlock() {
      ensure();
      if (context && context.state === 'suspended') context.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Called every frame with the player's speed (px/s) and whether it is drifting. */
    engine(speed, drifting, racing) {
      if (!context || muted || !engineGain) return;
      const target = racing ? 0.045 + Math.min(0.075, (speed / 430) * 0.075) : 0.03;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      const rpm = 52 + (speed / 430) * 165;
      engineOsc.frequency.setTargetAtTime(rpm, context.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, context.currentTime, 0.06);
      if (skidGain) skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, context.currentTime, 0.05);
    },
    countBeep(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.22, 0, final ? 0.22 : 0.16);
    },
    lapBeep() {
      beep(660, 0.14);
      beep(880, 0.2, 0.13);
    },
    thud() {
      beep(110, 0.16, 0, 0.2);
    },
    finishJingle() {
      [523, 659, 784, 1047].forEach((freq, i) => beep(freq, 0.22, i * 0.12, 0.18));
    },
  };
}
