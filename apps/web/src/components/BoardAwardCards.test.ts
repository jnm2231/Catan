import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BoardAwardCards } from "./BoardAwardCards.js";

const state = {
  viewerPlayerId: "p1",
  longestRoadHolderId: "p1",
  longestRoadLength: 6,
  largestArmyHolderId: "p2",
  largestArmySize: 3,
};

describe("board award cards", () => {
  it("only overlays the viewer's cards, with their public counts and points", () => {
    const road = renderToStaticMarkup(createElement(BoardAwardCards, { view: state }));
    expect(road).toContain("Gran Ruta");
    expect(road).toContain("6 tramos");
    expect(road).toContain("+2 PV");
    expect(road).not.toContain("Gran Ejército");
    const army = renderToStaticMarkup(createElement(BoardAwardCards, { view: { ...state, viewerPlayerId: "p2" } }));
    expect(army).toContain("Gran Ejército");
    expect(army).toContain("3 caballeros");
    expect(army).not.toContain("Gran Ruta");
  });

  it("shows both cards if the viewer owns both and removes a transferred card", () => {
    const both = { ...state, largestArmyHolderId: "p1" };
    expect(renderToStaticMarkup(createElement(BoardAwardCards, { view: both })).match(/\+2 PV/g)).toHaveLength(2);
    const transferred = { ...both, longestRoadHolderId: "p3" };
    expect(renderToStaticMarkup(createElement(BoardAwardCards, { view: transferred }))).not.toContain("Gran Ruta");
  });
});
