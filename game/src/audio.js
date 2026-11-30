// audio.js — all sound is synthesised with WebAudio. No audio files,
// no network: every effect is a short oscillator / noise burst.
// The context is created lazily on the first user gesture so browsers
// allow it; in screenshot mode it stays silent.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  // A short tone with an exponential decay envelope.
  function tone(freq, duration, type, volume, slideTo) {
    if (!ensure() || muted) return;
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + duration);
      gain.gain.setValueAtTime(volume || 0.2, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch {
      // Audio must never break the game.
    }
  }

  // Filtered white-noise burst (chops, hits, rustles).
  function noise(duration, volume, filterFreq, type) {
    if (!ensure() || muted) return;
    try {
      const t0 = ctx.currentTime;
      const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = type || 'lowpass';
      filter.frequency.value = filterFreq || 1200;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume || 0.25, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
    } catch {
      // Audio must never break the game.
    }
  }

  // A slow, quiet night-drone: two detuned sines, one low step per bar.
  // Pentatonic, in A minor, so it never sounds wrong.
  const MUSIC_NOTES = [110, 130.81, 146.83, 164.81, 196, 220, 246.94, 261.63];
  function musicTick() {
    if (muted || !ctx) return;
    const note = MUSIC_NOTES[musicStep % MUSIC_NOTES.length];
    musicStep++;
    tone(note, 1.6, 'triangle', 0.05);
    if (musicStep % 4 === 0) tone(note / 2, 2.2, 'sine', 0.06);
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },

    chop() {
      noise(0.12, 0.3, 900);
      tone(180, 0.1, 'square', 0.08, 90);
    },
    gather() {
      noise(0.08, 0.18, 2400, 'highpass');
      tone(660, 0.09, 'sine', 0.1, 880);
    },
    eat() {
      tone(320, 0.12, 'sine', 0.16, 240);
      setTimeout(() => tone(420, 0.1, 'sine', 0.12, 300), 110);
    },
    build() {
      tone(140, 0.16, 'square', 0.14, 90);
      noise(0.14, 0.2, 700);
      setTimeout(() => tone(220, 0.14, 'triangle', 0.12, 160), 130);
    },
    error() {
      tone(160, 0.18, 'sawtooth', 0.1, 110);
    },
    hurt() {
      tone(220, 0.22, 'sawtooth', 0.18, 70);
      noise(0.15, 0.2, 500);
    },
    wolfHit() {
      noise(0.1, 0.25, 1500);
      tone(300, 0.12, 'square', 0.12, 140);
    },
    wolfDie() {
      tone(340, 0.4, 'sawtooth', 0.12, 60);
    },
    growl() {
      tone(85, 0.5, 'sawtooth', 0.07, 55);
      noise(0.4, 0.06, 300);
    },
    howl() {
      tone(520, 1.1, 'sine', 0.09, 780);
      setTimeout(() => tone(660, 0.9, 'sine', 0.07, 520), 350);
    },
    dawn() {
      [523.25, 659.25, 783.99].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.1), i * 140));
    },
    win() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => tone(f, 0.6, 'triangle', 0.12), i * 160));
    },
    lose() {
      [392, 329.63, 261.63, 196].forEach((f, i) => setTimeout(() => tone(f, 0.7, 'triangle', 0.1), i * 200));
    },
    click() {
      tone(700, 0.05, 'sine', 0.08);
    },

    startMusic() {
      if (musicTimer) return;
      musicTimer = setInterval(musicTick, 900);
    },
    stopMusic() {
      if (musicTimer) {
        clearInterval(musicTimer);
        musicTimer = null;
      }
    },
  };
}
