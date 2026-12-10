import { useEffect, useRef } from "react";
import { AWARD_TITLES, AwardArtwork } from "../components/BoardAwardCards.js";
import { PlayerColorSymbol } from "../components/PlayerColorSymbol.js";
import type { ActiveAwardGrantAnimation } from "./animation-types.js";
import {
  computeArcControlPoint,
  easeInOutCubic,
  evalQuadraticBezier,
} from "./animation-utils.js";

interface AwardGrantAnimationProps {
  awards: readonly ActiveAwardGrantAnimation[];
  onArrive: (award: ActiveAwardGrantAnimation) => void;
  onDone: (awardId: string) => void;
}

export function formatAwardAnnouncement(
  item: Pick<
    ActiveAwardGrantAnimation,
    "kind" | "isViewer" | "recipientName" | "previousHolderId"
  >,
): string {
  const title = AWARD_TITLES[item.kind];
  const stolen = item.previousHolderId !== null;
  if (item.isViewer) {
    return stolen ? `¡Arrebatas ${title}!` : `¡Obtienes ${title}!`;
  }
  return stolen
    ? `${item.recipientName} arrebata ${title}`
    : `${item.recipientName} obtiene ${title}`;
}

/**
 * Animates a public award card (Longest Road / Largest Army) entering center-stage
 * to announce the recipient to all players, then flying into the winner's HUD.
 */
export function AwardGrantAnimation({
  awards,
  onArrive,
  onDone,
}: AwardGrantAnimationProps) {
  const rootMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const bannerMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const startTimesRef = useRef<Map<string, number>>(new Map());
  const arrivedRef = useRef<Set<string>>(new Set());
  const finishedRef = useRef<Set<string>>(new Set());

  const awardsRef = useRef(awards);
  const onArriveRef = useRef(onArrive);
  const onDoneRef = useRef(onDone);

  awardsRef.current = awards;
  onArriveRef.current = onArrive;
  onDoneRef.current = onDone;

  useEffect(() => {
    if (awards.length === 0) {
      startTimesRef.current.clear();
      arrivedRef.current.clear();
      finishedRef.current.clear();
      return;
    }

    const nowInit = performance.now();
    for (const item of awards) {
      if (!startTimesRef.current.has(item.id)) {
        startTimesRef.current.set(item.id, nowInit);
      }
    }

    let rafId = 0;

    const tick = (now: number) => {
      const active = awardsRef.current;
      let anyPending = false;

      for (const item of active) {
        const rootEl = rootMapRef.current.get(item.id);
        const bannerEl = bannerMapRef.current.get(item.id);
        const startedAt = startTimesRef.current.get(item.id) ?? now;
        if (!rootEl) {
          anyPending = true;
          continue;
        }

        const elapsed = now - startedAt - item.delayMs;
        if (elapsed < 0) {
          rootEl.style.opacity = "0";
          anyPending = true;
          continue;
        }

        const enterMs = Math.max(1, item.enterMs);
        const holdMs = Math.max(0, item.holdMs);
        const flightMs = Math.max(1, item.flightMs);

        let x = item.showcasePoint.x;
        let y = item.showcasePoint.y;
        let scale = 1;
        let rotDeg = 0;
        let opacity = 1;
        let bannerOpacity = 1;
        let bannerOffsetY = 0;

        if (elapsed < enterMs) {
          const rawU = Math.min(1, elapsed / enterMs);
          const u = easeInOutCubic(rawU);
          if (item.originPoint) {
            const enterCtrl = computeArcControlPoint(
              item.originPoint,
              item.showcasePoint,
              -18,
              false,
            );
            const pos = evalQuadraticBezier(
              item.originPoint,
              enterCtrl,
              item.showcasePoint,
              u,
            );
            x = pos.x;
            y = pos.y;
            scale = 0.52 + 0.48 * u;
            rotDeg = -8 * (1 - u);
          } else {
            scale =
              rawU < 0.72
                ? 0.54 + 0.54 * (rawU / 0.72)
                : 1.08 - 0.08 * ((rawU - 0.72) / 0.28);
            rotDeg = -6 * (1 - u);
          }
          opacity = Math.min(1, rawU * 2.2);
          bannerOpacity = Math.min(1, rawU * 1.8);
          bannerOffsetY = (1 - u) * 8;
        } else if (elapsed < enterMs + holdMs) {
          const holdProgress = (elapsed - enterMs) / Math.max(1, holdMs);
          y = item.showcasePoint.y + Math.sin(holdProgress * Math.PI * 2) * 3;
          scale = 1;
          rotDeg = 0;
          opacity = 1;
          bannerOpacity = 1;
        } else {
          const flightElapsed = elapsed - enterMs - holdMs;
          const rawT = Math.min(1, flightElapsed / flightMs);
          const eased = easeInOutCubic(rawT);
          const ctrl = computeArcControlPoint(
            item.showcasePoint,
            item.targetPoint,
            item.isViewer ? -24 : 24,
            false,
          );
          const pos = evalQuadraticBezier(
            item.showcasePoint,
            ctrl,
            item.targetPoint,
            eased,
          );
          x = pos.x;
          y = pos.y;
          const endScale = item.isViewer ? 0.62 : 0.38;
          scale = 1 - (1 - endScale) * eased;
          rotDeg = item.isViewer ? -8 * eased : 8 * eased;
          opacity = rawT > 0.85 ? Math.max(0, 1 - (rawT - 0.85) / 0.15) : 1;
          bannerOpacity = Math.max(0, 1 - rawT / 0.22);
          bannerOffsetY = -6 * Math.min(1, rawT / 0.22);

          if (rawT >= 0.92 && !arrivedRef.current.has(item.id)) {
            arrivedRef.current.add(item.id);
            onArriveRef.current(item);
          }
          if (rawT >= 1) {
            if (!finishedRef.current.has(item.id)) {
              finishedRef.current.add(item.id);
              onDoneRef.current(item.id);
            }
          }
        }

        rootEl.style.opacity = opacity.toFixed(3);
        rootEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${rotDeg.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
        if (bannerEl) {
          bannerEl.style.opacity = bannerOpacity.toFixed(3);
          bannerEl.style.transform = `translate3d(0, ${bannerOffsetY.toFixed(1)}px, 0)`;
        }

        if (!finishedRef.current.has(item.id)) {
          anyPending = true;
        }
      }

      if (anyPending && awardsRef.current.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [awards]);

  if (awards.length === 0) {
    return null;
  }

  return (
    <>
      {awards.map((item) => {
        const unitLabel = item.kind === "road" ? "tramos" : "caballeros";
        return (
          <div
            key={item.id}
            data-animation-award={item.id}
            data-award-kind={item.kind}
            className="award-flight-root"
            style={{
              opacity: 0,
              transform: `translate3d(${item.showcasePoint.x}px, ${item.showcasePoint.y}px, 0) translate(-50%, -50%) scale(0.54)`,
            }}
            ref={(el) => {
              if (el) {
                rootMapRef.current.set(item.id, el);
              } else {
                rootMapRef.current.delete(item.id);
              }
            }}
          >
            <div className={`award-flight-card award-flight-card--${item.kind}`}>
              <strong className="award-flight-title">
                {AWARD_TITLES[item.kind]}
              </strong>
              <AwardArtwork kind={item.kind} />
              <span className="award-flight-detail">
                {item.count} {unitLabel}
              </span>
              <span className="award-flight-points">+2 PV</span>
            </div>

            <div
              className={`award-flight-banner ${item.isViewer ? "is-self" : ""}`}
              ref={(el) => {
                if (el) {
                  bannerMapRef.current.set(item.id, el);
                } else {
                  bannerMapRef.current.delete(item.id);
                }
              }}
            >
              <PlayerColorSymbol color={item.recipientColor} size={16} />
              <span>{formatAwardAnnouncement(item)}</span>
            </div>
          </div>
        );
      })}
    </>
  );
}
