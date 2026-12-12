import { describe, expect, it } from "vitest";
import { buildBoardTopology } from "@catan/geometry";
import { generateBoard } from "./generator.js";
import { EXTENDED_5_6_LAND_COORDS, STANDARD_3_4_LAND_COORDS } from "./layouts.js";

describe("@catan/engine deterministic board generator", () => {
  it("keeps the original starting corner and coastal direction of both maps", () => {
    const edges = (layoutId: "standard_3_4" | "extended_5_6") =>
      generateBoard({ layoutId, mode: "fixed", seed: "QA" }).ports.map((p) => p.edgeId);
    expect(edges("standard_3_4")).toEqual([
      "E:0,-2:NE", "E:2,-3:SE", "E:2,-1:NE", "E:2,0:SE", "E:0,2:E",
      "E:-1,2:SE", "E:-3,2:E", "E:-3,1:NE", "E:-2,-1:E",
    ]);
    expect(edges("extended_5_6")).toEqual([
      "E:1,-3:NE", "E:3,-4:SE", "E:3,-2:NE", "E:3,0:NE", "E:2,1:E", "E:0,3:E",
      "E:-1,3:SE", "E:-3,3:E", "E:-3,2:NE", "E:-2,-1:SE", "E:-1,-2:E",
    ]);
  });

  it("produces identical boards for identical seeds across all modes and layouts", () => {
    for (const layoutId of ["standard_3_4", "extended_5_6"] as const) {
      for (const mode of ["fixed", "classic_random", "balanced_random"] as const) {
        const a = generateBoard({ layoutId, mode, seed: "seed-42" });
        const b = generateBoard({ layoutId, mode, seed: "seed-42" });
        expect(a).toEqual(b);
      }
    }
  });

  it("produces distinct boards for different seeds in random modes", () => {
    const a = generateBoard({
      layoutId: "standard_3_4",
      mode: "balanced_random",
      seed: "alpha",
    });
    const b = generateBoard({
      layoutId: "standard_3_4",
      mode: "balanced_random",
      seed: "beta",
    });
    expect(a.hexes).not.toEqual(b.hexes);
  });

  it("respects exact hex, token, sea, and port counts for 3-4p and 5-6p layouts", () => {
    const std = generateBoard({
      layoutId: "standard_3_4",
      mode: "fixed",
      seed: "std",
    });
    const stdLand = std.hexes.filter((h) => h.terrain !== "sea");
    const stdSea = std.hexes.filter((h) => h.terrain === "sea");
    const stdTokens = stdLand.filter((h) => h.numberToken !== null);
    expect(stdLand).toHaveLength(19);
    expect(stdSea).toHaveLength(18);
    expect(stdTokens).toHaveLength(18);
    expect(std.ports).toHaveLength(9);
    expect(std.robberHexId).toBe("H:0,0");

    const ext = generateBoard({
      layoutId: "extended_5_6",
      mode: "fixed",
      seed: "ext",
    });
    const extLand = ext.hexes.filter((h) => h.terrain !== "sea");
    const extSea = ext.hexes.filter((h) => h.terrain === "sea");
    const extTokens = extLand.filter((h) => h.numberToken !== null);
    expect(extLand).toHaveLength(30);
    expect(extSea).toHaveLength(22);
    expect(extTokens).toHaveLength(28);
    expect(ext.ports).toHaveLength(11);
    expect(ext.robberHexId).not.toBeNull();
  });

  it("prevents adjacent 6 and 8 tokens in balanced_random for both 3-4p and 5-6p", () => {
    for (const [layoutId, coords] of [
      ["standard_3_4", STANDARD_3_4_LAND_COORDS],
      ["extended_5_6", EXTENDED_5_6_LAND_COORDS],
    ] as const) {
      const topo = buildBoardTopology(coords);
      for (let i = 0; i < 15; i += 1) {
        const board = generateBoard({
          layoutId,
          mode: "balanced_random",
          seed: `balance-${i}`,
        });
        const hexById = new Map(board.hexes.map((h) => [h.id, h]));
        for (const hId of topo.hexIds) {
          const token = hexById.get(hId)?.numberToken;
          if (token === 6 || token === 8) {
            for (const neighbor of topo.hexNeighbors[hId] ?? []) {
              const nToken = hexById.get(neighbor)?.numberToken;
              expect(nToken === 6 || nToken === 8).toBe(false);
            }
          }
        }
      }
    }
  });

  it("attaches every port to a valid land-sea boundary edge", () => {
    for (const layoutId of ["standard_3_4", "extended_5_6"] as const) {
      const board = generateBoard({
        layoutId,
        mode: "classic_random",
        seed: "ports-check",
      });
      const hexById = new Map(board.hexes.map((h) => [h.id, h]));
      const usedEdges = new Set<string>();
      for (const port of board.ports) {
        expect(usedEdges.has(port.edgeId)).toBe(false);
        usedEdges.add(port.edgeId);
        expect(hexById.get(port.landHexId)?.terrain).not.toBe("sea");
        expect(hexById.get(port.seaHexId)?.terrain).toBe("sea");
        expect(port.vertices).toHaveLength(2);
        expect(port.vertices[0]).not.toBe(port.vertices[1]);
      }
    }
  });
});
