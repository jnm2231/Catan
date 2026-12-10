import { memo, useEffect, useRef } from "react";
import { ResourceIcon } from "../components/icons/GameIcons.js";
import type { Point2D } from "../lib/hex-projection.js";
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

interface FlightGeometry {
  readonly hoverPoint: Point2D;
  readonly ctrl: Point2D;
}

interface CachedStyle {
  opacity: string;
  transform: string;
}

function writeStyleIfChanged(
  el: HTMLDivElement,
  cache: Map<string, CachedStyle>,
  flightId: string,
  opacity: string,
  transform: string,
) {
  const prev = cache.get(flightId);
  if (!prev) {
    el.style.opacity = opacity;
    el.style.transform = transform;
    cache.set(flightId, { opacity, transform });
    return;
  }
  if (prev.opacity !== opacity) {
    el.style.opacity = opacity;
    prev.opacity = opacity;
  }
  if (prev.transform !== transform) {
    el.style.transform = transform;
    prev.transform = transform;
  }
}

/**
 * Renders produced resource medallions that appear and pause clearly over their
 * source hex before curving smoothly into the recipient's inventory.
 */
export const ResourceFlightAnimation = memo(function ResourceFlightAnimation({
  flights,
  onArrive,
  onDone,
}: ResourceFlightAnimationProps) {
  const nodeMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const arrivedIdsRef = useRef<Set<string>>(new Set());
  const geomMapRef = useRef<Map<string, FlightGeometry>>(new Map());
  const styleCacheRef = useRef<Map<string, CachedStyle>>(new Map());
  const flightsRef = useRef(flights);
  const onArriveRef = useRef(onArrive);
  const onDoneRef = useRef(onDone);

  flightsRef.current = flights;
  onArriveRef.current = onArrive;
  onDoneRef.current = onDone;

  useEffect(() => {
    if (flights.length === 0) {
      arrivedIdsRef.current.clear();
      geomMapRef.current.clear();
      styleCacheRef.current.clear();
      return;
    }

    const activeIds = new Set<string>();
    for (const flight of flights) {
      activeIds.add(flight.id);
      if (!geomMapRef.current.has(flight.id)) {
        const hoverPoint: Point2D = {
          x: flight.startPoint.x + flight.hoverOffsetX,
          y: flight.startPoint.y + flight.hoverOffsetY,
        };
        const ctrl = computeArcControlPoint(
          hoverPoint,
          flight.endPoint,
          flight.curveOffsetPx,
          flight.arcDownward ?? false,
        );
        geomMapRef.current.set(flight.id, { hoverPoint, ctrl });
      }
    }
    for (const key of geomMapRef.current.keys()) {
      if (!activeIds.has(key)) {
        geomMapRef.current.delete(key);
        styleCacheRef.current.delete(key);
      }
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
          const transform = `translate3d(${flight.startPoint.x.toFixed(1)}px, ${flight.startPoint.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(0.45)`;
          writeStyleIfChanged(
            el,
            styleCacheRef.current,
            flight.id,
            "0",
            transform,
          );
          anyPending = true;
          continue;
        }

        const geom = geomMapRef.current.get(flight.id);
        const hoverPoint = geom?.hoverPoint ?? {
          x: flight.startPoint.x + flight.hoverOffsetX,
          y: flight.startPoint.y + flight.hoverOffsetY,
        };

        // Stage 1: Pop up & linger over origin so player clearly sees what emerged where
        if (elapsed < flight.holdMs) {
          const popT = Math.min(
            1,
            elapsed / Math.min(170, Math.max(1, flight.holdMs)),
          );
          const easePop = 1 - Math.pow(1 - popT, 3);
          const posX = flight.startPoint.x + flight.hoverOffsetX * easePop;
          const posY = flight.startPoint.y + flight.hoverOffsetY * easePop;
          const scale = 0.5 + 0.64 * easePop;
          const opacity = Math.min(1, easePop * 1.15).toFixed(3);
          const transform = `translate3d(${posX.toFixed(1)}px, ${posY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
          writeStyleIfChanged(
            el,
            styleCacheRef.current,
            flight.id,
            opacity,
            transform,
          );
          anyPending = true;
          continue;
        }

        // Stage 2: Smooth Bezier curve from hoverPoint to destination inventory
        const flightElapsed = elapsed - flight.holdMs;
        const rawT = Math.min(
          1,
          flightElapsed / Math.max(1, flight.durationMs),
        );
        const eased = easeInOutCubic(rawT);
        const ctrl =
          geom?.ctrl ??
          computeArcControlPoint(
            hoverPoint,
            flight.endPoint,
            flight.curveOffsetPx,
            flight.arcDownward ?? false,
          );
        const pos = evalQuadraticBezier(
          hoverPoint,
          ctrl,
          flight.endPoint,
          eased,
        );

        let scale = 1.06 + Math.sin(rawT * Math.PI) * 0.14;
        let opacity = 1;
        if (rawT > 0.84) {
          const tail = (rawT - 0.84) / 0.16;
          scale = Math.max(0.5, scale - tail * 0.56);
          opacity = Math.max(0, 1 - tail * 0.88);
        }

        const transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
        writeStyleIfChanged(
          el,
          styleCacheRef.current,
          flight.id,
          opacity.toFixed(3),
          transform,
        );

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
  }, [flights.length, flights]);

  if (flights.length === 0) {
    return null;
  }

  return (
    <>
      {flights.map((flight) => (
        <div
          key={flight.id}
          data-animation-flight={flight.resource ?? "mystery"}
          className="flight-resource-token"
          style={{
            opacity: 0,
            transform: `translate3d(${flight.startPoint.x}px, ${flight.startPoint.y}px, 0) translate(-50%, -50%) scale(0.45)`,
          }}
          ref={(el) => {
            if (el) {
              nodeMapRef.current.set(flight.id, el);
            } else {
              nodeMapRef.current.delete(flight.id);
              styleCacheRef.current.delete(flight.id);
            }
          }}
        >
          {flight.resource ? (
            <div className={`flight-resource-medallion res-${flight.resource}`}>
              <ResourceIcon kind={flight.resource} size={32} />
            </div>
          ) : (
            <div className="flight-resource-medallion res-mystery">
              <span className="mystery-card-glyph">?</span>
            </div>
          )}
        </div>
      ))}
    </>
  );
});
