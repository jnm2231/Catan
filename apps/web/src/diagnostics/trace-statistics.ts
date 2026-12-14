export interface FrameInterval {
  timeMs: number;
  intervalMs: number;
  foreground: boolean;
}

function percentile(sorted: number[], fraction: number) {
  return sorted[Math.ceil(sorted.length * fraction) - 1] ?? null;
}

export function analyzeFrames(frames: readonly FrameInterval[]) {
  const usable = frames.filter((frame) => frame.foreground && frame.intervalMs > 0);
  const sorted = usable.map((frame) => frame.intervalMs).sort((a, b) => a - b);
  const sum = sorted.reduce((total, interval) => total + interval, 0);
  const baseline = sorted.length >= 10 ? percentile(sorted, .2) : null;
  const jank = baseline === null ? null : usable.filter((frame) => frame.intervalMs >= 1.5 * baseline)
    .map(({ timeMs, intervalMs }) => ({
      timeMs, type: "jank" as const, intervalMs, missedFrames: Math.max(1, Math.round(intervalMs / baseline) - 1),
    }));
  return {
    statistics: {
      status: sorted.length ? "measured" as const : "unavailable" as const,
      count: sorted.length,
      meanMs: sum ? sum / sorted.length : null,
      minMs: sorted[0] ?? null,
      maxMs: sorted.at(-1) ?? null,
      p50Ms: percentile(sorted, .5),
      p90Ms: percentile(sorted, .9),
      p95Ms: percentile(sorted, .95),
      p99Ms: percentile(sorted, .99),
    },
    effectiveRefresh: {
      status: sum ? "estimated" as const : "unavailable" as const,
      hz: sum ? 1000 * sorted.length / sum : null,
    },
    jank: {
      status: jank ? "estimated" as const : "unavailable" as const,
      baselineMs: baseline,
      thresholdMs: baseline === null ? null : 1.5 * baseline,
      count: jank?.length ?? null,
      missedFrames: jank?.reduce((total, frame) => total + frame.missedFrames, 0) ?? null,
    },
    jankEvents: jank ?? [],
  };
}
