import { describe, expect, it } from "vitest";
import { buildBoardTopology } from "@catan/geometry";
import { generateBoard } from "../board/generator.js";
import { createSeededRng } from "../core/prng.js";
import {
  applyGameAction,
  countResources,
  createEmptyResourceHand,
  createInitialBank,
  createInitialGameState,
  getLegalSetupPositions,
  projectStateForPlayer,
} from "./setup.js";
import type { GameState } from "./types.js";

const NOW = "2026-12-07T00:00:00.000Z";

function createCompletedSetupState(): GameState {
  const board = generateBoard({
    layoutId: "standard_3_4",
    mode: "fixed",
    seed: "hito6-econ",
  });
  let state = createInitialGameState({
    devCardRng: createSeededRng("private-deck"),
    board,
    players: [
      { playerId: "p1", name: "Alicia", color: "terracotta", seatIndex: 0 },
      { playerId: "p2", name: "Bruno", color: "navy", seatIndex: 1 },
      { playerId: "p3", name: "Clara", color: "gold", seatIndex: 2 },
    ],
    randomTurnOrder: false,
    seed: "hito6-econ",
    nowIso: NOW,
  });

  const landTopo = buildBoardTopology(
    state.board.hexes.filter((h) => h.terrain !== "sea").map((h) => h.coord),
  );

  for (let i = 0; i < 6; i += 1) {
    const actor = state.activePlayerId;
    const { legalVertices } = getLegalSetupPositions(state, actor, landTopo);
    const vRes = applyGameAction(
      state,
      actor,
      { type: "PLACE_INITIAL_SETTLEMENT", vertexId: legalVertices[0]! },
      NOW,
    );
    if (!vRes.ok) throw new Error(vRes.message);
    state = vRes.state;

    const { legalEdges } = getLegalSetupPositions(state, actor, landTopo);
    const rRes = applyGameAction(
      state,
      actor,
      { type: "PLACE_INITIAL_ROAD", edgeId: legalEdges[0]! },
      NOW,
    );
    if (!rRes.ok) throw new Error(rRes.message);
    state = rRes.state;
  }

  return state;
}

describe("@catan/engine turns, dice rolls, and economy (Hito 6)", () => {
  it("requires rng or diceRoll, rejects out-of-turn or double roll, and rotates turns on END_TURN", () => {
    let state = createCompletedSetupState();
    expect(state.phase).toBe("PRE_ROLL");
    expect(state.turnNumber).toBe(1);
    expect(state.activePlayerId).toBe("p1");

    // Missing RNG/diceRoll rejected
    const missingRng = applyGameAction(state, "p1", { type: "ROLL_DICE" }, NOW);
    expect(missingRng.ok).toBe(false);
    if (!missingRng.ok) expect(missingRng.code).toBe("MISSING_RNG");

    // Out-of-turn rejected
    const outOfTurn = applyGameAction(
      state,
      "p2",
      { type: "ROLL_DICE" },
      NOW,
      { diceRoll: [3, 4] },
    );
    expect(outOfTurn.ok).toBe(false);
    if (!outOfTurn.ok) expect(outOfTurn.code).toBe("NOT_YOUR_TURN");

    // Cannot END_TURN before rolling
    const earlyEnd = applyGameAction(state, "p1", { type: "END_TURN" }, NOW);
    expect(earlyEnd.ok).toBe(false);
    if (!earlyEnd.ok) expect(earlyEnd.code).toBe("INVALID_PHASE");

    // Roll 2 enters MAIN (7 is tested in robber.test.ts)
    const rolled2 = applyGameAction(state, "p1", { type: "ROLL_DICE" }, NOW, {
      diceRoll: [1, 1],
    });
    expect(rolled2.ok).toBe(true);
    if (!rolled2.ok) return;
    state = rolled2.state;
    expect(state.phase).toBe("MAIN");
    expect(state.lastRoll?.total).toBe(2);
    expect(state.rollHistory).toHaveLength(1);

    // Double roll in MAIN rejected
    const doubleRoll = applyGameAction(
      state,
      "p1",
      { type: "ROLL_DICE" },
      NOW,
      { diceRoll: [2, 2] },
    );
    expect(doubleRoll.ok).toBe(false);
    if (!doubleRoll.ok) expect(doubleRoll.code).toBe("INVALID_PHASE");

    // END_TURN moves to p2 in PRE_ROLL turn 2
    const ended = applyGameAction(state, "p1", { type: "END_TURN" }, NOW);
    expect(ended.ok).toBe(true);
    if (!ended.ok) return;
    state = ended.state;
    expect(state.phase).toBe("PRE_ROLL");
    expect(state.activePlayerId).toBe("p2");
    expect(state.turnNumber).toBe(2);
    expect(state.lastProduction).toHaveLength(0);

    // Deterministic RNG works when passed cleanly
    const rng = createSeededRng("roll-seed");
    const rolledWithRng = applyGameAction(
      state,
      "p2",
      { type: "ROLL_DICE" },
      NOW,
      { rng },
    );
    expect(rolledWithRng.ok).toBe(true);
    if (rolledWithRng.ok) {
      expect(rolledWithRng.state.lastRoll?.rolledBy).toBe("p2");
      expect(rolledWithRng.state.lastRoll?.total).toBeGreaterThanOrEqual(2);
      expect(rolledWithRng.state.lastRoll?.total).toBeLessThanOrEqual(12);
    }
  });

  it("produces 1 resource per settlement and 2 per city, skips robber hex, and conserves bank supply", () => {
    const baseState = createCompletedSetupState();
    const topo = buildBoardTopology(
      baseState.board.hexes
        .filter((h) => h.terrain !== "sea")
        .map((h) => h.coord),
    );

    const targetHex = baseState.board.hexes.find(
      (h) =>
        h.terrain !== "sea" &&
        h.terrain !== "desert" &&
        h.numberToken !== null &&
        h.numberToken !== 7 &&
        h.id !== baseState.board.robberHexId,
    )!;
    const verts = topo.hexToVertices[targetHex.id]!;
    const robberHex = baseState.board.hexes.find(
      (h) => h.terrain !== "sea" && h.terrain !== "desert" && h.id !== targetHex.id,
    )!;
    const robberVerts = topo.hexToVertices[robberHex.id]!;

    // Craft controlled board pieces: p1 settlement + p2 city on targetHex, p3 settlement on robber hex
    const controlled: GameState = {
      ...baseState,
      board: {
        ...baseState.board,
        robberHexId: robberHex.id,
      },
      vertexPieces: {
        [verts[0]!]: { kind: "settlement", playerId: "p1" },
        [verts[2]!]: { kind: "city", playerId: "p2" },
        [robberVerts[0]!]: { kind: "settlement", playerId: "p3" },
      },
      players: {
        ...baseState.players,
        p1: { ...baseState.players.p1!, resources: createEmptyResourceHand() },
        p2: { ...baseState.players.p2!, resources: createEmptyResourceHand() },
        p3: { ...baseState.players.p3!, resources: createEmptyResourceHand() },
      },
      bank: createInitialBank("standard_3_4"),
    };

    const num = targetHex.numberToken!;
    const die1 = Math.min(6, Math.max(1, Math.floor(num / 2)));
    const die2 = num - die1;

    const rolled = applyGameAction(controlled, "p1", { type: "ROLL_DICE" }, NOW, {
      diceRoll: [die1, die2],
    });
    expect(rolled.ok).toBe(true);
    if (!rolled.ok) return;

    const resType =
      targetHex.terrain === "forest"
        ? "lumber"
        : targetHex.terrain === "hills"
          ? "brick"
          : targetHex.terrain === "pasture"
            ? "wool"
            : targetHex.terrain === "fields"
              ? "grain"
              : "ore";

    expect(rolled.state.players.p1!.resources[resType]).toBe(1);
    expect(rolled.state.players.p2!.resources[resType]).toBe(2);
    expect(rolled.state.bank[resType]).toBe(19 - 3);
    expect(rolled.state.lastProduction.some((p) => p.hexId === targetHex.id)).toBe(
      true,
    );

    // If robber sits on a number hex, rolling that hex's number yields nothing on that hex
    if (robberHex.numberToken !== null && robberHex.numberToken !== num) {
      const rNum = robberHex.numberToken;
      const rD1 = Math.min(6, Math.max(1, Math.floor(rNum / 2)));
      const rD2 = rNum - rD1;
      const robberTest = applyGameAction(
        controlled,
        "p1",
        { type: "ROLL_DICE" },
        NOW,
        { diceRoll: [rD1, rD2] },
      );
      expect(robberTest.ok).toBe(true);
      if (robberTest.ok) {
        expect(
          robberTest.state.lastProduction.some((p) => p.hexId === robberHex.id),
        ).toBe(false);
        expect(countResources(robberTest.state.players.p3!.resources)).toBe(0);
      }
    }
  });

  it("enforces bank shortage rule (blocks all when >=2 players affected, grants remainder to 1 player)", () => {
    const baseState = createCompletedSetupState();
    const topo = buildBoardTopology(
      baseState.board.hexes
        .filter((h) => h.terrain !== "sea")
        .map((h) => h.coord),
    );
    const forestHex = baseState.board.hexes.find(
      (h) => h.terrain === "forest" && h.numberToken !== null,
    )!;
    const num = forestHex.numberToken!;
    const die1 = Math.min(6, Math.max(1, Math.floor(num / 2)));
    const die2 = num - die1;
    const verts = topo.hexToVertices[forestHex.id]!;

    // Case A: 2 players need 1+2 = 3 lumber, bank only has 2 -> neither gets lumber
    const multiShortage: GameState = {
      ...baseState,
      bank: { ...createInitialBank("standard_3_4"), lumber: 2 },
      vertexPieces: {
        [verts[0]!]: { kind: "settlement", playerId: "p1" },
        [verts[2]!]: { kind: "city", playerId: "p2" },
      },
      players: {
        ...baseState.players,
        p1: { ...baseState.players.p1!, resources: createEmptyResourceHand() },
        p2: { ...baseState.players.p2!, resources: createEmptyResourceHand() },
        p3: { ...baseState.players.p3!, resources: createEmptyResourceHand() },
      },
    };

    const resA = applyGameAction(multiShortage, "p1", { type: "ROLL_DICE" }, NOW, {
      diceRoll: [die1, die2],
    });
    expect(resA.ok).toBe(true);
    if (!resA.ok) return;
    expect(resA.state.players.p1!.resources.lumber).toBe(0);
    expect(resA.state.players.p2!.resources.lumber).toBe(0);
    expect(resA.state.bank.lumber).toBe(2);

    // Case B: only 1 player affected needing 2 lumber, bank has 1 -> receives 1
    const singleShortage: GameState = {
      ...baseState,
      bank: { ...createInitialBank("standard_3_4"), lumber: 1 },
      vertexPieces: {
        [verts[0]!]: { kind: "city", playerId: "p1" },
      },
      players: {
        ...baseState.players,
        p1: { ...baseState.players.p1!, resources: createEmptyResourceHand() },
        p2: { ...baseState.players.p2!, resources: createEmptyResourceHand() },
        p3: { ...baseState.players.p3!, resources: createEmptyResourceHand() },
      },
    };

    const resB = applyGameAction(
      singleShortage,
      "p1",
      { type: "ROLL_DICE" },
      NOW,
      { diceRoll: [die1, die2] },
    );
    expect(resB.ok).toBe(true);
    if (!resB.ok) return;
    expect(resB.state.players.p1!.resources.lumber).toBe(1);
    expect(resB.state.bank.lumber).toBe(0);
  });

  it("hides opponent hand details in PlayerView while keeping total card count accurate", () => {
    const baseState = createCompletedSetupState();
    const tweaked: GameState = {
      ...baseState,
      players: {
        ...baseState.players,
        p1: {
          ...baseState.players.p1!,
          resources: { lumber: 3, brick: 1, wool: 0, grain: 2, ore: 0 },
        },
        p2: {
          ...baseState.players.p2!,
          resources: { lumber: 0, brick: 0, wool: 1, grain: 0, ore: 4 },
        },
      },
    };

    const viewP1 = projectStateForPlayer(tweaked, "p1");
    expect(viewP1.myResources).toEqual({
      lumber: 3,
      brick: 1,
      wool: 0,
      grain: 2,
      ore: 0,
    });
    const p2Summary = viewP1.players.find((p) => p.playerId === "p2")!;
    expect(p2Summary.resourceCount).toBe(5);
    expect("resources" in p2Summary).toBe(false);
  });
});
