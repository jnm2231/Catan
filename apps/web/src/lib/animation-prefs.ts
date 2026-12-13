import { BOT_PACE_SCALE, type BotPace } from "@catan/protocol";

export type AnimationMode = "full" | "reduced" | "off";
export type AnimationTimings = ReturnType<typeof getAnimationTimings>;

const ANIMATION_PREF_KEY = "hexia:animation-mode";

export function systemPrefersStillness() {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

export function getAnimationMode(): AnimationMode {
  if (typeof window === "undefined") return "full";
  const reduced = systemPrefersStillness();
  try {
    const raw = window.localStorage.getItem(ANIMATION_PREF_KEY);
    if (raw === "off" || raw === "reduced") return raw;
  } catch {
    // System preferences also apply when storage is unavailable.
  }
  return reduced ? "reduced" : "full";
}

export function setAnimationMode(mode: AnimationMode): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(ANIMATION_PREF_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Hold times leave a reading interval before the next bot action.
 * A calm game stretches that pause more than the movement itself.
 */
export function getAnimationTimings(mode: AnimationMode, pace: BotPace = "normal") {
  const scale = mode === "full" ? BOT_PACE_SCALE[pace] : 0;
  const motion = (ms: number) => Math.round(ms * Math.min(scale, 1.16));
  const read = (ms: number) => Math.round(ms * scale);
  return {
    mode,
    diceMs: motion(480),
    resourceHoldMs: read(920),
    setupHoldMs: read(630),
    stealHoldMs: read(370),
    flightMs: motion(530),
    landingMs: read(320),
    staggerMs: motion(20),
    robberMs: motion(440),
    cardDrawMs: motion(460),
    pieceMs: motion(380),
    feedbackMs: mode === "reduced" ? 850 : read(730),
    awardEnterMs: motion(240),
    awardHoldMs: read(980),
    awardFlightMs: motion(450),
  };
}
