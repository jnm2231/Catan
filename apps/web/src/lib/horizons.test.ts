import { generateBoard } from "@catan/engine";
import { BoardStateSchema } from "@catan/protocol";
import { describe, expect, it } from "vitest";
import { makePlayerView } from "../test/player-view.js";
import { placementTargets } from "./placements.js";
import { projectOptions } from "./build-options.js";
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
          expect(board.ports.every(p => map.piratePositions.get(p.seaHexId)!.scale < 1)).toBe(true);
          expect(map.sea.some(h => h.id === board.pirateHexId)).toBe(true);
          expect(map.land.filter(h => h.terrain === "gold")).toHaveLength(2);
          expect(board.ports.every(p => map.sea.some(h => h.id === p.seaHexId))).toBe(true);
        }
      });
    }
  }
});

it("offers maritime actions only for the projected sites and the active player", () => {
  const edgeId = "E:0,0:E", from = "E:0,0:NE", hexId = "H:0,1";
  const view = makePlayerView({
    navigation: { stock: 14, sites: [edgeId], moves: [{ from, destinations: [edgeId] }],
      goldRemaining: 0, goldPlayer: null, pirateSites: [hexId] },
    myResources: { lumber: 1, brick: 0, wool: 0, grain: 0, ore: 0 },
  });
  const projects = projectOptions(view);
  expect(projects.map(p => p.key)).toEqual(["road", "ship", "settlement", "city", "dev_card"]);
  expect(projects[1]).toMatchObject({ enabled: false, count: 14 });
  expect(projectOptions({ ...view, myResources: { ...view.myResources, wool: 1 } })[1]?.enabled).toBe(true);
  expect(placementTargets(view, "move").get(from)).toMatchObject({ type: "MOVE_SHIP", from });
  expect(placementTargets(view, from).get(edgeId)).toEqual({ type: "MOVE_SHIP", from, edgeId });
  expect(placementTargets({ ...view, phase: "ROAD_BUILDING" }, "ship").get(edgeId))
    .toEqual({ type: "PLACE_FREE_ROAD", edgeId, ship: true });
  expect(placementTargets({ ...view, phase: "MOVE_ROBBER" }, "pirate").get(hexId))
    .toEqual({ type: "MOVE_ROBBER", hexId });
  expect(placementTargets({ ...view, activePlayerId: "p2" }, "move").size).toBe(0);
  expect(placementTargets({ ...view, phase: "PRE_ROLL" }, "ship").size).toBe(0);
});
