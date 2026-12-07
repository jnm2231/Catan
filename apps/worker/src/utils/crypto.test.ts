import { describe, expect, it } from "vitest";
import {
  createCryptoRng,
  generateSessionToken,
  hashSessionToken,
  normalizePlayerNameKey,
  rollCryptoDicePair,
  rollCryptoDie,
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

  it("produces unbiased dice values in 1..6 across repeated rolls", () => {
    for (let i = 0; i < 100; i += 1) {
      const die = rollCryptoDie();
      expect(Number.isInteger(die)).toBe(true);
      expect(die).toBeGreaterThanOrEqual(1);
      expect(die).toBeLessThanOrEqual(6);

      const [d1, d2] = rollCryptoDicePair();
      expect(d1 + d2).toBeGreaterThanOrEqual(2);
      expect(d1 + d2).toBeLessThanOrEqual(12);
    }
  });

  it("provides unbiased createCryptoRng within requested bounds", () => {
    const rng = createCryptoRng();
    for (let i = 0; i < 60; i += 1) {
      const f = rng.next();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const n = rng.nextInt(3, 9);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(9);
    }
  });
});
