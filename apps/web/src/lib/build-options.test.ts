import { expect, it } from "vitest";
import { makePlayerView } from "../test/player-view.js";
import { projectOptions } from "./build-options.js";

it("shows the real price even when a supplier is empty and respects legal sites", () => {
  const view = makePlayerView({
    myResources: { lumber: 1, brick: 1, wool: 0, grain: 2, ore: 1 },
    devCardDeckCount: 0,
    legalRoadEdges: ["E:1,0:NE"],
  });
  const [road, settlement, city, card] = projectOptions(view);
  expect(road?.enabled).toBe(true);
  expect(settlement?.hint).toContain("1 de lana");
  expect(city?.hint).toContain("2 de piedra");
  expect(card).toMatchObject({ enabled: false, count: 0, hint: "Mazo agotado" });
  expect(projectOptions({ ...view, legalRoadEdges: [] })[0]?.hint).toBe("Sin posición válida");
  expect(projectOptions({ ...view, activePlayerId: "p2" }).some((option) => option.enabled)).toBe(false);
  expect(projectOptions({ ...view, phase: "PRE_ROLL" })[0]?.hint).toBe("Tira los dados");
});

it("does not turn a development card into a free preview purchase", () => {
  const preview = projectOptions(makePlayerView({ previewTools: { freeBuild: true } }));
  expect(preview[0]?.free).toBe(true);
  expect(preview[3]?.free).toBe(false);
  expect(preview[3]?.enabled).toBe(false);
});
