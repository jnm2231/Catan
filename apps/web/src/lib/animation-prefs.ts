export type AnimationMode = "full" | "reduced" | "off";

const ANIMATION_PREF_KEY = "hexia:animation-mode";

export interface AnimationTimings {
  readonly mode: AnimationMode;
  readonly diceMs: number;
  readonly flightMs: number;
  readonly staggerHexMs: number;
  readonly staggerUnitMs: number;
  readonly highlightMs: number;
  readonly robberMs: number;
  readonly cardDrawMs: number;
  readonly pieceMs: number;
  readonly vpPopupMs: number;
}

export function getAnimationMode(): AnimationMode {
  if (typeof window === "undefined") {
    return "full";
  }
  try {
    const raw = window.localStorage.getItem(ANIMATION_PREF_KEY);
    if (raw === "full" || raw === "reduced" || raw === "off") {
      return raw;
    }
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return "reduced";
    }
  } catch {
    // Ignore storage / matchMedia errors
  }
  return "full";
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

export function getAnimationTimings(mode: AnimationMode): AnimationTimings {
  if (mode === "off") {
    return {
      mode,
      diceMs: 0,
      flightMs: 0,
      staggerHexMs: 0,
      staggerUnitMs: 0,
      highlightMs: 0,
      robberMs: 0,
      cardDrawMs: 0,
      pieceMs: 0,
      vpPopupMs: 0,
    };
  }

  if (mode === "reduced") {
    return {
      mode,
      diceMs: 240,
      flightMs: 300,
      staggerHexMs: 30,
      staggerUnitMs: 55,
      highlightMs: 700,
      robberMs: 220,
      cardDrawMs: 220,
      pieceMs: 200,
      vpPopupMs: 700,
    };
  }

  return {
    mode,
    diceMs: 740,
    flightMs: 540,
    staggerHexMs: 65,
    staggerUnitMs: 115,
    highlightMs: 1350,
    robberMs: 420,
    cardDrawMs: 420,
    pieceMs: 340,
    vpPopupMs: 1100,
  };
}
