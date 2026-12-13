import type { GameEvent, GameState } from "@catan/engine";
import { describe, expect, it } from "vitest";
import { acceptsRevision } from "./action-revision.js";

function event(type: GameEvent["type"], revision: number): GameEvent {
  return { id: String(revision), type, revision, message: type, playerId: "a", timestamp: "2026-12-12T12:00:00Z" };
}

const resources = { lumber: 4, wool: 0, grain: 0, brick: 0, ore: 0 };
const state = {
  revision: 12, phase: "MAIN", pendingDiscards: {}, activeTradeOffer: null, events: [],
} satisfies Pick<GameState, "revision" | "phase" | "pendingDiscards" | "activeTradeOffer" | "events">;

describe("action revisions", () => {
  it("only lets the engine evaluate a normal intent for its own revision", () => {
    const action = { type: "END_TURN" } as const;
    expect(acceptsRevision(state, "a", 11, action)).toBe(false);
    expect(acceptsRevision(state, "a", 12, action)).toBe(true);
    expect(acceptsRevision(state, "a", 13, action)).toBe(false);
  });

  it("allows concurrent discards only since the latest roll", () => {
    const discarding = {
      ...state, phase: "DISCARD", pendingDiscards: { b: 4 },
      events: [event("DICE_ROLLED", 2), event("DICE_ROLLED", 10), event("RESOURCES_DISCARDED", 11)],
    } as const;
    const action = { type: "DISCARD_RESOURCES", resources } as const;
    expect(acceptsRevision(discarding, "b", 10, action)).toBe(true);
    expect(acceptsRevision(discarding, "b", 9, action)).toBe(false);
    expect(acceptsRevision(discarding, "a", 10, action)).toBe(false);
  });

  it("keeps answers to a live offer valid when another player declines", () => {
    const trading = {
      ...state, events: [event("TRADE_PROPOSED", 10)],
      activeTradeOffer: {
        id: "trade-10", fromPlayerId: "a", toPlayerId: null, declinedBy: ["c"],
        offering: resources, requesting: { ...resources, lumber: 0, grain: 1 },
      },
    };
    const action = { type: "ACCEPT_TRADE", tradeId: "trade-10" } as const;
    expect(acceptsRevision(trading, "b", 10, action)).toBe(true);
    expect(acceptsRevision(trading, "b", 9, action)).toBe(false);
    expect(acceptsRevision(trading, "b", 10, { ...action, tradeId: "trade-9" })).toBe(false);
    expect(acceptsRevision(state, "b", 10, action)).toBe(false);
  });
});
