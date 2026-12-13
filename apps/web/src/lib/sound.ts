const SOUND_PREF_KEY = "hexia:sound-enabled";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  try {
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? "true" : "false");
  } catch {
    // Ignore storage errors
  }
}

function playTone(
  frequency: number,
  durationSec: number,
  type: OscillatorType = "triangle",
  gainPeak = 0.08,
  delaySec = 0,
): void {
  if (!isSoundEnabled()) {
    return;
  }
  try {
    const ctx = getAudioContext();
    if (!ctx) {
      return;
    }
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore audio errors when blocked by autoplay policy
  }
}

function playWoodKnock(delaySec: number, pitchHz: number, peak: number): void {
  if (!isSoundEnabled()) {
    return;
  }
  try {
    const ctx = getAudioContext();
    if (!ctx) {
      return;
    }
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(pitchHz, start);
    osc.frequency.exponentialRampToValueAtTime(pitchHz * 0.58, start + 0.045);

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(pitchHz * 1.4, start);
    filter.Q.setValueAtTime(2.5, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.055);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + 0.065);
  } catch {
    // Ignore audio errors when blocked by autoplay policy
  }
}

/**
 * Decelerating multi-knock dice tumble resembling wooden dice landing on a table.
 */
export function playDiceSound(diceMs = 560): void {
  if (!diceMs) {
    playWoodKnock(0, 330, .07);
    return;
  }
  const scale = diceMs / 560;
  const hits: readonly { delay: number; pitch: number; peak: number }[] = [
    { delay: 0.0, pitch: 260, peak: 0.08 },
    { delay: 0.055, pitch: 310, peak: 0.085 },
    { delay: 0.115, pitch: 245, peak: 0.07 },
    { delay: 0.19, pitch: 335, peak: 0.075 },
    { delay: 0.285, pitch: 280, peak: 0.06 },
    { delay: 0.4, pitch: 375, peak: 0.055 },
  ];
  for (const hit of hits) {
    playWoodKnock(hit.delay * scale, hit.pitch, hit.peak);
  }
  playTone(540, 0.09, "sine", 0.045, 0.52 * scale);
}

export function playResourceTickSound(): void {
  playTone(620, 0.065, "sine", 0.045, 0);
  playTone(780, 0.07, "sine", 0.035, 0.03);
}

export function playCardDrawSound(): void {
  playTone(380, 0.07, "triangle", 0.05, 0);
  playTone(570, 0.09, "sine", 0.05, 0.045);
}

export function playRobberSound(): void {
  playTone(210, 0.12, "triangle", 0.075, 0);
  playTone(155, 0.16, "sine", 0.07, 0.08);
}

export function playBuildSound(): void {
  playTone(330, 0.07, "triangle", 0.07, 0);
  playTone(495, 0.11, "triangle", 0.07, 0.06);
}

export function playTurnSound(): void {
  playTone(440, 0.09, "sine", 0.05, 0);
  playTone(587, 0.12, "sine", 0.05, 0.07);
}

export function playVictorySound(): void {
  playTone(523.25, 0.14, "triangle", 0.08, 0);
  playTone(659.25, 0.14, "triangle", 0.08, 0.11);
  playTone(783.99, 0.16, "triangle", 0.08, 0.22);
  playTone(1046.5, 0.28, "triangle", 0.09, 0.34);
}

export function playTradeSound(): void {
  playTone(523.25, 0.08, "sine", 0.06, 0);
  playTone(659.25, 0.1, "sine", 0.06, 0.065);
}

export function playAwardSound(): void {
  playTone(523.25, 0.11, "triangle", 0.075, 0);
  playTone(659.25, 0.12, "triangle", 0.075, 0.09);
  playTone(783.99, 0.18, "triangle", 0.08, 0.18);
}
