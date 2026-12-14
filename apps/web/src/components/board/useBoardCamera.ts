import { useCallback, useEffect, useLayoutEffect, useRef, type PointerEvent } from "react";
import type { HexScreenBridge } from "../../animations/animation-types.js";
import type { Point2D } from "../../lib/hex-projection.js";
import {
  endMotion, operationEnd, operationStart, startMotion, traceCamera, traceWheel,
} from "../../diagnostics/performance-trace.js";
import { buildBoardSoftClipMask } from "../../lib/board-mask.js";
import type { Island } from "../../lib/island-projection.js";

interface Camera extends Point2D {
  scale: number;
}
const HOME: Camera = { x: 0, y: 0, scale: 1 };

function zoomAt(camera: Camera, pivot: Point2D, factor: number) {
  const scale = Math.min(4, Math.max(.78, camera.scale * factor));
  const ratio = scale / camera.scale;
  return {
    scale,
    x: pivot.x - (pivot.x - camera.x) * ratio,
    y: pivot.y - (pivot.y - camera.y) * ratio,
  };
}

function midpoint(a: Point2D, b: Point2D) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

const distance = (a: Point2D, b: Point2D) => Math.hypot(a.x - b.x, a.y - b.y);

/** The frame follows the HUD. World coordinates survive resizes and orientation changes. */
export function useBoardCamera(
  boardKey: string,
  { bounds: { width, height, centerX, centerY }, centers }: Island,
  register: ((bridge: HexScreenBridge | null) => void) | undefined,
  traceEnabled: boolean,
) {
  const stage = useRef<HTMLDivElement>(null);
  const fit = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const clip = useRef<SVGRectElement>(null);
  const world = useRef<SVGGElement>(null);
  const camera = useRef(HOME);
  const appliedCamera = useRef(HOME);
  const tracing = useRef(false);
  useLayoutEffect(() => {
    tracing.current = traceEnabled;
    if (traceEnabled) traceCamera(appliedCamera.current);
    return () => {
      if (traceEnabled) traceCamera(null);
      tracing.current = false;
    };
  }, [traceEnabled]);
  const frame = useRef(0);
  const pointers = useRef(new Map<number, Point2D>());
  const moved = useRef(false);
  const viewport = useRef({ x: 0, y: 0, units: 1, frameWidth: 0, frameHeight: 0 });

  useLayoutEffect(() => {
    const node = svg.current!;
    const windowOnMap = fit.current!;
    const measure = () => {
      const timing = tracing.current ? operationStart() : null;
      const area = node.getBoundingClientRect();
      const bounds = windowOnMap.getBoundingClientRect();
      const scale = Math.min(bounds.width / width, bounds.height / height);
      if (scale <= 0) return;
      const x = bounds.left + bounds.width / 2;
      const y = bounds.top + bounds.height / 2;
      const frameWidth = bounds.width / scale;
      const frameHeight = bounds.height / scale;
      const fitStyle = getComputedStyle(windowOnMap);
      const topBleed = Number.parseFloat(fitStyle.getPropertyValue("--board-mask-bleed-top")) || 0;
      const bottomBleed = Number.parseFloat(fitStyle.getPropertyValue("--board-mask-bleed-bottom")) || 0;
      const leftBleed = Number.parseFloat(fitStyle.getPropertyValue("--board-mask-bleed-left")) || 0;
      const rightBleed = Number.parseFloat(fitStyle.getPropertyValue("--board-mask-bleed-right")) || 0;
      const fadeHorizontal = fitStyle.getPropertyValue("--board-mask-x").trim() === "1";
      const mask = buildBoardSoftClipMask({
        areaWidth: area.width,
        areaHeight: area.height,
        leftEdge: bounds.left - area.left,
        rightEdge: bounds.right - area.left,
        topEdge: bounds.top - area.top,
        bottomEdge: bounds.bottom - area.top,
        leftBleed,
        rightBleed,
        topBleed,
        bottomBleed,
        fadeHorizontal,
      });
      // Only clip the island. The sea stays continuous behind the controls,
      // and the full SVG remains a gesture surface outside the visible coast.
      const rect = clip.current!;
      const clipLeftBleed = mask?.leftBleed ?? 0;
      const clipRightBleed = mask?.rightBleed ?? 0;
      const clipTopBleed = mask?.topBleed ?? 0;
      const clipBottomBleed = mask?.bottomBleed ?? 0;
      rect.setAttribute("x", String(-(bounds.width / 2 + clipLeftBleed) / scale));
      rect.setAttribute("y", String(-(bounds.height / 2 + clipTopBleed) / scale));
      rect.setAttribute("width", String((bounds.width + clipLeftBleed + clipRightBleed) / scale));
      rect.setAttribute("height", String((bounds.height + clipTopBleed + clipBottomBleed) / scale));
      if (mask) {
        node.style.setProperty("--board-soft-mask", mask.maskImage);
      } else {
        node.style.removeProperty("--board-soft-mask");
      }
      viewport.current = { x, y, units: 1 / scale, frameWidth, frameHeight };
      node.setAttribute("viewBox", [
        (area.left - x) / scale, (area.top - y) / scale, area.width / scale, area.height / scale,
      ].join(" "));
      operationEnd("viewport-fit", timing);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(windowOnMap);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [width, height]);

  const draw = useCallback(() => {
    const timing = tracing.current ? operationStart() : null;
    frame.current = 0;
    const { x, y, scale } = camera.current;
    const tx = (x - centerX * scale).toFixed(2);
    const ty = (y - centerY * scale).toFixed(2);
    world.current?.setAttribute("transform", `translate(${tx}, ${ty}) scale(${scale.toFixed(4)})`);
    stage.current?.setAttribute("data-zoom-percent", String(Math.round(scale * 100)));
    stage.current?.toggleAttribute("data-panned", scale !== 1 || x !== 0 || y !== 0);
    operationEnd("camera-transform", timing);
    appliedCamera.current = camera.current;
    if (tracing.current) traceCamera(appliedCamera.current);
  }, [centerX, centerY]);

  const setCamera = useCallback((next: Camera) => {
    // Keep at least part of the island within reach, even after a very long pan.
    const limit = (size: number, value: number) => {
      const extent = size * (.18 + .4 * next.scale);
      return Math.max(-extent, Math.min(extent, value));
    };
    camera.current = { x: limit(width, next.x), y: limit(height, next.y), scale: next.scale };
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }, [draw, width, height]);

  const resetCamera = useCallback(() => {
    pointers.current.clear();
    moved.current = false;
    camera.current = HOME;
    cancelAnimationFrame(frame.current);
    draw();
  }, [draw]);

  useLayoutEffect(() => {
    resetCamera();
    return () => cancelAnimationFrame(frame.current);
  }, [boardKey, resetCamera]);

  function recenter() {
    if (traceEnabled) {
      if (camera.current.x || camera.current.y) startMotion("pan", "recenter");
      if (camera.current.scale !== 1) startMotion("zoom", "recenter");
      endMotion("pan", "drag");
      endMotion("pan", "pinch");
      endMotion("zoom", "pinch");
    }
    resetCamera();
    if (traceEnabled) {
      endMotion("pan", "recenter");
      endMotion("zoom", "recenter");
    }
  }

  useEffect(() => {
    if (!register) return;
    register({
      hexToScreen: (id) => {
        const center = centers.get(id);
        const matrix = world.current?.getScreenCTM();
        return center && matrix ? new DOMPoint(center.x, center.y).matrixTransform(matrix) : null;
      },
    });
    return () => register(null);
  }, [register, centers]);

  function toWorld(point: Point2D) {
    const { x, y, units } = viewport.current;
    return { x: (point.x - x) * units, y: (point.y - y) * units };
  }

  useEffect(() => {
    const node = svg.current!;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      if (!event.deltaY) return;
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
      const factor = Math.exp(-Math.max(-200, Math.min(200, pixels)) * .0016);
      if (traceEnabled) traceWheel();
      setCamera(zoomAt(camera.current, toWorld({ x: event.clientX, y: event.clientY }), factor));
    }
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, [setCamera, traceEnabled]);

  // Arrow keys may focus a legal position beyond the visible coast after zoom.
  // Shift only the distance needed to show the focus ring. Never follow a tap.
  function reveal(target: EventTarget | null) {
    if (pointers.current.size || !(target instanceof SVGCircleElement) ||
      !target.matches("[data-play-target]:focus-visible")) return;
    const { frameWidth, frameHeight } = viewport.current;
    const { x, y, scale } = camera.current;
    const offset = (center: number, span: number) => {
      const room = Math.max(0, span / 2 - (target.r.baseVal.value + 3) * scale);
      return Math.max(-room, Math.min(room, center)) - center;
    };
    const dx = offset((target.cx.baseVal.value - centerX) * scale + x, frameWidth);
    const dy = offset((target.cy.baseVal.value - centerY) * scale + y, frameHeight);
    if (dx || dy) {
      if (traceEnabled) startMotion("pan", "focus");
      setCamera({ x: x + dx, y: y + dy, scale });
      if (traceEnabled) endMotion("pan", "focus");
    }
  }

  function pointerDown(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return;
    const active = pointers.current;
    if (active.size >= 2) return;
    moved.current = active.size > 0;
    active.set(event.pointerId, { x: event.clientX, y: event.clientY });
    // Preserve the actual hit target for a click while listening outside its bounds during a drag.
    if (event.target instanceof Element) event.target.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent<SVGSVGElement>) {
    const active = pointers.current;
    const previous = active.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    if (!moved.current && distance(next, previous) <= 5) return;
    moved.current = true;
    const other = [...active.values()].find((point) => point !== previous);
    const pivot = toWorld(other ? midpoint(previous, other) : previous);
    const destination = toWorld(other ? midpoint(next, other) : next);
    const cameraNow = other && distance(previous, other) > 2
      ? zoomAt(camera.current, pivot, distance(next, other) / distance(previous, other))
      : camera.current;
    if (traceEnabled) {
      if (destination.x !== pivot.x || destination.y !== pivot.y) startMotion("pan", other ? "pinch" : "drag");
      if (cameraNow.scale !== camera.current.scale) startMotion("zoom", "pinch");
    }
    active.set(event.pointerId, next);
    setCamera({
      x: cameraNow.x + destination.x - pivot.x,
      y: cameraNow.y + destination.y - pivot.y,
      scale: cameraNow.scale,
    });
  }

  function pointerEnd(event: PointerEvent<SVGSVGElement>) {
    if (!pointers.current.delete(event.pointerId) || !traceEnabled) return;
    endMotion("pan", "pinch");
    endMotion("zoom", "pinch");
    if (!pointers.current.size) endMotion("pan", "drag");
  }

  return {
    stage, fit, clip, world, svg, moved, recenter,
    reveal,
    zoom: (factor: number) => {
      const next = zoomAt(camera.current, HOME, factor);
      if (traceEnabled && next.scale !== camera.current.scale) startMotion("zoom", "keyboard");
      setCamera(next);
      if (traceEnabled) endMotion("zoom", "keyboard");
      reveal(document.activeElement);
    },
    gestures: {
      onPointerDown: pointerDown, onPointerMove: pointerMove,
      onPointerUp: pointerEnd, onPointerCancel: pointerEnd, onLostPointerCapture: pointerEnd,
      onDoubleClick: recenter,
    },
  };
}
