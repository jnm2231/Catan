import type { GameEventType } from "@catan/engine";
import { describe, expect, it } from "vitest";
import { botReadingTime, nextBotWork } from "./bot-scheduler.js";

const start = Date.parse("2026-12-12T12:00:00Z");
function state(...types: GameEventType[]) {
  return {
    revision: 15, activePlayerId: "bot", phase: "MAIN", pendingDiscards: {}, activeTradeOffer: null,
    turnOrder: ["bot", "person", "secondBot"],
    events: types.map((type, i) => ({
      type, id: String(i), playerId: "bot", revision: 15,
      message: type, timestamp: new Date(start).toISOString(),
    })),
    lastRoll: { die1: 2, die2: 3, total: 5, turnNumber: 1, rolledBy: "bot" },
    lastProduction: [],
  } as const;
}

describe("bot presentation windows", () => {
  it("uses the longest visible event once, including production, robber and awards", () => {
    const roll = state("DICE_ROLLED", "RESOURCES_PRODUCED");
    const payout = { ...roll, lastProduction: [{ hexId: "H:0,0", resource: "wool", payouts: { person: 2 } }] } as const;
    const seven = { ...roll, lastRoll: { ...roll.lastRoll, die2: 5, total: 7 } };
    expect(botReadingTime(roll, "normal")).toBe(1_550);
    expect(botReadingTime(payout, "normal")).toBe(2_350);
    expect(botReadingTime(seven, "normal")).toBe(2_050);
    expect(botReadingTime(state("ROAD_PLACED", "LONGEST_ROAD_CHANGED"), "normal")).toBe(2_250);
    expect(botReadingTime(state(), "normal")).toBeLessThan(botReadingTime(state("ROAD_PLACED"), "normal"));
    expect(botReadingTime(payout, "fast")).toBeLessThan(botReadingTime(payout, "normal"));
    expect(botReadingTime(payout, "calm")).toBeGreaterThan(botReadingTime(payout, "normal"));
    expect(nextBotWork(payout, ["bot"], start)?.earliestAt).toBe(start + 2_350);
  });

  it("never schedules humans or finished games, even during a simultaneous discard", () => {
    const game = state("TURN_ENDED");
    expect(nextBotWork(game, ["secondBot"], start)).toBeUndefined();
    expect(nextBotWork({ ...game, phase: "FINISHED" }, ["bot"], start)).toBeUndefined();
    const discard = { ...game, phase: "DISCARD", pendingDiscards: { person: 4 } } as const;
    expect(nextBotWork(discard, ["bot"], start)).toBeUndefined();
  });

  it("gives human recipients time before automatic public responses and keeps the original deadline", () => {
    const empty = { grain: 0, wool: 0, brick: 0, lumber: 0, ore: 0 };
    const game = {
      ...state("TRADE_PROPOSED"),
      activeTradeOffer: {
        id: "trade-15", fromPlayerId: "bot", toPlayerId: null, declinedBy: [],
        requesting: { ...empty, lumber: 1 }, offering: { ...empty, grain: 1 },
      },
    };
    expect(nextBotWork(game, ["bot", "secondBot"], start)).toEqual({ playerId: "secondBot", earliestAt: start + 3500 });
    const replied = { ...game, revision: 16, activeTradeOffer: { ...game.activeTradeOffer, declinedBy: ["secondBot"] } };
    expect(nextBotWork(replied, ["bot", "secondBot"], start + 4_000)?.earliestAt).toBe(start + 11_000);
    expect(nextBotWork(replied, ["bot", "secondBot"], start + 4_000, "fast")?.earliestAt).toBe(start + 7_000);
  });
});
