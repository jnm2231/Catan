import { describe, expect, it } from "vitest";
import { createSeededRng } from "../core/prng.js";
import { generateBoard } from "../board/generator.js";
import { applyGameAction, createInitialGameState } from "./setup.js";
import { getPlayerTradeRates } from "./trade.js";
import type { GameState } from "./types.js";

const NOW = "2026-12-07T00:25:00.000Z";

function createTradeTestState(): GameState {
  const board = generateBoard({
    layoutId: "standard_3_4",
    mode: "fixed",
    seed: "hito8-trade",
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
    seed: "hito8-trade",
    nowIso: NOW,
  });

  const genericPort = board.ports.find((p) => p.kind === "generic")!;
  const specializedPort = board.ports.find((p) => p.kind !== "generic")!;

  return {
    ...base,
    phase: "MAIN",
    setupSubStep: null,
    turnNumber: 1,
    activePlayerId: "p1",
    vertexPieces: {
      [genericPort.vertices[0]]: { kind: "settlement", playerId: "p2" },
      [specializedPort.vertices[0]]: { kind: "city", playerId: "p3" },
    },
    players: {
      ...base.players,
      p1: {
        ...base.players.p1!,
        resources: { lumber: 5, brick: 1, wool: 0, grain: 0, ore: 0 },
      },
      p2: {
        ...base.players.p2!,
        resources: { lumber: 3, brick: 3, wool: 3, grain: 3, ore: 0 },
      },
      p3: {
        ...base.players.p3!,
        resources: { lumber: 2, brick: 2, wool: 2, grain: 2, ore: 2 },
      },
    },
  };
}

describe("@catan/engine maritime & domestic trade (Hito 8)", () => {
  it("computes effective 4:1, 3:1, and 2:1 trade rates from coastal port ownership", () => {
    const state = createTradeTestState();
    const specPort = state.board.ports.find((p) => p.kind !== "generic")!;

    expect(getPlayerTradeRates(state, "p1")).toEqual({
      lumber: 4,
      brick: 4,
      wool: 4,
      grain: 4,
      ore: 4,
    });

    expect(getPlayerTradeRates(state, "p2")).toEqual({
      lumber: 3,
      brick: 3,
      wool: 3,
      grain: 3,
      ore: 3,
    });

    const p3Rates = getPlayerTradeRates(state, "p3");
    expect(p3Rates[specPort.kind as keyof typeof p3Rates]).toBe(2);
    expect(p3Rates.ore).toBe(specPort.kind === "ore" ? 2 : 4);
  });

  it("executes bank & port trades at active player's rate and rejects invalid trades", () => {
    const base = createTradeTestState();
    const specPort = base.board.ports.find((p) => p.kind !== "generic")!;
    const specRes = specPort.kind as "lumber" | "brick" | "wool" | "grain" | "ore";

    // p1 uses 4:1 lumber -> ore
    const res1 = applyGameAction(
      base,
      "p1",
      { type: "TRADE_BANK", give: "lumber", receive: "ore" },
      NOW,
    );
    expect(res1.ok).toBe(true);
    if (res1.ok) expect(res1.newEvents[0]?.message).toContain("por 1 Piedra");
    if (!res1.ok) return;
    expect(res1.state.players.p1!.resources.lumber).toBe(1);
    expect(res1.state.players.p1!.resources.ore).toBe(1);
    expect(res1.state.bank.lumber).toBe(23);
    expect(res1.state.bank.ore).toBe(18);

    // Same-resource trade rejected
    const sameRes = applyGameAction(
      res1.state,
      "p1",
      { type: "TRADE_BANK", give: "lumber", receive: "lumber" },
      NOW,
    );
    expect(sameRes.ok).toBe(false);
    if (!sameRes.ok) expect(sameRes.code).toBe("INVALID_TRADE");

    // Empty bank rejected
    const emptyBank: GameState = {
      ...base,
      bank: { ...base.bank, ore: 0 },
    };
    const resEmpty = applyGameAction(
      emptyBank,
      "p1",
      { type: "TRADE_BANK", give: "lumber", receive: "ore" },
      NOW,
    );
    expect(resEmpty.ok).toBe(false);
    if (!resEmpty.ok) expect(resEmpty.code).toBe("BANK_EMPTY");

    // p3 active turn uses 2:1 specialized port
    const p3Turn: GameState = { ...base, activePlayerId: "p3" };
    const receiveRes = specRes === "ore" ? "grain" : "ore";
    const resPort2 = applyGameAction(
      p3Turn,
      "p3",
      { type: "TRADE_BANK", give: specRes, receive: receiveRes },
      NOW,
    );
    expect(resPort2.ok).toBe(true);
    if (resPort2.ok) {
      expect(resPort2.state.players.p3!.resources[specRes]).toBe(0);
      expect(resPort2.state.players.p3!.resources[receiveRes]).toBe(3);
    }
  });

  it("handles atomic player-to-player proposals, declines, cancellations, and acceptance by non-active players", () => {
    let state = createTradeTestState();

    // Reject overlapping resource or empty side
    const overlap = applyGameAction(
      state,
      "p1",
      {
        type: "PROPOSE_TRADE",
        toPlayerId: null,
        offering: { lumber: 1, brick: 0, wool: 0, grain: 0, ore: 0 },
        requesting: { lumber: 1, brick: 0, wool: 0, grain: 0, ore: 0 },
      },
      NOW,
    );
    expect(overlap.ok).toBe(false);
    if (!overlap.ok) expect(overlap.code).toBe("INVALID_TRADE");

    // p1 proposes 2 lumber for 1 grain to all players
    const prop = applyGameAction(
      state,
      "p1",
      {
        type: "PROPOSE_TRADE",
        toPlayerId: null,
        offering: { lumber: 2, brick: 0, wool: 0, grain: 0, ore: 0 },
        requesting: { lumber: 0, brick: 0, wool: 0, grain: 1, ore: 0 },
      },
      NOW,
    );
    expect(prop.ok).toBe(true);
    if (!prop.ok) return;
    state = prop.state;
    const tradeId = state.activeTradeOffer!.id;

    // Cannot open second offer while one is active
    const dupProp = applyGameAction(
      state,
      "p1",
      {
        type: "PROPOSE_TRADE",
        toPlayerId: "p2",
        offering: { lumber: 1, brick: 0, wool: 0, grain: 0, ore: 0 },
        requesting: { lumber: 0, brick: 0, wool: 1, grain: 0, ore: 0 },
      },
      NOW,
    );
    expect(dupProp.ok).toBe(false);

    // p2 declines -> offer stays open because p3 has not declined
    const dec2 = applyGameAction(
      state,
      "p2",
      { type: "DECLINE_TRADE", tradeId },
      NOW,
    );
    expect(dec2.ok).toBe(true);
    if (!dec2.ok) return;
    state = dec2.state;
    expect(state.activeTradeOffer?.declinedBy).toEqual(["p2"]);
    for (const type of ["ACCEPT_TRADE", "DECLINE_TRADE"] as const) {
      expect(applyGameAction(state, "p2", { type, tradeId }, NOW)).toMatchObject({
        ok: false, code: "INVALID_TRADE", message: "Ya rechazaste esta oferta.",
      });
    }
    expect(state).toEqual(dec2.state);

    // p3 declines -> all eligible declined, offer clears automatically
    const dec3 = applyGameAction(
      state,
      "p3",
      { type: "DECLINE_TRADE", tradeId },
      NOW,
    );
    expect(dec3.ok).toBe(true);
    if (!dec3.ok) return;
    state = dec3.state;
    expect(state.activeTradeOffer).toBeNull();

    // New targeted proposal p1 -> p2: 2 lumber for 1 ore (p2 has 0 ore!)
    const targeted = applyGameAction(
      state,
      "p1",
      {
        type: "PROPOSE_TRADE",
        toPlayerId: "p2",
        offering: { lumber: 2, brick: 0, wool: 0, grain: 0, ore: 0 },
        requesting: { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 1 },
      },
      NOW,
    );
    expect(targeted.ok).toBe(true);
    if (!targeted.ok) return;
    state = targeted.state;
    const tId2 = state.activeTradeOffer!.id;

    // Non-target p3 cannot accept targeted trade
    const wrongTarget = applyGameAction(
      state,
      "p3",
      { type: "ACCEPT_TRADE", tradeId: tId2 },
      NOW,
    );
    expect(wrongTarget.ok).toBe(false);
    if (!wrongTarget.ok) expect(wrongTarget.code).toBe("INVALID_TRADE");

    // p2 lacks 1 ore -> rejected atomically
    const p2Broke = applyGameAction(
      state,
      "p2",
      { type: "ACCEPT_TRADE", tradeId: tId2 },
      NOW,
    );
    expect(p2Broke.ok).toBe(false);
    if (!p2Broke.ok) expect(p2Broke.code).toBe("INSUFFICIENT_RESOURCES");

    // Cancel targeted offer
    const cancelled = applyGameAction(
      state,
      "p1",
      { type: "CANCEL_TRADE", tradeId: tId2 },
      NOW,
    );
    expect(cancelled.ok).toBe(true);
    if (!cancelled.ok) return;
    state = cancelled.state;
    expect(state.activeTradeOffer).toBeNull();

    // Open proposal p1 -> anyone: 2 lumber for 1 ore; p3 accepts cleanly
    const propOpen = applyGameAction(
      state,
      "p1",
      {
        type: "PROPOSE_TRADE",
        toPlayerId: null,
        offering: { lumber: 2, brick: 0, wool: 0, grain: 0, ore: 0 },
        requesting: { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 1 },
      },
      NOW,
    );
    expect(propOpen.ok).toBe(true);
    if (!propOpen.ok) return;
    state = propOpen.state;

    const accepted = applyGameAction(
      state,
      "p3",
      { type: "ACCEPT_TRADE", tradeId: state.activeTradeOffer!.id },
      NOW,
    );
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;
    expect(accepted.state.activeTradeOffer).toBeNull();
    expect(accepted.state.players.p1!.resources.lumber).toBe(3);
    expect(accepted.state.players.p1!.resources.ore).toBe(1);
    expect(accepted.state.players.p3!.resources.lumber).toBe(4);
    expect(accepted.state.players.p3!.resources.ore).toBe(1);
  });
});
