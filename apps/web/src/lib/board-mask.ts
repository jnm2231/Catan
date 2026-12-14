export interface BoardSoftClipMetrics {
  readonly areaWidth?: number;
  readonly areaHeight: number;
  readonly leftEdge?: number;
  readonly rightEdge?: number;
  readonly topEdge: number;
  readonly bottomEdge: number;
  readonly leftBleed?: number;
  readonly rightBleed?: number;
  readonly topBleed?: number;
  readonly bottomBleed?: number;
  readonly fadeHorizontal?: boolean;
}

export interface BoardSoftClipResult {
  readonly maskImage: string;
  readonly maskImageY: string;
  readonly maskImageX: string | null;
  readonly leftZero: number;
  readonly rightZero: number;
  readonly topZero: number;
  readonly bottomZero: number;
  readonly leftBleed: number;
  readonly rightBleed: number;
  readonly topBleed: number;
  readonly bottomBleed: number;
  readonly fadePxY: number;
  readonly fadePxX: number;
  /** @deprecated Alias kept for vertical fade inspection. */
  readonly fadePx: number;
}

interface AxisGradientResult {
  readonly gradient: string;
  readonly startZero: number;
  readonly endZero: number;
  readonly startBleed: number;
  readonly endBleed: number;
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
const MAX_FADE_Y_PX = 44;
const MAX_FADE_X_PX = 48;
const FADE_Y_RATIO = 0.068;
const FADE_X_RATIO = 0.055;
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

function buildAxisGradient(
  direction: "to bottom" | "to right",
  areaSpan: number,
  startEdge: number,
  endEdge: number,
  startBleed: number,
  endBleed: number,
  ratio: number,
  maxFadePx: number,
): AxisGradientResult | null {
  if (!Number.isFinite(areaSpan) || areaSpan <= 0) return null;
  if (!Number.isFinite(startEdge) || !Number.isFinite(endEdge)) return null;

  const safeStartEdge = clamp(startEdge, 0, areaSpan);
  const safeEndEdge = clamp(endEdge, safeStartEdge, areaSpan);
  const endGap = Math.max(0, areaSpan - safeEndEdge);

  const appliedStartBleed = clamp(Number.isFinite(startBleed) ? startBleed : 0, 0, safeStartEdge);
  const appliedEndBleed = clamp(Number.isFinite(endBleed) ? endBleed : 0, 0, endGap);

  const startZero = safeStartEdge - appliedStartBleed;
  const endZero = safeEndEdge + appliedEndBleed;
  const span = endZero - startZero;
  if (span <= 0) return null;

  const maxAllowedFade = span * MAX_FADE_SPAN_RATIO;
  const desiredFade = clamp(Math.round(span * ratio), MIN_FADE_PX, maxFadePx);
  const fadePx = Math.min(desiredFade, maxAllowedFade);
  if (fadePx <= 0) return null;

  const stops: string[] = [];

  if (startZero > 0) {
    stops.push("rgb(0 0 0 / 0) 0px");
  }
  for (const [t, alpha] of FADE_STOPS) {
    stops.push(`${alphaColor(alpha)} ${px(startZero + fadePx * t)}`);
  }

  for (let i = FADE_STOPS.length - 1; i >= 0; i -= 1) {
    const [t, alpha] = FADE_STOPS[i]!;
    stops.push(`${alphaColor(alpha)} ${px(endZero - fadePx * t)}`);
  }
  if (endZero < areaSpan) {
    stops.push(`rgb(0 0 0 / 0) ${px(areaSpan)}`);
  }

  return {
    gradient: `linear-gradient(${direction}, ${stops.join(", ")})`,
    startZero,
    endZero,
    startBleed: appliedStartBleed,
    endBleed: appliedEndBleed,
    fadePx,
  };
}

/**
 * Computes screen-fixed linear-gradient masks aligned with the visible
 * board frame (`.board-fit`) inside `.board-svg`.
 * Vertical masking is always active; horizontal masking activates alongside
 * side HUD panels (desktop and mobile landscape) and composes via `intersect`.
 */
export function buildBoardSoftClipMask({
  areaWidth = 0,
  areaHeight,
  leftEdge = 0,
  rightEdge = areaWidth,
  topEdge,
  bottomEdge,
  leftBleed = 0,
  rightBleed = 0,
  topBleed = 0,
  bottomBleed = 0,
  fadeHorizontal = false,
}: BoardSoftClipMetrics): BoardSoftClipResult | null {
  const vertical = buildAxisGradient(
    "to bottom",
    areaHeight,
    topEdge,
    bottomEdge,
    topBleed,
    bottomBleed,
    FADE_Y_RATIO,
    MAX_FADE_Y_PX,
  );
  if (!vertical) return null;

  const horizontal = fadeHorizontal
    ? buildAxisGradient(
        "to right",
        areaWidth,
        leftEdge,
        rightEdge,
        leftBleed,
        rightBleed,
        FADE_X_RATIO,
        MAX_FADE_X_PX,
      )
    : null;

  return {
    maskImage: horizontal ? `${vertical.gradient}, ${horizontal.gradient}` : vertical.gradient,
    maskImageY: vertical.gradient,
    maskImageX: horizontal?.gradient ?? null,
    leftZero: horizontal?.startZero ?? clamp(leftEdge, 0, Math.max(0, areaWidth)),
    rightZero: horizontal?.endZero ?? clamp(rightEdge, 0, Math.max(0, areaWidth)),
    topZero: vertical.startZero,
    bottomZero: vertical.endZero,
    leftBleed: horizontal?.startBleed ?? 0,
    rightBleed: horizontal?.endBleed ?? 0,
    topBleed: vertical.startBleed,
    bottomBleed: vertical.endBleed,
    fadePxY: vertical.fadePx,
    fadePxX: horizontal?.fadePx ?? 0,
    fadePx: vertical.fadePx,
  };
}
