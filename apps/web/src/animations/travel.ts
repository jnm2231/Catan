import { useLayoutEffect, useRef } from "react";
import type { ActiveAwardGrantAnimation, ActiveResourceFlight, CardDrawAnimationItem, ScreenPoint } from "./animation-types.js";
import { computeArcControlPoint, easeInOutCubic, evalQuadraticBezier } from "./animation-utils.js";

interface Motion {
  frames: Keyframe[];
  duration: number;
  delay: number;
}

function frame(point: ScreenPoint, offset: number, scale: number, opacity: number, angle = 0): Keyframe {
  const pos = `translate3d(${point.x.toFixed(2)}px, ${point.y.toFixed(2)}px, 0) translate(-50%, -50%)`;
  return { offset, opacity, transform: `${pos} rotate(${angle.toFixed(2)}deg) scale(${scale.toFixed(3)})` };
}

/** Sample the arc just once. The browser interpolates transforms without a JS loop per item. */
function arc(from: ScreenPoint, to: ScreenPoint, start: number, bend = 0, down = false, card = false) {
  const control = computeArcControlPoint(from, to, bend, down);
  return Array.from({ length: 19 }, (_, i) => {
    const t = i / 18;
    const eased = easeInOutCubic(t);
    const point = evalQuadraticBezier(from, control, to, eased);
    const angle = card ? -14 * Math.sin(t * Math.PI) : 0;
    return frame(point, start + (1 - start) * t, 1 - .5 * eased, Math.min(1, (1 - t) * 5), angle);
  });
}

export function resourceMotion(item: ActiveResourceFlight): Motion {
  const { startPoint, endPoint, delayMs, holdMs, durationMs } = item;
  const hover = { x: startPoint.x + item.hoverOffsetX, y: startPoint.y + item.hoverOffsetY };
  const duration = holdMs + durationMs;
  const hold = holdMs / duration;
  return { delay: delayMs, duration, frames: [
    // Reveal quickly, then stay still at full size for most of the reading interval.
    frame(startPoint, 0, .62, 0), frame(hover, Math.min(hold / 3, 92 / duration), 1, 1),
    ...arc(hover, endPoint, hold, item.curveOffsetPx, item.arcDownward),
  ] };
}

export function cardMotion(item: CardDrawAnimationItem): Motion {
  return { duration: item.durationMs, delay: 0, frames: [
    frame(item.startPoint, 0, .64, 0), ...arc(item.startPoint, item.endPoint, .12, 0, false, true),
  ] };
}

export function awardMotion(item: ActiveAwardGrantAnimation): Motion {
  const { originPoint, showcasePoint, targetPoint, enterMs, holdMs, flightMs, delayMs } = item;
  const duration = enterMs + holdMs + flightMs;
  const from = originPoint ?? { x: showcasePoint.x, y: showcasePoint.y + 16 };
  return { duration, delay: delayMs, frames: [
    frame(from, 0, originPoint ? .3 : .91, 0), frame(showcasePoint, enterMs / duration, 1, 1),
    ...arc(showcasePoint, targetPoint, (enterMs + holdMs) / duration),
  ] };
}

export function useTravel<T>(item: T, describe: (value: T) => Motion) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element?.animate) return;
    const { frames, duration, delay } = describe(item);
    const animation = element.animate(frames, { duration, delay, fill: "both" });
    return () => animation.cancel();
  }, [item, describe]);
  return ref;
}
