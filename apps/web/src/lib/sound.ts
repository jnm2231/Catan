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
  try {
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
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
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore audio errors when blocked by autoplay policy
  }
}

export function playDiceSound(): void {
  playTone(280, 0.06, "triangle", 0.07, 0);
  playTone(390, 0.07, "triangle", 0.07, 0.055);
  playTone(520, 0.09, "sine", 0.06, 0.11);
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
