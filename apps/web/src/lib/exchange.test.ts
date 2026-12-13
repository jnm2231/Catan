import { describe, expect, it } from "vitest";
import { adjustExchange, covers, emptyExchange, emptyHand, handSize, suggestedBankPair } from "./exchange.js";

describe("trade composer", () => {
  it("keeps the two sides exclusive and bounded without changing earlier drafts", () => {
    const start = emptyExchange();
    const offer = adjustExchange(start, "offering", "grain", 4, 2);
    const request = adjustExchange(offer, "requesting", "grain", 1, 8);
    expect(handSize(start.offering)).toBe(0);
    expect(offer.offering.grain).toBe(2);
    expect(handSize(request.offering)).toBe(0);
    expect(request.requesting.grain).toBe(1);
    expect(handSize(adjustExchange(request, "requesting", "grain", -3, 8).requesting)).toBe(0);
    expect(covers({ ...emptyHand(), grain: 1 }, offer.offering)).toBe(false);
  });

  it("picks the best usable port, skips empty bank piles and never selects the same type", () => {
    const view = {
      bank: { ...emptyHand(), grain: 2, brick: 1 },
      tradeRates: { lumber: 4, brick: 2, wool: 4, grain: 4, ore: 4 } as const,
      myResources: { ...emptyHand(), lumber: 4, brick: 2 },
    };
    expect(suggestedBankPair(view)).toEqual({ give: "brick", receive: "grain" });
    expect(suggestedBankPair({ ...view, bank: { ...emptyHand(), brick: 1 } }))
      .toEqual({ give: "lumber", receive: "brick" });
  });
});
