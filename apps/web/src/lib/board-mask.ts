export interface BoardSoftClipMetrics {
  readonly areaHeight: number;
  readonly topEdge: number;
  readonly bottomEdge: number;
  readonly topBleed?: number;
  readonly bottomBleed?: number;
}

export interface BoardSoftClipResult {
  readonly maskImage: string;
  readonly topZero: number;
  readonly bottomZero: number;
  readonly topBleed: number;
  readonly bottomBleed: number;
  readonly fadePx: number;
}

/**
 * Smooth ease-out curve (t in [0, 1] -> alpha in [0, 1]).
 * Keeps playable elements near the inner edge crisp at default zoom while
 * dissolving panned tiles naturally into the ocean background near the HUD.
 */
const FADE_STOPS: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.18, 0.32],
  [0.42, 0.66],
  [0.7, 0.91],
  [1, 1],
];

const MIN_FADE_PX = 16;
const MAX_FADE_PX = 44;
const FADE_HEIGHT_RATIO = 0.068;
const MAX_FADE_SPAN_RATIO = 0.22;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function px(value: number): string {
  return `${Number(value.toFixed(2))}px`;
}

function alphaColor(alpha: number): string {
  if (alpha <= 0) return "rgb(0 0 0 / 0)";
  if (alpha >= 1) return "#000";
  return `rgb(0 0 0 / ${alpha})`;
}

/**
 * Computes a screen-fixed vertical linear-gradient mask aligned with the visible
 * board frame (`.board-fit`) inside `.board-svg`.
 */
export function buildBoardSoftClipMask({
  areaHeight,
  topEdge,
  bottomEdge,
  topBleed = 0,
  bottomBleed = 0,
}: BoardSoftClipMetrics): BoardSoftClipResult | null {
  if (!Number.isFinite(areaHeight) || areaHeight <= 0) return null;
  if (!Number.isFinite(topEdge) || !Number.isFinite(bottomEdge)) return null;

  const safeTopEdge = clamp(topEdge, 0, areaHeight);
  const safeBottomEdge = clamp(bottomEdge, safeTopEdge, areaHeight);
  const bottomGap = Math.max(0, areaHeight - safeBottomEdge);

  const appliedTopBleed = clamp(Number.isFinite(topBleed) ? topBleed : 0, 0, safeTopEdge);
  const appliedBottomBleed = clamp(Number.isFinite(bottomBleed) ? bottomBleed : 0, 0, bottomGap);

  const topZero = safeTopEdge - appliedTopBleed;
  const bottomZero = safeBottomEdge + appliedBottomBleed;
  const span = bottomZero - topZero;
  if (span <= 0) return null;

  const maxAllowedFade = span * MAX_FADE_SPAN_RATIO;
  const desiredFade = clamp(Math.round(span * FADE_HEIGHT_RATIO), MIN_FADE_PX, MAX_FADE_PX);
  const fadePx = Math.min(desiredFade, maxAllowedFade);
  if (fadePx <= 0) return null;

  const stops: string[] = [];

  if (topZero > 0) {
    stops.push(`rgb(0 0 0 / 0) 0px`);
  }
  for (const [t, alpha] of FADE_STOPS) {
    stops.push(`${alphaColor(alpha)} ${px(topZero + fadePx * t)}`);
  }

  for (let i = FADE_STOPS.length - 1; i >= 0; i -= 1) {
    const [t, alpha] = FADE_STOPS[i]!;
    stops.push(`${alphaColor(alpha)} ${px(bottomZero - fadePx * t)}`);
  }
  if (bottomZero < areaHeight) {
    stops.push(`rgb(0 0 0 / 0) ${px(areaHeight)}`);
  }

  return {
    maskImage: `linear-gradient(to bottom, ${stops.join(", ")})`,
    topZero,
    bottomZero,
    topBleed: appliedTopBleed,
    bottomBleed: appliedBottomBleed,
    fadePx,
  };
}
