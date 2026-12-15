import { generateBoard } from "@catan/engine";
import { BoardStateSchema } from "@catan/protocol";
import { describe, expect, it } from "vitest";
import { projectIsland } from "./island-projection.js";

describe("Continente", () => {
  for (const layoutId of ["standard_3_4", "extended_5_6"] as const) {
    for (const extent of ["small", "normal", "large", "random"] as const) {
      it(layoutId + extent, () => {
        for (const islands of [0,2,3,4,5]) {
          const options = { layoutId, seed: "world" + islands, mode: "classic_random" as const, horizons: { islands, extent } };
          const board = generateBoard(options);
          expect(generateBoard(options)).toEqual(board);
          expect(BoardStateSchema.parse(board)).toEqual(board);
          const map = projectIsland(board.hexes, board.ports);
          expect(map.coasts.length).toBe(islands ? islands + 1 : new Set(map.land.map(h => h.island)).size);
          expect(map.curves).toHaveLength(6);
          expect(map.curves[0]!.split("M")).toHaveLength(2);
          expect(map.sea.some(h => h.id === board.pirateHexId)).toBe(true);
          expect(map.land.filter(h => h.terrain === "gold")).toHaveLength(2);
          expect(board.ports.every(p => map.sea.some(h => h.id === p.seaHexId))).toBe(true);
        }
      });
    }
  }
});
