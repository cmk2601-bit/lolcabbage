let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec: number = 0,
  endFreq?: number
) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, endFreq),
        now + durationSec
      );
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore audio errors when autoplay is blocked
  }
}

export function playRpsSelectSound(enabled: boolean) {
  if (!enabled) return;
  playTone(540, 0.08, 'triangle', 0.09, 0, 760);
}

export function playRpsPumpBeatSound(enabled: boolean, finalBeat = false) {
  if (!enabled) return;
  if (finalBeat) {
    playTone(587.33, 0.14, 'square', 0.08, 0, 880);
  } else {
    playTone(330, 0.09, 'triangle', 0.08, 0, 260);
  }
}

export function playRpsTieSound(enabled: boolean) {
  if (!enabled) return;
  playTone(440, 0.14, 'sawtooth', 0.06, 0, 370);
  playTone(370, 0.22, 'sawtooth', 0.06, 0.15, 293.66);
}

export function playRpsWinSound(enabled: boolean) {
  if (!enabled) return;
  playTone(523.25, 0.11, 'triangle', 0.1, 0);
  playTone(659.25, 0.11, 'triangle', 0.1, 0.1);
  playTone(783.99, 0.12, 'triangle', 0.1, 0.2);
  playTone(1046.5, 0.32, 'triangle', 0.12, 0.31);
}
