import { describe, expect, it } from "vitest";
import { createSeededRng } from "./prng.js";

describe("@catan/engine deterministic PRNG", () => {
  it("produces identical sequences for identical seeds", () => {
    const rngA = createSeededRng("hexia-seed-1");
    const rngB = createSeededRng("hexia-seed-1");

    const seqA = Array.from({ length: 10 }, () => rngA.nextInt(1, 6));
    const seqB = Array.from({ length: 10 }, () => rngB.nextInt(1, 6));
    expect(seqA).toEqual(seqB);
  });

  it("produces distinct sequences for different seeds", () => {
    const rngA = createSeededRng("seed-alpha");
    const rngB = createSeededRng("seed-beta");

    const seqA = Array.from({ length: 8 }, () => rngA.nextInt(1, 1000));
    const seqB = Array.from({ length: 8 }, () => rngB.nextInt(1, 1000));
    expect(seqA).not.toEqual(seqB);
  });
});
