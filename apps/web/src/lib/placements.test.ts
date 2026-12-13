import { createInitialGameState, createSeededRng, generateBoard, projectStateForPlayer } from "@catan/engine";
import { PlayerViewSchema } from "@catan/protocol";
import { describe, expect, it } from "vitest";
import { placementTargets } from "./placements.js";

const state = createInitialGameState({
  devCardRng: createSeededRng("private"),
  board: generateBoard({ layoutId: "standard_3_4", mode: "fixed", seed: "placement" }),
  players: [
    { playerId: "a", name: "Ana", color: "navy", seatIndex: 0 },
    { playerId: "b", name: "Bruno", color: "gold", seatIndex: 1 },
  ],
  seed: "placement", nowIso: "2026-12-12T21:15:00Z", randomTurnOrder: false,
});
const initial = PlayerViewSchema.parse(projectStateForPlayer(state, "a"));

describe("board input", () => {
  it("uses only the current viewer's initial positions regardless of build mode", () => {
    const current = placementTargets(initial, "road");
    expect(current.size).toBe(54);
    expect([...current.keys()]).toEqual(initial.legalVertices);
    expect(placementTargets(PlayerViewSchema.parse(projectStateForPlayer(state, "b")), "none").size).toBe(0);
    expect(placementTargets(null, "city").size).toBe(0);
  });

  it("cannot turn a stale selection into an action from a different phase", () => {
    const edgeId = initial.board.ports[0]!.edgeId;
    const vertexId = initial.legalVertices[0]!;
    const hexId = initial.board.hexes[0]!.id;
    const projected = { ...initial, legalRoadEdges: [edgeId], legalRobberHexes: [hexId], legalCityVertices: [vertexId] };
    expect(placementTargets({ ...projected, phase: "PRE_ROLL" }, "city").size).toBe(0);
    expect(placementTargets({ ...projected, phase: "ROAD_BUILDING" }, "city").get(edgeId))
      .toEqual({ type: "PLACE_FREE_ROAD", edgeId });
    expect(placementTargets({ ...projected, phase: "MAIN" }, "road").get(edgeId))
      .toEqual({ type: "BUILD_ROAD", edgeId });
    expect(placementTargets({ ...projected, phase: "MOVE_ROBBER" }, "city").get(hexId))
      .toEqual({ type: "MOVE_ROBBER", hexId });
    expect(placementTargets({ ...projected, phase: "MAIN" }, "city").get(vertexId))
      .toEqual({ type: "BUILD_CITY", vertexId });
  });
});
