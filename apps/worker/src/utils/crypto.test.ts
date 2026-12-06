import { describe, expect, it } from "vitest";
import {
  generateSessionToken,
  hashSessionToken,
  normalizePlayerNameKey,
} from "./crypto.js";

describe("@catan/worker crypto utilities", () => {
  it("generates high-entropy URL-safe session tokens", () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    expect(a.length).toBeGreaterThanOrEqual(40);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(a).not.toBe(b);
  });

  it("hashes tokens deterministically with SHA-256 hex", async () => {
    const token = "example-session-token-123";
    const h1 = await hashSessionToken(token);
    const h2 = await hashSessionToken(token);
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(token);
  });

  it("normalizes player names case-insensitively", () => {
    expect(normalizePlayerNameKey("  Alicia   Pérez ")).toBe("alicia pérez");
    expect(normalizePlayerNameKey("ALICIA PÉREZ")).toBe("alicia pérez");
  });
});
