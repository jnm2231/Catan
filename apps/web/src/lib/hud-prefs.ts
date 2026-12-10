export type HudScalePreset = "compact" | "normal" | "large" | "xlarge";

export const HUD_SCALE_VALUES: Record<HudScalePreset, number> = {
  compact: 0.88,
  normal: 1,
  large: 1.16,
  xlarge: 1.32,
};

const HUD_SCALE_KEY = "hexia:hud-scale";

export function getHudScale(): HudScalePreset {
  if (typeof window === "undefined") {
    return "normal";
  }
  try {
    const raw = window.localStorage.getItem(HUD_SCALE_KEY);
    if (
      raw === "compact" ||
      raw === "normal" ||
      raw === "large" ||
      raw === "xlarge"
    ) {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return "normal";
}

export function setHudScale(preset: HudScalePreset): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(HUD_SCALE_KEY, preset);
  } catch {
    // Ignore storage errors
  }
}
