import { describe, expect, it } from "vitest";
import { analyzeFrames, type FrameInterval } from "./trace-statistics.js";

describe("performance trace statistics", () => {
  it("uses measured foreground intervals and estimates refresh, jank and missed frames", () => {
    const frames: FrameInterval[] = Array.from({ length: 10 }, (_, index) => ({
      timeMs: (index + 1) * 10, intervalMs: 10, foreground: true,
    }));
    frames.push({ timeMs: 130, intervalMs: 30, foreground: true },
      { timeMs: 10130, intervalMs: 10000, foreground: false },
      { timeMs: 10130, intervalMs: 0, foreground: true });
    const result = analyzeFrames(frames);
    expect(result.statistics).toMatchObject({ status: "measured", count: 11, p50Ms: 10, p95Ms: 30, maxMs: 30 });
    expect(result.effectiveRefresh).toEqual({ status: "estimated", hz: 11000 / 130 });
    expect(result.jank).toEqual({ status: "estimated", baselineMs: 10, thresholdMs: 15, count: 1, missedFrames: 2 });
    expect(result.jankEvents).toEqual([{ timeMs: 130, type: "jank", intervalMs: 30, missedFrames: 2 }]);
  });

  it("reports insufficient samples instead of assuming 60 Hz or zero lost frames", () => {
    const sample = { timeMs: 20, intervalMs: 20, foreground: true };
    expect(analyzeFrames([sample]).effectiveRefresh).toEqual({ status: "estimated", hz: 50 });
    expect(analyzeFrames([sample]).jank).toMatchObject({ status: "unavailable", count: null, missedFrames: null });
    const background = analyzeFrames([{ ...sample, foreground: false }]);
    expect(background.statistics).toMatchObject({ status: "unavailable", count: 0, p95Ms: null });
    expect(background.effectiveRefresh).toEqual({ status: "unavailable", hz: null });
  });
});
