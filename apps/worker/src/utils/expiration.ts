const DEFAULT_LOBBY_TTL_MINUTES = 120;
const MIN_LOBBY_TTL_MINUTES = 15;
const MAX_LOBBY_TTL_MINUTES = 1440;

/**
 * Parses LOBBY_TTL_MINUTES safely, clamping between 15 minutes and 24 hours.
 */
export function parseLobbyTtlMs(rawMinutes?: string): number {
  if (!rawMinutes) {
    return DEFAULT_LOBBY_TTL_MINUTES * 60_000;
  }
  const parsed = Number.parseInt(rawMinutes.trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_LOBBY_TTL_MINUTES * 60_000;
  }
  const clamped = Math.min(
    MAX_LOBBY_TTL_MINUTES,
    Math.max(MIN_LOBBY_TTL_MINUTES, parsed),
  );
  return clamped * 60_000;
}

export function computeExpiresAt(
  nowMs: number,
  ttlMs: number,
): { expiresMs: number; expiresIso: string } {
  const expiresMs = nowMs + ttlMs;
  return {
    expiresMs,
    expiresIso: new Date(expiresMs).toISOString(),
  };
}

export function isExpiredIso(expiresIso: string, nowMs: number): boolean {
  const parsedMs = Date.parse(expiresIso);
  if (Number.isNaN(parsedMs)) {
    return true;
  }
  return parsedMs <= nowMs;
}
