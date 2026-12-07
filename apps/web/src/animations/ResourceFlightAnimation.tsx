import { useEffect, useRef } from "react";
import { ResourceIcon } from "../components/icons/GameIcons.js";
import type { ActiveResourceFlight } from "./animation-types.js";
import {
  computeArcControlPoint,
  easeInOutCubic,
  evalQuadraticBezier,
} from "./animation-utils.js";

interface ResourceFlightAnimationProps {
  flights: readonly ActiveResourceFlight[];
  onArrive: (flight: ActiveResourceFlight) => void;
  onDone: (flightId: string) => void;
}

/**
 * Renders flying ResourceIcon tokens on a GPU-composited fixed overlay using an
 * on-demand requestAnimationFrame loop (active ONLY while flights exist).
 */
export function ResourceFlightAnimation({
  flights,
  onArrive,
  onDone,
}: ResourceFlightAnimationProps) {
  const nodeMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const arrivedIdsRef = useRef<Set<string>>(new Set());
  const flightsRef = useRef(flights);
  const onArriveRef = useRef(onArrive);
  const onDoneRef = useRef(onDone);

  flightsRef.current = flights;
  onArriveRef.current = onArrive;
  onDoneRef.current = onDone;

  useEffect(() => {
    if (flights.length === 0) {
      arrivedIdsRef.current.clear();
      return;
    }

    let rafId = 0;

    const tick = (now: number) => {
      const currentFlights = flightsRef.current;
      let anyPending = false;

      for (const flight of currentFlights) {
        const el = nodeMapRef.current.get(flight.id);
        if (!el) {
          anyPending = true;
          continue;
        }

        const elapsed = now - flight.startedAt - flight.delayMs;
        if (elapsed < 0) {
          // Subtle rise anticipation on the source tile during stagger delay
          el.style.opacity = elapsed > -80 ? "0.7" : "0";
          el.style.transform = `translate3d(${flight.startPoint.x.toFixed(1)}px, ${(flight.startPoint.y - 6).toFixed(1)}px, 0) translate(-50%, -50%) scale(0.75)`;
          anyPending = true;
          continue;
        }

        const rawT = Math.min(1, elapsed / Math.max(1, flight.durationMs));
        const eased = easeInOutCubic(rawT);
        const ctrl = computeArcControlPoint(
          flight.startPoint,
          flight.endPoint,
          flight.curveOffsetPx,
        );
        const pos = evalQuadraticBezier(
          flight.startPoint,
          ctrl,
          flight.endPoint,
          eased,
        );

        let scale = 0.85 + Math.sin(rawT * Math.PI) * 0.28;
        let opacity = 1;
        if (rawT > 0.82) {
          const tail = (rawT - 0.82) / 0.18;
          scale = Math.max(0.52, scale - tail * 0.42);
          opacity = Math.max(0, 1 - tail * 0.85);
        }

        el.style.opacity = opacity.toFixed(3);
        el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;

        if (rawT >= 1) {
          if (!arrivedIdsRef.current.has(flight.id)) {
            arrivedIdsRef.current.add(flight.id);
            onArriveRef.current(flight);
            onDoneRef.current(flight.id);
          }
        } else {
          anyPending = true;
        }
      }

      if (anyPending && flightsRef.current.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [flights.length]);

  if (flights.length === 0) {
    return null;
  }

  return (
    <>
      {flights.map((flight) => (
        <div
          key={flight.id}
          data-animation-flight={flight.resource}
          className="flight-resource-token"
          style={{
            opacity: 0,
            transform: `translate3d(${flight.startPoint.x}px, ${flight.startPoint.y}px, 0) translate(-50%, -50%) scale(0.75)`,
          }}
          ref={(el) => {
            if (el) {
              nodeMapRef.current.set(flight.id, el);
            } else {
              nodeMapRef.current.delete(flight.id);
            }
          }}
        >
          <ResourceIcon kind={flight.resource} size={30} />
        </div>
      ))}
    </>
  );
}
