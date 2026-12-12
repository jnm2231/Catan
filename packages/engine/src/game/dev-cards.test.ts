import { describe, expect, it } from "vitest";
import { buildBoardTopology } from "@catan/geometry";
import { createSeededRng } from "../core/prng.js";
import { generateBoard } from "../board/generator.js";
import { createShuffledDevCardDeck } from "./dev-cards.js";
import {
  applyGameAction,
  createInitialGameState,
  projectStateForPlayer,
} from "./setup.js";
import type { GameState } from "./types.js";

const NOW = "2026-12-07T12:10:00.000Z";

function createDevCardTestState(): GameState {
  const board = generateBoard({
    layoutId: "standard_3_4",
    mode: "fixed",
    seed: "hito10-dev",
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
    seed: "hito10-dev",
    nowIso: NOW,
  });

  const topo = buildBoardTopology(
    board.hexes.filter((h) => h.terrain !== "sea").map((h) => h.coord),
  );
  const startV = topo.vertexIds[0]!;
  const startE = topo.vertexToEdges[startV]![0]!;

  return {
    ...base,
    phase: "MAIN",
    setupSubStep: null,
    turnNumber: 3,
    activePlayerId: "p1",
    vertexPieces: {
      [startV]: { kind: "settlement", playerId: "p1" },
    },
    edgePieces: {
      [startE]: { kind: "road", playerId: "p1" },
    },
    players: {
      ...base.players,
      p1: {
        ...base.players.p1!,
        victoryPoints: 1,
        resources: { lumber: 0, brick: 0, wool: 2, grain: 2, ore: 2 },
        devCards: [
          { id: "c-knight", kind: "knight", boughtTurn: 1 },
          { id: "c-yop", kind: "year_of_plenty", boughtTurn: 1 },
          { id: "c-mono", kind: "monopoly", boughtTurn: 1 },
          { id: "c-rb", kind: "road_building", boughtTurn: 1 },
          { id: "c-vp", kind: "victory_point", boughtTurn: 1 },
        ],
      },
      p2: {
        ...base.players.p2!,
        resources: { lumber: 3, brick: 0, wool: 0, grain: 1, ore: 0 },
      },
      p3: {
        ...base.players.p3!,
        resources: { lumber: 2, brick: 1, wool: 0, grain: 0, ore: 0 },
      },
    },
  };
}

describe("@catan/engine development cards (Hito 10)", () => {
  it("builds official 25-card shuffled deck with exact distribution", () => {
    const deck = createShuffledDevCardDeck(createSeededRng("deck-check"));
    expect(deck).toHaveLength(25);
    const counts = deck.reduce<Record<string, number>>((acc, c) => {
      acc[c] = (acc[c] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({
      knight: 14,
      victory_point: 5,
      road_building: 2,
      year_of_plenty: 2,
      monopoly: 2,
    });
  });

  it("enforces same-turn buy block, 1-card-per-turn rule, and hides VP cards from opponents", () => {
    const init = createDevCardTestState();
    const forcedDeckState: GameState = {
      ...init,
      devCardDeck: ["knight", "victory_point"],
      players: {
        ...init.players,
        p1: {
          ...init.players.p1!,
          devCards: [],
        },
      },
    };

    // Buy knight on turn 3 -> cannot play on turn 3
    const bought = applyGameAction(
      forcedDeckState,
      "p1",
      { type: "BUY_DEV_CARD" },
      NOW,
    );
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    let state = bought.state;
    expect(state.devCardDeck).toHaveLength(1);
    expect(state.players.p1!.devCards).toHaveLength(1);

    const sameTurnPlay = applyGameAction(
      state,
      "p1",
      { type: "PLAY_KNIGHT" },
      NOW,
    );
    expect(sameTurnPlay.ok).toBe(false);
    if (!sameTurnPlay.ok) expect(sameTurnPlay.code).toBe("DEV_CARD_RULE");

    // Next turn (turn 4), buy hidden VP card -> p1 sees total PV = 2, opponents see public PV = 1
    const boughtVp = applyGameAction(
      { ...state, turnNumber: 4 },
      "p1",
      { type: "BUY_DEV_CARD" },
      NOW,
    );
    expect(boughtVp.ok).toBe(true);
    if (!boughtVp.ok) return;
    state = boughtVp.state;

    const p1View = projectStateForPlayer(state, "p1");
    const p2View = projectStateForPlayer(state, "p2");
    expect(p1View.myTotalVictoryPoints).toBe(2);
    expect(p1View.devCardDeckCount).toBe(0);
    const p1SummaryToP2 = p2View.players.find((p) => p.playerId === "p1")!;
    expect(p1SummaryToP2.victoryPoints).toBe(1);
    expect(p1SummaryToP2.devCardCount).toBe(2);
    expect(p1SummaryToP2.revealedVpCards).toBe(0);

    // Play Knight -> moves robber back to MAIN, second dev card on same turn rejected
    const playedKnight = applyGameAction(
      state,
      "p1",
      { type: "PLAY_KNIGHT" },
      NOW,
    );
    expect(playedKnight.ok).toBe(true);
    if (!playedKnight.ok) return;
    state = playedKnight.state;
    expect(state.phase).toBe("MOVE_ROBBER");
    expect(state.players.p1!.knightsPlayed).toBe(1);

    const moveHex = state.board.hexes.find(
      (h) => h.terrain !== "sea" && h.id !== state.board.robberHexId,
    )!;
    const moved = applyGameAction(
      state,
      "p1",
      { type: "MOVE_ROBBER", hexId: moveHex.id },
      NOW,
    );
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    state = moved.state;
    expect(state.phase).toBe("MAIN");
    expect(state.playedDevCardThisTurn).toBe(true);
  });

  it("plays Year of Plenty, Monopoly, and Road Building cleanly", () => {
    let state = createDevCardTestState();

    // 1. Year of Plenty -> take 2 ore from bank
    const yop = applyGameAction(
      state,
      "p1",
      { type: "PLAY_YEAR_OF_PLENTY", resources: ["ore", "ore"] },
      NOW,
    );
    expect(yop.ok).toBe(true);
    if (!yop.ok) return;
    state = yop.state;
    expect(state.players.p1!.resources.ore).toBe(4);
    expect(state.bank.ore).toBe(17);

    // 1-per-turn rule rejects Monopoly on same turn
    const sameTurnMono = applyGameAction(
      state,
      "p1",
      { type: "PLAY_MONOPOLY", resource: "lumber" },
      NOW,
    );
    expect(sameTurnMono.ok).toBe(false);

    // 2. Advance flag and play Monopoly on lumber -> takes 3 + 2 = 5 from p2 & p3
    state = { ...state, playedDevCardThisTurn: false };
    const mono = applyGameAction(
      state,
      "p1",
      { type: "PLAY_MONOPOLY", resource: "lumber" },
      NOW,
    );
    expect(mono.ok).toBe(true);
    if (!mono.ok) return;
    state = mono.state;
    expect(state.players.p1!.resources.lumber).toBe(5);
    expect(state.players.p2!.resources.lumber).toBe(0);
    expect(state.players.p3!.resources.lumber).toBe(0);

    // 3. Advance flag and play Road Building -> places 2 free roads without paying lumber/brick
    state = { ...state, playedDevCardThisTurn: false };
    const rbStart = applyGameAction(
      state,
      "p1",
      { type: "PLAY_ROAD_BUILDING" },
      NOW,
    );
    expect(rbStart.ok).toBe(true);
    if (!rbStart.ok) return;
    state = rbStart.state;
    expect(state.phase).toBe("ROAD_BUILDING");
    expect(state.freeRoadsRemaining).toBe(2);

    const view1 = projectStateForPlayer(state, "p1");
    expect(view1.legalRoadEdges.length).toBeGreaterThan(0);
    const road1 = applyGameAction(
      state,
      "p1",
      { type: "PLACE_FREE_ROAD", edgeId: view1.legalRoadEdges[0]! },
      NOW,
    );
    expect(road1.ok).toBe(true);
    if (!road1.ok) return;
    state = road1.state;
    expect(state.phase).toBe("ROAD_BUILDING");
    expect(state.freeRoadsRemaining).toBe(1);

    const view2 = projectStateForPlayer(state, "p1");
    const road2 = applyGameAction(
      state,
      "p1",
      { type: "PLACE_FREE_ROAD", edgeId: view2.legalRoadEdges[0]! },
      NOW,
    );
    expect(road2.ok).toBe(true);
    if (!road2.ok) return;
    state = road2.state;
    expect(state.phase).toBe("MAIN");
    expect(state.freeRoadsRemaining).toBe(0);
    expect(state.players.p1!.pieceSupply.roads).toBe(13);
  });
});
