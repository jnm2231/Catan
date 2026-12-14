import type { GameActionDto, PlayerViewDto } from "@catan/protocol";
import { analyzeFrames, type FrameInterval } from "./trace-statistics.js";

declare const __HEXIA_BUILD__: { version: string; commit: string | null; dirty: boolean | null };

const FRAME_LIMIT = 120_000;
const EVENT_LIMIT = 20_000;
const WHEEL_IDLE_MS = 150;

interface Camera { x: number; y: number; scale: number }
type Motion = "pan" | "zoom";
type Source = "drag" | "pinch" | "wheel" | "keyboard" | "recenter" | "focus";
type Component = "HexBoard" | "TokensLayer" | "PiecesLayer";
type Operation = "camera-transform" | "viewport-fit";
type EndReason = "manual" | "duration" | "frame-limit" | "preview-ended";

type TraceEvent = { timeMs: number } & (
  | { type: "visibility"; state: DocumentVisibilityState }
  | { type: "panel"; visible: boolean }
  | { type: "viewport"; width: number; height: number; devicePixelRatio: number }
  | { type: "camera"; position: Camera }
  | { type: "motion"; motion: Motion; source: Source; phase: "start" | "end"; boundary: "input" | "capture-end" }
  | { type: "game"; revision: number; phase: PlayerViewDto["phase"]; turn: number;
      setupStep: PlayerViewDto["setupSubStep"]; eventTypes: PlayerViewDto["events"][number]["type"][] }
  | { type: "game-action"; actionType: GameActionDto["type"] }
  | { type: "connection"; state: "connected" | "disconnected" }
  | { type: "long-task"; durationMs: number }
  | { type: "operation"; operation: Operation; durationMs: number }
  | { type: "component-commit"; component: Component }
);

interface Capture {
  start: number;
  durationMs: number | null;
  advanced: boolean;
  environment: ReturnType<typeof environment>;
  frameTimes: Float64Array;
  frameEpochs: Uint32Array;
  frameCount: number;
  epoch: number;
  visible: boolean;
  panelVisible: boolean;
  events: TraceEvent[];
  droppedEvents: number;
  observer: PerformanceObserver | null;
  frameId: number;
  timeoutId: number;
  wheelId: number;
  motions: Map<Motion, Source>;
  detach: (() => void) | null;
}

let active: Capture | null = null;
let completed: { capture: Capture; end: number; reason: EndReason } | null = null;
let camera: Camera | null = null;
const listeners = new Set<() => void>();

export function subscribeTrace(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function traceStatus() {
  return active ? "recording" : completed?.reason ?? "idle";
}

function notify() {
  listeners.forEach((listener) => listener());
}

function viewport() {
  return { width: window.innerWidth, height: window.innerHeight, devicePixelRatio: window.devicePixelRatio };
}

function environment() {
  const ua = navigator.userAgent;
  const browser = ua.match(/(Edg(?:A|iOS)?|OPR|SamsungBrowser|Firefox|FxiOS|Chrome|CriOS|Version)\/(\d+)/g)?.at(-1)?.split("/");
  const system = /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "iOS/iPadOS" :
    /Windows/.test(ua) ? "Windows" : /CrOS/.test(ua) ? "ChromeOS" :
    /Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : null;
  const name = browser?.[0];
  return {
    browser: name ? {
      status: "estimated" as const,
      family: name === "Version" ? "Safari" : name === "CriOS" ? "Chrome" :
        name === "FxiOS" ? "Firefox" : name.startsWith("Edg") ? "Edge" : name === "OPR" ? "Opera" : name,
      major: Number(browser?.[1]),
    } : { status: "unavailable" as const, family: null, major: null },
    os: { status: system ? "estimated" as const : "unavailable" as const, family: system },
    viewport: { status: "measured" as const, ...viewport() },
  };
}

function append(capture: Capture, event: TraceEvent) {
  if (capture.events.length < EVENT_LIMIT) capture.events.push(event);
  else capture.droppedEvents++;
}

function now(capture: Capture) {
  return performance.now() - capture.start;
}

function visibilityChanged() {
  if (!active) return;
  const state = document.visibilityState;
  const visible = state === "visible";
  if (visible !== active.visible) {
    active.visible = visible;
    active.epoch++;
  }
  append(active, { type: "visibility", timeMs: now(active), state });
}

function viewportChanged() {
  if (active) append(active, { type: "viewport", timeMs: now(active), ...viewport() });
}

export function tracePanel(visible: boolean) {
  if (!active || active.panelVisible === visible) return;
  active.panelVisible = visible;
  append(active, { type: "panel", timeMs: now(active), visible });
}

export function traceGame(view: PlayerViewDto, previous: PlayerViewDto | null) {
  if (!active || previous?.revision === view.revision) return;
  const eventTypes = previous
    ? view.events.filter((event) => event.revision > previous.revision).map((event) => event.type) : [];
  append(active, { type: "game", timeMs: now(active), revision: view.revision,
    phase: view.phase, turn: view.turnNumber, setupStep: view.setupSubStep, eventTypes });
}

export function traceGameAction(actionType: GameActionDto["type"]) {
  if (active) append(active, { type: "game-action", timeMs: now(active), actionType });
}

export function traceConnection(connected: boolean) {
  if (active) append(active, { type: "connection", timeMs: now(active),
    state: connected ? "connected" : "disconnected" });
}

export function traceCamera(position: Camera | null) {
  const previous = camera;
  camera = position;
  if (!active || !position ||
    (previous?.x === position.x && previous.y === position.y && previous.scale === position.scale)) return;
  append(active, { type: "camera", timeMs: now(active), position });
}

export function endMotion(motion: Motion, source: Source) {
  if (!active || active.motions.get(motion) !== source) return;
  active.motions.delete(motion);
  append(active, { type: "motion", timeMs: now(active), motion, source, phase: "end", boundary: "input" });
}

export function startMotion(motion: Motion, source: Source) {
  if (!active) return;
  const previous = active.motions.get(motion);
  if (previous === source) return;
  if (previous) endMotion(motion, previous);
  active.motions.set(motion, source);
  append(active, { type: "motion", timeMs: now(active), motion, source, phase: "start", boundary: "input" });
}

export function traceWheel() {
  if (!active) return;
  startMotion("zoom", "wheel");
  window.clearTimeout(active.wheelId);
  active.wheelId = window.setTimeout(() => endMotion("zoom", "wheel"), WHEEL_IDLE_MS);
}

export function operationStart() {
  return active?.advanced ? performance.now() : null;
}

export function operationEnd(operation: Operation, start: number | null) {
  if (active && start !== null) append(active, {
    type: "operation", timeMs: start - active.start, operation, durationMs: performance.now() - start,
  });
}

export function traceComponentCommit(component: Component) {
  if (active?.advanced) append(active, { type: "component-commit", timeMs: now(active), component });
}

function recordLongTasks(capture: Capture, entries: PerformanceEntry[], end: number) {
  for (const { startTime, duration } of entries) {
    if (startTime >= capture.start && startTime + duration <= end) {
      append(capture, { type: "long-task", timeMs: startTime - capture.start, durationMs: duration });
    }
  }
}

export function startTrace(durationMs: number | null, advanced: boolean, observeGame: () => () => void) {
  if (active) return;
  completed = null;
  const capture: Capture = {
    durationMs, advanced, environment: environment(),
    frameTimes: new Float64Array(FRAME_LIMIT), frameEpochs: new Uint32Array(FRAME_LIMIT),
    frameCount: 0, epoch: 0, visible: document.visibilityState === "visible", panelVisible: true,
    events: [], droppedEvents: 0, observer: null, frameId: 0, timeoutId: 0, wheelId: 0,
    motions: new Map(), detach: null, start: performance.now(),
  };
  active = capture;
  append(capture, { type: "visibility", timeMs: 0, state: document.visibilityState });
  append(capture, { type: "panel", timeMs: 0, visible: true });
  if (camera) append(capture, { type: "camera", timeMs: 0, position: camera });
  capture.detach = observeGame();
  document.addEventListener("visibilitychange", visibilityChanged);
  window.addEventListener("resize", viewportChanged);
  if (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask")) {
    const observer = new PerformanceObserver((list) => {
      if (active === capture) recordLongTasks(capture, list.getEntries(), performance.now());
    });
    try {
      observer.observe({ entryTypes: ["longtask"] });
      capture.observer = observer;
    } catch {
      observer.disconnect();
    }
  }
  function frame(time: number) {
    if (time >= capture.start) {
      capture.frameTimes[capture.frameCount] = time - capture.start;
      capture.frameEpochs[capture.frameCount++] = capture.epoch * 2 + Number(capture.visible);
      if (capture.frameCount === FRAME_LIMIT) {
        stopTrace("frame-limit");
        return;
      }
    }
    capture.frameId = requestAnimationFrame(frame);
  }
  capture.frameId = requestAnimationFrame(frame);
  if (durationMs !== null) capture.timeoutId = window.setTimeout(() => stopTrace("duration"), durationMs);
  notify();
}

export function stopTrace(reason: EndReason = "manual") {
  if (!active) return;
  const capture = active;
  const end = performance.now();
  active = null;
  cancelAnimationFrame(capture.frameId);
  window.clearTimeout(capture.timeoutId);
  window.clearTimeout(capture.wheelId);
  document.removeEventListener("visibilitychange", visibilityChanged);
  window.removeEventListener("resize", viewportChanged);
  capture.detach?.();
  capture.detach = null;
  for (const [motion, source] of capture.motions) {
    append(capture, { type: "motion", timeMs: end - capture.start, motion, source, phase: "end", boundary: "capture-end" });
  }
  if (capture.observer) {
    recordLongTasks(capture, capture.observer.takeRecords(), end);
    capture.observer.disconnect();
  }
  completed = { capture, end, reason };
  notify();
}

function exportTrace({ capture, end, reason }: NonNullable<typeof completed>) {
  const frames: FrameInterval[] = [];
  for (let index = 1; index < capture.frameCount; index++) {
    const timeMs = capture.frameTimes[index]!;
    const epoch = capture.frameEpochs[index]!;
    frames.push({
      timeMs, intervalMs: timeMs - capture.frameTimes[index - 1]!,
      foreground: epoch % 2 === 1 && epoch === capture.frameEpochs[index - 1],
    });
  }
  const { statistics, effectiveRefresh, jank, jankEvents } = analyzeFrames(frames);
  const componentCommits = { HexBoard: 0, TokensLayer: 0, PiecesLayer: 0 };
  if (capture.advanced) {
    for (const event of capture.events) {
      if (event.type === "component-commit") componentCommits[event.component]++;
    }
  }
  return {
    schemaVersion: 1,
    hexia: typeof __HEXIA_BUILD__ === "undefined" ? null : __HEXIA_BUILD__,
    capture: {
      clock: { unit: "ms", origin: "capture-start", monotonic: true },
      durationMs: end - capture.start,
      requestedDurationMs: capture.durationMs,
      startedAt: new Date(performance.timeOrigin + capture.start).toISOString(),
      endedAt: new Date(performance.timeOrigin + end).toISOString(),
      endReason: reason,
      limits: { frames: FRAME_LIMIT, events: EVENT_LIMIT },
      droppedEvents: capture.droppedEvents,
    },
    environment: capture.environment,
    raf: {
      status: capture.frameCount ? "measured" : "unavailable",
      firstTimestampMs: capture.frameCount ? capture.frameTimes[0] : null,
      frames,
      statistics,
    },
    effectiveRefresh,
    jank,
    longTasks: { status: capture.observer ? "measured" : "unavailable" },
    advanced: {
      status: capture.advanced ? "measured" : "unavailable",
      reason: capture.advanced ? null : "disabled",
      componentCommits: capture.advanced ? componentCommits : null,
    },
    timeline: [...capture.events, ...jankEvents].sort((a, b) => a.timeMs - b.timeMs),
  };
}

export function downloadTrace() {
  if (!completed) return;
  const trace = exportTrace(completed);
  const filename = "hexia-trace-" + trace.capture.startedAt.replace(/[:.]/g, "-") + ".json";
  const url = URL.createObjectURL(new Blob([JSON.stringify(trace)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
