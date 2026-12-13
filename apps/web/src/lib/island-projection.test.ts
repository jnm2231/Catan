import { generateBoard } from "@catan/engine";
import { describe, expect, it } from "vitest";
import { contour, projectIsland } from "./island-projection.js";
import { getHexCornerPoints, HEX_SIZE } from "./hex-projection.js";

describe("Costa Serena", () => {
  it("keeps a fixed distance on both winding orders of the coast", () => {
    const hex = getHexCornerPoints({ x: 0, y: 0 });
    for (const ring of [hex, [...hex].reverse()]) {
      const curve = contour(ring, 20);
      for (const p of curve) expect(Math.hypot(p.x, p.y)).toBeCloseTo(HEX_SIZE + 40 / Math.sqrt(3));
    }
  });

  for (const layoutId of ["standard_3_4", "extended_5_6"] as const) {
    it(`keeps every port connected, spaced and visible at phone scale in ${layoutId}`, () => {
      for (const mode of ["fixed", "classic_random", "balanced_random"] as const) {
        const board = generateBoard({ layoutId, seed: "shore", mode });
        const island = projectIsland(board.hexes, board.ports);
        const xs = [...island.vertices.values()].map(({ x }) => x - island.bounds.centerX);
        expect(Math.max(...xs)).toBeCloseTo(-Math.min(...xs));
        expect(island.curves.length).toBe(6);
        for (const path of island.curves) {
          expect(path).toMatch(/^M.*Z$/);
          expect(path).not.toContain("NaN");
        }
        for (const port of island.harbours) {
          expect(Math.abs(port.center.x - island.bounds.centerX) + .59 * port.width).toBeLessThan(island.bounds.width / 2);
          expect(Math.abs(port.center.y - island.bounds.centerY) + 16).toBeLessThan(island.bounds.height / 2);
          expect(island.topology.edgeToVertices[port.edgeId]).toEqual(port.vertices);
          for (const other of island.harbours.filter((p) => p !== port)) {
            const dx = Math.abs(other.center.x - port.center.x);
            const dy = Math.abs(other.center.y - port.center.y);
            expect(dx > .59 * (port.width + other.width) || dy > 31).toBe(true);
          }
        }
      }
    });
  }
});
