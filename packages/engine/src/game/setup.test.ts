import { describe, expect, it } from "vitest";
import { buildBoardTopology } from "@catan/geometry";
import { createSeededRng } from "../core/prng.js";
import { generateBoard } from "../board/generator.js";
import {
  applyGameAction,
  countResources,
  createInitialBank,
  createInitialGameState,
  createPlayerProjector,
  getLegalSetupPositions,
  normalizeGameState,
  projectStateForPlayer,
} from "./setup.js";
import type { GameState } from "./types.js";

function setup3PlayerGame(randomTurnOrder = false, privateSeed = "private-deck"): GameState {
  const board = generateBoard({
    layoutId: "standard_3_4",
    mode: "fixed",
    seed: "test-setup",
  });
  return createInitialGameState({
    devCardRng: createSeededRng(privateSeed),
    board,
    players: [
      { playerId: "p1", name: "Alicia", color: "terracotta", seatIndex: 0 },
      { playerId: "p2", name: "Bruno", color: "navy", seatIndex: 1 },
      { playerId: "p3", name: "Clara", color: "gold", seatIndex: 2 },
    ],
    randomTurnOrder,
    seed: "test-setup",
    nowIso: "2026-12-06T23:00:00.000Z",
  });
}

describe("@catan/engine initial setup state machine", () => {
  it("shares only public calculations within a broadcast and refreshes the next revision", () => {
    const initial = setup3PlayerGame();
    const thief = initial.players.p1!;
    const state: GameState = {
      ...initial,
      phase: "MAIN",
      players: {
        ...initial.players,
        p1: {
          ...thief,
          resources: { ...thief.resources, ore: 1 },
          devCards: [{ id: "private-vp", kind: "victory_point", boughtTurn: 1 }],
        },
      },
      lastSteal: { revision: 1, thiefPlayerId: "p1", victimPlayerId: "p2", resource: "ore" },
    };
    const project = createPlayerProjector(state);
    const owner = project("p1");
    const observer = project("p3");
    expect(owner.players).toBe(observer.players);
    expect(owner.myDevCards).toHaveLength(1);
    expect(owner.myResources.ore).toBe(1);
    expect(owner.lastSteal?.resource).toBe("ore");
    expect(project("p2").lastSteal?.resource).toBe("ore");
    expect(observer.lastSteal?.resource).toBeNull();
    expect(observer.myResources.ore).toBe(0);
    expect(JSON.stringify(observer)).not.toContain("private-vp");
    expect(observer).toEqual(projectStateForPlayer(state, "p3"));
    expect(project("p1", true)).toEqual(projectStateForPlayer(state, "p1", true));
    const results = createPlayerProjector({ ...state, revision: 2, phase: "FINISHED" });
    expect(results("p3").players[0]?.revealedVpCards).toBe(1);
    expect(project("p3").players[0]?.revealedVpCards).toBe(0);
    expect(createPlayerProjector(initial)("p1").myDevCards).toHaveLength(0);
  });

  it("keeps the deck independent of a repeatable map and private to the server", () => {
    const first = setup3PlayerGame(true, "secret-a");
    const second = setup3PlayerGame(true, "secret-b");
    expect(first.board).toEqual(second.board);
    expect(first.turnOrder).toEqual(second.turnOrder);
    expect(first.devCardDeck).not.toEqual(second.devCardDeck);
    expect(normalizeGameState(JSON.parse(JSON.stringify(first))).devCardDeck).toEqual(first.devCardDeck);
    for (const id of first.turnOrder) {
      const view = projectStateForPlayer(first, id);
      expect(view).toEqual(projectStateForPlayer(second, id));
      expect(view).not.toHaveProperty("devCardDeck");
      expect(JSON.stringify(view)).not.toContain("secret-a");
    }
  });

  it("runs complete 3-player snake setup, grants 2nd-settlement resources, and conserves bank", () => {
    let state = setup3PlayerGame(false);
    const landTopo = buildBoardTopology(
      state.board.hexes.filter((h) => h.terrain !== "sea").map((h) => h.coord),
    );
    const now = "2026-12-06T23:01:00.000Z";
    const expectedOrder = ["p1", "p2", "p3", "p3", "p2", "p1"];

    for (let step = 0; step < expectedOrder.length; step += 1) {
      const expectedPlayer = expectedOrder[step]!;
      expect(state.activePlayerId).toBe(expectedPlayer);
      expect(state.phase).toBe(step < 3 ? "SETUP_FORWARD" : "SETUP_REVERSE");

      const { legalVertices } = getLegalSetupPositions(
        state,
        expectedPlayer,
        landTopo,
      );
      expect(legalVertices.length).toBeGreaterThan(0);

      // Prefer a vertex adjacent to producing hexes for step >= 3
      const chosenVertex =
        legalVertices.find(
          (v) => (landTopo.vertexToHexes[v]?.length ?? 0) >= 2,
        ) ?? legalVertices[0]!;

      const resSettlement = applyGameAction(
        state,
        expectedPlayer,
        { type: "PLACE_INITIAL_SETTLEMENT", vertexId: chosenVertex },
        now,
      );
      expect(resSettlement.ok).toBe(true);
      if (!resSettlement.ok) return;
      if (state.phase === "SETUP_REVERSE") {
        expect(resSettlement.state.lastProduction.length).toBeGreaterThanOrEqual(
          1,
        );
      }
      state = resSettlement.state;

      const { legalEdges } = getLegalSetupPositions(
        state,
        expectedPlayer,
        landTopo,
      );
      expect(legalEdges.length).toBeGreaterThanOrEqual(2);

      const resRoad = applyGameAction(
        state,
        expectedPlayer,
        { type: "PLACE_INITIAL_ROAD", edgeId: legalEdges[0]! },
        now,
      );
      expect(resRoad.ok).toBe(true);
      if (!resRoad.ok) return;
      expect(resRoad.state.lastProduction).toHaveLength(0);
      state = resRoad.state;
    }

    expect(state.phase).toBe("PRE_ROLL");
    expect(state.setupSubStep).toBeNull();
    expect(state.turnNumber).toBe(1);
    expect(state.activePlayerId).toBe("p1");
    expect(Object.keys(state.vertexPieces)).toHaveLength(6);
    expect(Object.keys(state.edgePieces)).toHaveLength(6);

    // Every player has 2 VP, 3 settlements left, 13 roads left, and resource conservation holds
    const initialBank = createInitialBank("standard_3_4");
    for (const key of ["lumber", "brick", "wool", "grain", "ore"] as const) {
      const totalInHands = Object.values(state.players).reduce(
        (acc, p) => acc + p.resources[key],
        0,
      );
      expect(totalInHands + state.bank[key]).toBe(initialBank[key]);
    }

    for (const p of Object.values(state.players)) {
      expect(p.victoryPoints).toBe(2);
      expect(p.pieceSupply.settlements).toBe(3);
      expect(p.pieceSupply.roads).toBe(13);
      expect(countResources(p.resources)).toBeGreaterThanOrEqual(1);
    }
  });

  it("enforces distance rule, connectivity rule, and turn ownership", () => {
    let state = setup3PlayerGame(false);
    const landTopo = buildBoardTopology(
      state.board.hexes.filter((h) => h.terrain !== "sea").map((h) => h.coord),
    );
    const now = "2026-12-06T23:01:00.000Z";

    // Out-of-turn action rejected
    const outOfTurn = applyGameAction(
      state,
      "p2",
      { type: "PLACE_INITIAL_SETTLEMENT", vertexId: "V:0,0:N" },
      now,
    );
    expect(outOfTurn.ok).toBe(false);
    if (!outOfTurn.ok) {
      expect(outOfTurn.code).toBe("NOT_YOUR_TURN");
    }

    // Place settlement for p1 at V:0,0:N
    const placeS1 = applyGameAction(
      state,
      "p1",
      { type: "PLACE_INITIAL_SETTLEMENT", vertexId: "V:0,0:N" },
      now,
    );
    expect(placeS1.ok).toBe(true);
    if (!placeS1.ok) return;
    state = placeS1.state;

    // Disconnected road rejected
    const badRoad = applyGameAction(
      state,
      "p1",
      { type: "PLACE_INITIAL_ROAD", edgeId: "E:0,1:E" },
      now,
    );
    expect(badRoad.ok).toBe(false);
    if (!badRoad.ok) {
      expect(badRoad.code).toBe("ILLEGAL_PLACEMENT");
    }

    // Valid incident road succeeds
    const incidentEdge = landTopo.vertexToEdges["V:0,0:N"]![0]!;
    const goodRoad = applyGameAction(
      state,
      "p1",
      { type: "PLACE_INITIAL_ROAD", edgeId: incidentEdge },
      now,
    );
    expect(goodRoad.ok).toBe(true);
    if (!goodRoad.ok) return;
    state = goodRoad.state;

    // p2 cannot place adjacent to V:0,0:N (distance rule)
    const adjacentVertex = landTopo.vertexToVertices["V:0,0:N"]![0]!;
    const tooClose = applyGameAction(
      state,
      "p2",
      { type: "PLACE_INITIAL_SETTLEMENT", vertexId: adjacentVertex },
      now,
    );
    expect(tooClose.ok).toBe(false);
    if (!tooClose.ok) {
      expect(tooClose.code).toBe("ILLEGAL_PLACEMENT");
    }
  });

  it("projects PlayerView without leaking opponents' individual resource cards", () => {
    const state = setup3PlayerGame(false);
    const modified: GameState = {
      ...state,
      players: {
        ...state.players,
        p1: {
          ...state.players.p1!,
          resources: { lumber: 2, brick: 1, wool: 0, grain: 0, ore: 0 },
        },
        p2: {
          ...state.players.p2!,
          resources: { lumber: 0, brick: 0, wool: 1, grain: 2, ore: 1 },
        },
      },
    };

    const viewP1 = projectStateForPlayer(modified, "p1");
    expect(viewP1.myResources).toEqual({
      lumber: 2,
      brick: 1,
      wool: 0,
      grain: 0,
      ore: 0,
    });
    expect(viewP1.legalVertices.length).toBe(54);
    expect(viewP1.players.find((p) => p.playerId === "p2")?.resourceCount).toBe(
      4,
    );

    const viewP2 = projectStateForPlayer(modified, "p2");
    expect(viewP2.legalVertices).toHaveLength(0);
    expect(viewP2.myResources.grain).toBe(2);
    // Ensure serialized viewP1 does not contain p2's private resource map
    expect(
      (viewP1.players.find((p) => p.playerId === "p2") as unknown as Record<string, unknown>)
        .resources,
    ).toBeUndefined();
  });

  it("upgrades legacy Hito 5 GameState snapshots seamlessly for PlayerView and ROLL_DICE", () => {
    const base = setup3PlayerGame(false);
    const legacySnapshot = {
      version: 1 as const,
      revision: 15,
      board: base.board,
      turnOrder: base.turnOrder,
      players: base.players,
      bank: base.bank,
      vertexPieces: {},
      edgePieces: {},
      phase: "PRE_ROLL" as const,
      setupSubStep: null,
      setupTurnIndex: 0,
      lastPlacedSettlementVertexId: null,
      activePlayerId: "p1",
      turnNumber: 1,
      events: base.events,
    };

    const migrated = normalizeGameState(legacySnapshot, 8);
    expect(migrated.victoryPointsToWin).toBe(8);
    expect(migrated.rollHistory).toEqual([]);
    expect(migrated.lastProduction).toEqual([]);
    expect(migrated.activeTradeOffer).toBeNull();

    const view = projectStateForPlayer(migrated, "p1");
    expect(view.phase).toBe("PRE_ROLL");
    expect(view.rollHistory).toEqual([]);

    const rolled = applyGameAction(
      migrated,
      "p1",
      { type: "ROLL_DICE" },
      "2026-12-07T00:25:00.000Z",
      { diceRoll: [2, 4] },
    );
    expect(rolled.ok).toBe(true);
    if (rolled.ok) {
      expect(rolled.state.phase).toBe("MAIN");
      expect(rolled.state.rollHistory).toHaveLength(1);
    }
  });
});
