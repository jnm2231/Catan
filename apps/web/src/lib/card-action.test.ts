import { expect, it } from "vitest";
import { cardAction } from "./card-action.js";
import { emptyHand } from "./exchange.js";

it("requires a complete and available bank selection and preserves duplicate resources", () => {
  const bank = { ...emptyHand(), grain: 1, ore: 2 };
  const action = (grain: number, ore: number) =>
    cardAction("year_of_plenty", bank, { ...emptyHand(), grain, ore }, null);
  expect(action(0, 0)).toBeNull();
  expect(action(2, 0)).toBeNull();
  expect(action(1, 2)).toBeNull();
  expect(action(0, 2)).toEqual({ type: "PLAY_YEAR_OF_PLENTY", resources: ["ore", "ore"] });
  expect(action(1, 1)).toEqual({ type: "PLAY_YEAR_OF_PLENTY", resources: ["grain", "ore"] });
});

it("never plays a passive card and requires an explicit monopoly choice", () => {
  const select = (kind: Parameters<typeof cardAction>[0]) => cardAction(kind, emptyHand(), emptyHand(), null);
  expect(select("knight")).toEqual({ type: "PLAY_KNIGHT" });
  expect(select("road_building")).toEqual({ type: "PLAY_ROAD_BUILDING" });
  expect(select("victory_point")).toBeNull();
  expect(select("monopoly")).toBeNull();
  expect(cardAction("monopoly", emptyHand(), emptyHand(), "ore")).toEqual({ type: "PLAY_MONOPOLY", resource: "ore" });
});
