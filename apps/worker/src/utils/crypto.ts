import type { DeterministicRng } from "@catan/engine";

/** Generates a URL-safe random 256-bit session token. */
export function generateSessionToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/** Computes a SHA-256 hex digest of a session token so raw tokens are never stored. */
export async function hashSessionToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (const b of bytes) {
    hex += b.toString(16).padStart(2, "0");
  }
  return hex;
}

/** Normalizes a player name for case-insensitive duplicate detection within a room. */
export function normalizePlayerNameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("es-ES");
}

/**
 * Generates a cryptographically unbiased integer in [1, 6] using rejection sampling.
 */
export function rollCryptoDie(): number {
  const buf = new Uint32Array(1);
  const maxValid = Math.floor(0x100000000 / 6) * 6;
  while (true) {
    crypto.getRandomValues(buf);
    const val = buf[0]!;
    if (val < maxValid) {
      return (val % 6) + 1;
    }
  }
}

/** Generates a cryptographically unbiased pair of 6-sided dice. */
export function rollCryptoDicePair(): readonly [number, number] {
  return [rollCryptoDie(), rollCryptoDie()];
}

/**
 * Unbiased cryptographic RNG compatible with `@catan/engine` `DeterministicRng`.
 */
export function createCryptoRng(): DeterministicRng {
  const buf = new Uint32Array(1);
  return {
    next: () => {
      crypto.getRandomValues(buf);
      return buf[0]! / 4294967296;
    },
    nextInt: (min: number, max: number) => {
      if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
        throw new RangeError(`Invalid integer range [${min}, ${max}]`);
      }
      const span = max - min + 1;
      const maxValid = Math.floor(0x100000000 / span) * span;
      while (true) {
        crypto.getRandomValues(buf);
        const val = buf[0]!;
        if (val < maxValid) {
          return min + (val % span);
        }
      }
    },
  };
}
