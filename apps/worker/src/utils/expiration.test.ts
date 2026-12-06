import { describe, expect, it } from "vitest";
import {
  computeExpiresAt,
  isExpiredIso,
  parseLobbyTtlMs,
} from "./expiration.js";

describe("@catan/worker expiration utilities", () => {
  it("parses and clamps LOBBY_TTL_MINUTES safely", () => {
    expect(parseLobbyTtlMs(undefined)).toBe(120 * 60_000);
    expect(parseLobbyTtlMs("invalid")).toBe(120 * 60_000);
    expect(parseLobbyTtlMs("5")).toBe(15 * 60_000);
    expect(parseLobbyTtlMs("90")).toBe(90 * 60_000);
    expect(parseLobbyTtlMs("5000")).toBe(1440 * 60_000);
  });

  it("computes and evaluates ISO expiration timestamps", () => {
    const now = Date.UTC(2026, 11, 6, 22, 0, 0);
    const { expiresMs, expiresIso } = computeExpiresAt(now, 60_000);
    expect(expiresMs).toBe(now + 60_000);
    expect(isExpiredIso(expiresIso, now)).toBe(false);
    expect(isExpiredIso(expiresIso, now + 60_000)).toBe(true);
    expect(isExpiredIso("not-a-date", now)).toBe(true);
  });
});
