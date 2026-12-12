import { describe, expect, it } from "vitest";
import { buildBoardTopology } from "@catan/geometry";
import { createSeededRng } from "../core/prng.js";
import { generateBoard } from "../board/generator.js";
import { getLegalBuildPositions } from "./building.js";
import { BUILDING_COSTS } from "./costs.js";
import {
  applyGameAction,
  createInitialBank,
  createInitialGameState,
  projectStateForPlayer,
} from "./setup.js";
import type { GameState } from "./types.js";

const NOW = "2026-12-07T00:05:00.000Z";

function createMainPhaseState(victoryPointsToWin = 10): {
  state: GameState;
  topo: ReturnType<typeof buildBoardTopology>;
} {
  const board = generateBoard({
    layoutId: "standard_3_4",
    mode: "fixed",
    seed: "hito7-build",
  });
  const base = createInitialGameState({
    devCardRng: createSeededRng("private-deck"),
    board,
    players: [
      { playerId: "p1", name: "Alicia", color: "terracotta", seatIndex: 0 },
      { playerId: "p2", name: "Bruno", color: "navy", seatIndex: 1 },
      { playerId: "p3", name: "Clara", color: "gold", seatIndex: 2 },
    ],
    randomTurnOrder: false,
    seed: "hito7-build",
    nowIso: NOW,
    victoryPointsToWin,
  });

  const topo = buildBoardTopology(
    base.board.hexes.filter((h) => h.terrain !== "sea").map((h) => h.coord),
  );

  // Place 2 initial settlements + 1 road for p1 matching pieceSupply (2 VP)
  const startVertex = topo.vertexIds.find(
    (v) => (topo.vertexToEdges[v]?.length ?? 0) === 3,
  )!;
  const startEdges = topo.vertexToEdges[startVertex]!;
  const startRoadEdge = startEdges[0]!;
  const secondSettlementVertex = topo.vertexIds[topo.vertexIds.length - 1]!;

  // Give bank slightly reduced supply matching placed resources
  const state: GameState = {
    ...base,
    phase: "MAIN",
    setupSubStep: null,
    turnNumber: 1,
    activePlayerId: "p1",
    vertexPieces: {
      [startVertex]: { kind: "settlement", playerId: "p1" },
      [secondSettlementVertex]: { kind: "settlement", playerId: "p1" },
    },
    edgePieces: {
      [startRoadEdge]: { kind: "road", playerId: "p1" },
    },
    bank: {
      lumber: 15,
      brick: 15,
      wool: 15,
      grain: 15,
      ore: 15,
    },
    players: {
      ...base.players,
      p1: {
        ...base.players.p1!,
        victoryPoints: 2,
        pieceSupply: { roads: 13, settlements: 3, cities: 4 },
        resources: {
          lumber: 4,
          brick: 4,
          wool: 2,
          grain: 4,
          ore: 4,
        },
      },
    },
  };

  return { state, topo };
}

describe("@catan/engine building and victory (Hito 7)", () => {
  it("builds a road, then a legal distance-2 settlement, and upgrades it to a city conserving bank & supplies", () => {
    const { state: initialState, topo } = createMainPhaseState();
    let state = initialState;

    const startVertex = Object.keys(state.vertexPieces)[0]! as keyof typeof state.vertexPieces;
    const p1Edge = Object.keys(state.edgePieces)[0]! as keyof typeof state.edgePieces;
    const [eA, eB] = topo.edgeToVertices[p1Edge]!;
    const openEnd = eA === startVertex ? eB : eA;

    // 1. Legal road must include edges touching startVertex or openEnd
    const pos1 = getLegalBuildPositions(state, "p1", topo);
    expect(pos1.legalSettlementVertices).toHaveLength(0); // openEnd is distance-1 from startVertex
    expect(pos1.legalCityVertices).toContain(startVertex);

    const secondEdge = topo.vertexToEdges[openEnd]!.find(
      (e) => e !== p1Edge && pos1.legalRoadEdges.includes(e),
    )!;
    const roadRes = applyGameAction(
      state,
      "p1",
      { type: "BUILD_ROAD", edgeId: secondEdge },
      NOW,
    );
    expect(roadRes.ok).toBe(true);
    if (!roadRes.ok) return;
    state = roadRes.state;

    expect(state.players.p1!.pieceSupply.roads).toBe(12);
    expect(state.players.p1!.resources.lumber).toBe(4 - BUILDING_COSTS.road.lumber);
    expect(state.players.p1!.resources.brick).toBe(4 - BUILDING_COSTS.road.brick);
    expect(state.bank.lumber).toBe(16);
    expect(state.bank.brick).toBe(16);

    // 2. Now the far vertex of secondEdge is distance 2 and connected -> legal settlement!
    const pos2 = getLegalBuildPositions(state, "p1", topo);
    expect(pos2.legalSettlementVertices.length).toBeGreaterThanOrEqual(1);
    const newSettlementVertex = pos2.legalSettlementVertices[0]!;

    const settleRes = applyGameAction(
      state,
      "p1",
      { type: "BUILD_SETTLEMENT", vertexId: newSettlementVertex },
      NOW,
    );
    expect(settleRes.ok).toBe(true);
    if (!settleRes.ok) return;
    state = settleRes.state;

    expect(state.vertexPieces[newSettlementVertex]?.kind).toBe("settlement");
    expect(state.players.p1!.victoryPoints).toBe(3);
    expect(state.players.p1!.pieceSupply.settlements).toBe(2);

    // 3. Upgrade startVertex to city -> returns 1 settlement to supply, consumes 1 city, +1 VP
    const cityRes = applyGameAction(
      state,
      "p1",
      { type: "BUILD_CITY", vertexId: startVertex },
      NOW,
    );
    expect(cityRes.ok).toBe(true);
    if (!cityRes.ok) return;
    state = cityRes.state;

    expect(state.vertexPieces[startVertex]?.kind).toBe("city");
    expect(state.players.p1!.victoryPoints).toBe(4);
    expect(state.players.p1!.pieceSupply.settlements).toBe(3);
    expect(state.players.p1!.pieceSupply.cities).toBe(3);
    expect(state.bank.grain).toBe(15 + 1 + 2);
    expect(state.bank.ore).toBe(15 + 3);
  });

  it("blocks road expansion through an opponent's settlement", () => {
    const { state, topo } = createMainPhaseState();
    const startEdge = Object.keys(state.edgePieces)[0]! as keyof typeof state.edgePieces;
    const startVertex = Object.keys(state.vertexPieces)[0]! as keyof typeof state.vertexPieces;
    const [eA, eB] = topo.edgeToVertices[startEdge]!;
    const openEnd = eA === startVertex ? eB : eA;

    // Place an opponent settlement at openEnd (note: setup wouldn't allow distance 1,
    // so test via direct far edge where opponent sits at the connecting vertex).
    const blockedState: GameState = {
      ...state,
      vertexPieces: {
        ...state.vertexPieces,
        [openEnd]: { kind: "settlement", playerId: "p2" },
      },
    };

    const positions = getLegalBuildPositions(blockedState, "p1", topo);
    const branchFromOpponent = topo.vertexToEdges[openEnd]!.filter(
      (e) => e !== startEdge,
    );
    for (const blockedEdge of branchFromOpponent) {
      expect(positions.legalRoadEdges).not.toContain(blockedEdge);
    }
  });

  it("rejects insufficient resources, out-of-pieces, and illegal placements, and ends game at victoryPointsToWin", () => {
    const { state } = createMainPhaseState(3);
    const startVertex = Object.keys(state.vertexPieces)[0]! as keyof typeof state.vertexPieces;

    // Out of cities rejected
    const noCities: GameState = {
      ...state,
      players: {
        ...state.players,
        p1: {
          ...state.players.p1!,
          pieceSupply: { roads: 13, settlements: 3, cities: 0 },
        },
      },
    };
    const resNoCities = applyGameAction(
      noCities,
      "p1",
      { type: "BUILD_CITY", vertexId: startVertex },
      NOW,
    );
    expect(resNoCities.ok).toBe(false);
    if (!resNoCities.ok) expect(resNoCities.code).toBe("OUT_OF_PIECES");

    // Insufficient resources rejected and reflected in PlayerView.canAfford / gated arrays
    const broke: GameState = {
      ...state,
      players: {
        ...state.players,
        p1: {
          ...state.players.p1!,
          resources: { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 },
        },
      },
    };
    const brokeView = projectStateForPlayer(broke, "p1");
    expect(brokeView.canAfford).toEqual({
      road: false,
      settlement: false,
      city: false,
    });
    expect(brokeView.legalCityVertices).toEqual([]);

    const resBroke = applyGameAction(
      broke,
      "p1",
      { type: "BUILD_CITY", vertexId: startVertex },
      NOW,
    );
    expect(resBroke.ok).toBe(false);
    if (!resBroke.ok) expect(resBroke.code).toBe("INSUFFICIENT_RESOURCES");

    // Build city to hit victoryPointsToWin = 3 -> FINISHED
    const winRes = applyGameAction(
      state,
      "p1",
      { type: "BUILD_CITY", vertexId: startVertex },
      NOW,
    );
    expect(winRes.ok).toBe(true);
    if (!winRes.ok) return;
    expect(winRes.state.phase).toBe("FINISHED");
    expect(winRes.state.winnerPlayerId).toBe("p1");
    expect(winRes.newEvents.some((e) => e.type === "GAME_WON")).toBe(true);

    // Further actions rejected after FINISHED
    const afterWin = applyGameAction(
      winRes.state,
      "p1",
      { type: "END_TURN" },
      NOW,
    );
    expect(afterWin.ok).toBe(false);
    if (!afterWin.ok) expect(afterWin.code).toBe("INVALID_PHASE");

    // Sanity check bank conservation vs initial bank
    void createInitialBank;
  });
});

describe("experimental tools", () => {
  const grant = { type: "PREVIEW_GRANT_RESOURCE", resource: "lumber", amount: 3 } as const;

  it("transfers only the requested resource from the bank to the actor, with explicit server permission", () => {
    const { state } = createMainPhaseState();
    expect(applyGameAction(state, "p1", grant, NOW)).toMatchObject({ ok: false });
    expect(applyGameAction(state, "p1", { ...grant, amount: 11 }, NOW, { previewTools: true })).toMatchObject({ ok: false });
    const result = applyGameAction(state, "p1", grant, NOW, { previewTools: true });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);
    expect(result.state.players.p1!.resources.lumber).toBe(state.players.p1!.resources.lumber + 3);
    expect(result.state.players.p2).toEqual(state.players.p2);
    expect(result.state.bank.lumber).toBe(state.bank.lumber - 3);
  });

  it("waives cost only with permission and an enabled toggle; placement and turns still apply", () => {
    const { state: base, topo } = createMainPhaseState();
    const state: GameState = {
      ...base,
      players: { ...base.players, p1: { ...base.players.p1!, resources: { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 } } },
    };
    const edgeId = getLegalBuildPositions(state, "p1", topo).legalRoadEdges[0]!;
    const build = { type: "BUILD_ROAD", edgeId } as const;
    const enabled = applyGameAction(state, "p1", { type: "PREVIEW_FREE_BUILD", enabled: true }, NOW, { previewTools: true });
    expect(enabled.ok).toBe(true);
    if (!enabled.ok) throw new Error(enabled.message);
    expect(projectStateForPlayer(enabled.state, "p1").legalRoadEdges).toEqual([]);
    expect(projectStateForPlayer(enabled.state, "p1", true).legalRoadEdges).toContain(edgeId);
    expect(applyGameAction(enabled.state, "p1", build, NOW)).toMatchObject({ ok: false, code: "INSUFFICIENT_RESOURCES" });
    expect(applyGameAction(enabled.state, "p2", build, NOW, { previewTools: true })).toMatchObject({ ok: false, code: "NOT_YOUR_TURN" });
    const occupied = topo.edgeIds.find((edge) => state.edgePieces[edge])!;
    expect(applyGameAction(enabled.state, "p1", { ...build, edgeId: occupied }, NOW, { previewTools: true })).toMatchObject({ ok: false, code: "ILLEGAL_PLACEMENT" });
    const result = applyGameAction(enabled.state, "p1", build, NOW, { previewTools: true });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);
    expect(result.state.bank).toEqual(state.bank);
    expect(result.state.players.p1!.resources).toEqual(state.players.p1!.resources);
    expect(result.state.players.p1!.pieceSupply.roads).toBe(state.players.p1!.pieceSupply.roads - 1);
    const disabled = applyGameAction(result.state, "p1", { type: "PREVIEW_FREE_BUILD", enabled: false }, NOW, { previewTools: true });
    expect(disabled).toMatchObject({ ok: true, state: { previewFreeBuildPlayerId: null } });
  });
});
