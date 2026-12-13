import { generateBoard } from "@catan/engine";
import { BoardStateSchema, type BoardStateDto } from "@catan/protocol";
import { describe, expect, it } from "vitest";
import { reuseBoardGeometry } from "./board-geometry.js";

describe("island identity across validated snapshots", () => {
  for (const layoutId of ["standard_3_4", "extended_5_6"] as const) {
    const original = BoardStateSchema.parse(generateBoard({ layoutId, seed: "shore", mode: "fixed" }));
    const clone = () => BoardStateSchema.parse(original);

    it(`keeps the island but respects robber moves on ${layoutId}`, () => {
      expect(reuseBoardGeometry(original, clone())).toBe(original);
      const next = clone();
      next.robberHexId = next.hexes.find((hex) => hex.terrain === "forest")!.id;
      const moved = reuseBoardGeometry(original, next);
      expect(moved).toEqual(next);
      expect(moved).not.toBe(original);
      expect(moved.hexes).toBe(original.hexes);
      expect(moved.ports).toBe(original.ports);
      expect(reuseBoardGeometry(moved, clone())).toEqual(original);
    });

    it(`invalidates changed maps, tiles and ports even for the same seed on ${layoutId}`, () => {
      const changes: ((board: BoardStateDto) => void)[] = [
        (b) => { b.seed += "-other"; },
        (b) => { b.generationMode = "balanced_random"; },
        (b) => { b.hexes[0]!.visibility = "hidden"; },
        (b) => { b.hexes[0]!.coord.q += 1; },
        (b) => { b.hexes.find((h) => h.numberToken)!.numberToken = null; },
        (b) => { b.hexes.reverse(); },
        (b) => { b.ports.pop(); },
        (b) => { b.ports[0]!.vertices.reverse(); },
        (b) => { b.ports[0]!.kind = b.ports[0]!.kind === "generic" ? "brick" : "generic"; },
      ];
      for (const change of changes) {
        const next = clone();
        change(next);
        expect(reuseBoardGeometry(original, next)).toBe(next);
      }
    });
  }
});
