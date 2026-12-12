import { describe, expect, it } from "vitest";
import { buildBoardTopology } from "@catan/geometry";
import { generateBoard } from "../board/generator.js";
import { createSeededRng } from "../core/prng.js";
import { applyGameAction, countResources, createInitialGameState, projectStateForPlayer } from "./setup.js";
import type { GameState } from "./types.js";

const NOW = "2026-12-07T12:00:00.000Z";

function createRobberTestState(friendlyRobber = false): {
  state: GameState;
  topo: ReturnType<typeof buildBoardTopology>;
} {
  const board = generateBoard({
    layoutId: "standard_3_4",
    mode: "fixed",
    seed: "hito9-robber",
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
    seed: "hito9-robber",
    nowIso: NOW,
    friendlyRobber,
  });

  const topo = buildBoardTopology(
    board.hexes.filter((h) => h.terrain !== "sea").map((h) => h.coord),
  );

  // Give p2 a settlement on a non-desert hex, p3 a city + extra settlement (>=3 VP) on another
  const hexes = board.hexes.filter(
    (h) => h.terrain !== "sea" && h.id !== board.robberHexId,
  );
  const p2Hex = hexes[0]!;
  const p3Hex = hexes[hexes.length - 1]!;
  const p2Vertex = topo.hexToVertices[p2Hex.id]![0]!;
  const p3Vertex = topo.hexToVertices[p3Hex.id]![0]!;

  const state: GameState = {
    ...base,
    phase: "PRE_ROLL",
    setupSubStep: null,
    turnNumber: 2,
    activePlayerId: "p1",
    vertexPieces: {
      [p2Vertex]: { kind: "settlement", playerId: "p2" },
      [p3Vertex]: { kind: "city", playerId: "p3" },
    },
    players: {
      ...base.players,
      p1: {
        ...base.players.p1!,
        resources: { lumber: 3, brick: 2, wool: 1, grain: 1, ore: 0 }, // 7 cards -> no discard
      },
      p2: {
        ...base.players.p2!,
        resources: { lumber: 4, brick: 2, wool: 2, grain: 0, ore: 0 }, // 8 cards -> discard 4
      },
      p3: {
        ...base.players.p3!,
        resources: { lumber: 0, brick: 0, wool: 3, grain: 3, ore: 3 }, // 9 cards -> discard 4
      },
    },
  };

  return { state, topo };
}

describe("@catan/engine robber & simultaneous discard (Hito 9)", () => {
  it("triggers DISCARD for >7 cards, allows out-of-order simultaneous discards, moves robber, and steals 1 card", () => {
    const { state: init, topo } = createRobberTestState(false);

    // 1. p1 rolls 7 -> DISCARD for p2 (4) and p3 (4), p1 (7 cards) exempt
    const rolled = applyGameAction(init, "p1", { type: "ROLL_DICE" }, NOW, {
      diceRoll: [3, 4],
    });
    expect(rolled.ok).toBe(true);
    if (!rolled.ok) return;
    let state = rolled.state;
    expect(state.phase).toBe("DISCARD");
    expect(state.pendingDiscards).toEqual({ p2: 4, p3: 4 });

    // Wrong discard count rejected
    const wrongCount = applyGameAction(
      state,
      "p2",
      {
        type: "DISCARD_RESOURCES",
        resources: { lumber: 2, brick: 0, wool: 0, grain: 0, ore: 0 },
      },
      NOW,
    );
    expect(wrongCount.ok).toBe(false);

    // p3 discards first (out of turn order!) -> phase remains DISCARD for p2
    const d3 = applyGameAction(
      state,
      "p3",
      {
        type: "DISCARD_RESOURCES",
        resources: { lumber: 0, brick: 0, wool: 2, grain: 1, ore: 1 },
      },
      NOW,
    );
    expect(d3.ok).toBe(true);
    if (!d3.ok) return;
    state = d3.state;
    expect(state.phase).toBe("DISCARD");
    expect(state.pendingDiscards).toEqual({ p2: 4 });

    const discarded = state.events.at(-1)!;
    expect(discarded.message).toBe("Clara descartó 4 cartas.");
    const saved = { ...state, events: [
      { ...discarded, message: "Clara descartó 4 cartas (2 Lana, 1 Trigo, 1 Mineral)." },
    ] };
    expect(projectStateForPlayer(saved, "p1").events).toEqual([discarded]);

    // p2 discards 4 -> transitions to MOVE_ROBBER
    const d2 = applyGameAction(
      state,
      "p2",
      {
        type: "DISCARD_RESOURCES",
        resources: { lumber: 2, brick: 1, wool: 1, grain: 0, ore: 0 },
      },
      NOW,
    );
    expect(d2.ok).toBe(true);
    if (!d2.ok) return;
    state = d2.state;
    expect(state.phase).toBe("MOVE_ROBBER");
    expect(countResources(state.players.p2!.resources)).toBe(4);
    expect(countResources(state.players.p3!.resources)).toBe(5);

    // 2. Cannot leave robber on current hex
    const sameHex = applyGameAction(
      state,
      "p1",
      { type: "MOVE_ROBBER", hexId: state.board.robberHexId! },
      NOW,
    );
    expect(sameHex.ok).toBe(false);

    // 3. Move robber to hex touching p2 -> STEAL_ROBBER with victim p2
    const hexes = state.board.hexes.filter(
      (h) => h.terrain !== "sea" && h.id !== state.board.robberHexId,
    );
    const p2Hex = hexes[0]!;
    const p2Verts = topo.hexToVertices[p2Hex.id]!;
    expect(p2Verts.some((v) => state.vertexPieces[v]?.playerId === "p2")).toBe(
      true,
    );

    const moved = applyGameAction(
      state,
      "p1",
      { type: "MOVE_ROBBER", hexId: p2Hex.id },
      NOW,
    );
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    state = moved.state;
    expect(state.phase).toBe("STEAL_ROBBER");
    expect(state.robberVictimIds).toContain("p2");

    // 4. Steal 1 card via server RNG -> returns to MAIN, victim loses 1, p1 gains 1
    const stolen = applyGameAction(
      state,
      "p1",
      { type: "STEAL_RESOURCE", targetPlayerId: "p2" },
      NOW,
      { rng: createSeededRng("steal-seed") },
    );
    expect(stolen.ok).toBe(true);
    if (!stolen.ok) return;
    state = stolen.state;
    expect(state.phase).toBe("MAIN");
    expect(countResources(state.players.p1!.resources)).toBe(8);
    expect(countResources(state.players.p2!.resources)).toBe(3);

    // Public steal event does not leak which resource was stolen
    const lastEvt = state.events[state.events.length - 1]!;
    expect(lastEvt.type).toBe("RESOURCE_STOLEN");
    expect(lastEvt.message).not.toMatch(/Madera|Arcilla|Lana|Trigo|Piedra|Mineral/);

    // lastSteal projects the resource ONLY to thief and victim, and null to 3rd parties
    const thiefView = projectStateForPlayer(state, "p1");
    const victimView = projectStateForPlayer(state, "p2");
    const observerView = projectStateForPlayer(state, "p3");
    expect(thiefView.lastSteal).not.toBeNull();
    expect(thiefView.lastSteal?.resource).not.toBeNull();
    expect(victimView.lastSteal?.resource).toBe(thiefView.lastSteal?.resource);
    expect(observerView.lastSteal?.thiefPlayerId).toBe("p1");
    expect(observerView.lastSteal?.victimPlayerId).toBe("p2");
    expect(observerView.lastSteal?.resource).toBeNull();
  });

  it("enforces friendlyRobber rule excluding opponents with <= 2 public VP when possible", () => {
    const { state: init } = createRobberTestState(true);
    const noDiscardState: GameState = {
      ...init,
      players: {
        ...init.players,
        p2: {
          ...init.players.p2!,
          resources: { lumber: 2, brick: 0, wool: 0, grain: 0, ore: 0 },
        },
        p3: {
          ...init.players.p3!,
          resources: { lumber: 0, brick: 0, wool: 1, grain: 0, ore: 0 },
        },
      },
    };

    const rolled = applyGameAction(
      noDiscardState,
      "p1",
      { type: "ROLL_DICE" },
      NOW,
      { diceRoll: [3, 4] },
    );
    expect(rolled.ok).toBe(true);
    if (!rolled.ok) return;
    const state = rolled.state;
    expect(state.phase).toBe("MOVE_ROBBER");

    const hexes = state.board.hexes.filter(
      (h) => h.terrain !== "sea" && h.id !== state.board.robberHexId,
    );
    const p2ProtectedHex = hexes[0]!; // p2 has 1 settlement = 1 PV <= 2

    const view = projectStateForPlayer(state, "p1");
    expect(view.legalRobberHexes).not.toContain(p2ProtectedHex.id);

    const rejectedFriendly = applyGameAction(
      state,
      "p1",
      { type: "MOVE_ROBBER", hexId: p2ProtectedHex.id },
      NOW,
    );
    expect(rejectedFriendly.ok).toBe(false);
    if (!rejectedFriendly.ok) {
      expect(rejectedFriendly.code).toBe("ILLEGAL_PLACEMENT");
    }
  });
});
