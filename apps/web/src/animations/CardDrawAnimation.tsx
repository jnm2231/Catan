import { useEffect, useRef } from "react";
import type { CardDrawAnimationItem } from "./animation-types.js";
import {
  computeArcControlPoint,
  easeInOutCubic,
  evalQuadraticBezier,
} from "./animation-utils.js";

interface CardDrawAnimationProps {
  cards: readonly CardDrawAnimationItem[];
  onDone: (cardId: string) => void;
}

/**
 * Animates a newly bought development card flying from the cost/deck button
 * into the physical card hand along a curved trajectory.
 */
export function CardDrawAnimation({ cards, onDone }: CardDrawAnimationProps) {
  const nodeMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const startTimesRef = useRef<Map<string, number>>(new Map());
  const finishedRef = useRef<Set<string>>(new Set());
  const cardsRef = useRef(cards);
  const onDoneRef = useRef(onDone);

  cardsRef.current = cards;
  onDoneRef.current = onDone;

  useEffect(() => {
    if (cards.length === 0) {
      startTimesRef.current.clear();
      finishedRef.current.clear();
      return;
    }

    const nowInit = performance.now();
    for (const c of cards) {
      if (!startTimesRef.current.has(c.id)) {
        startTimesRef.current.set(c.id, nowInit);
      }
    }

    let rafId = 0;

    const tick = (now: number) => {
      const active = cardsRef.current;
      let anyPending = false;

      for (const card of active) {
        const el = nodeMapRef.current.get(card.id);
        const startedAt = startTimesRef.current.get(card.id) ?? now;
        if (!el) {
          anyPending = true;
          continue;
        }

        const rawT = Math.min(
          1,
          Math.max(0, (now - startedAt) / Math.max(1, card.durationMs)),
        );
        const eased = easeInOutCubic(rawT);
        const ctrl = computeArcControlPoint(card.startPoint, card.endPoint, 24);
        const pos = evalQuadraticBezier(
          card.startPoint,
          ctrl,
          card.endPoint,
          eased,
        );

        const rotDeg = -14 * (1 - eased);
        const scale = 0.85 + Math.sin(rawT * Math.PI) * 0.25;
        const opacity = rawT > 0.85 ? Math.max(0, 1 - (rawT - 0.85) / 0.15) : 1;

        el.style.opacity = opacity.toFixed(3);
        el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${rotDeg.toFixed(1)}deg) scale(${scale.toFixed(3)})`;

        if (rawT >= 1) {
          if (!finishedRef.current.has(card.id)) {
            finishedRef.current.add(card.id);
            onDoneRef.current(card.id);
          }
        } else {
          anyPending = true;
        }
      }

      if (anyPending && cardsRef.current.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [cards]);

  if (cards.length === 0) {
    return null;
  }

  return (
    <>
      {cards.map((card) => (
        <div
          key={card.id}
          data-animation-card={card.id}
          className="flight-dev-card"
          style={{
            opacity: 0,
            transform: `translate3d(${card.startPoint.x}px, ${card.startPoint.y}px, 0) translate(-50%, -50%) scale(0.85)`,
          }}
          ref={(el) => {
            if (el) {
              nodeMapRef.current.set(card.id, el);
            } else {
              nodeMapRef.current.delete(card.id);
            }
          }}
        >
          <span className="flight-dev-card-crest">◆</span>
        </div>
      ))}
    </>
  );
}
