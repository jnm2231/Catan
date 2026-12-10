import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AwardGrantAnimation } from "../animations/AwardGrantAnimation.js";
import { type AwardKind, BoardAwardCards } from "./BoardAwardCards.js";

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

  it("applies pending/landed classes on BoardAwardCards and renders award announcements for recipient and rivals", () => {
    const pendingHtml = renderToStaticMarkup(
      createElement(BoardAwardCards, {
        view: state,
        pendingAwardKinds: new Set<AwardKind>(["road"]),
      }),
    );
    expect(pendingHtml).toContain("is-pending-flight");

    const landedHtml = renderToStaticMarkup(
      createElement(BoardAwardCards, {
        view: state,
        recentlyLandedKinds: new Set<AwardKind>(["road"]),
      }),
    );
    expect(landedHtml).toContain("is-award-landed");

    const animHtml = renderToStaticMarkup(
      createElement(AwardGrantAnimation, {
        awards: [
          {
            id: "aw-1",
            kind: "road",
            recipientPlayerId: "p1",
            previousHolderId: null,
            recipientName: "Alicia",
            recipientColor: "terracotta",
            count: 5,
            isViewer: true,
            originPoint: null,
            showcasePoint: { x: 400, y: 300 },
            targetPoint: { x: 60, y: 140 },
            delayMs: 0,
            enterMs: 280,
            holdMs: 1100,
            flightMs: 700,
          },
          {
            id: "aw-2",
            kind: "army",
            recipientPlayerId: "p2",
            previousHolderId: "p1",
            recipientName: "Bruno",
            recipientColor: "navy",
            count: 4,
            isViewer: false,
            originPoint: { x: 60, y: 140 },
            showcasePoint: { x: 400, y: 300 },
            targetPoint: { x: 320, y: 70 },
            delayMs: 320,
            enterMs: 280,
            holdMs: 1100,
            flightMs: 700,
          },
        ],
        onArrive: () => {},
        onDone: () => {},
      }),
    );
    expect(animHtml).toContain("¡Obtienes Gran Ruta!");
    expect(animHtml).toContain("Bruno arrebata Gran Ejército");
    expect(animHtml).toContain("5 tramos");
    expect(animHtml).toContain("4 caballeros");
  });

  it("renders compact inline award cards for a rival player so all viewers see who owns each card", () => {
    const rivalHtml = renderToStaticMarkup(
      createElement(BoardAwardCards, {
        view: state,
        playerId: "p2",
        compact: true,
        pendingAwardKinds: new Set<AwardKind>(["army"]),
      }),
    );
    expect(rivalHtml).toContain("player-award-p2-army");
    expect(rivalHtml).toContain("Gran Ejército");
    expect(rivalHtml).toContain("is-pending-flight");
    expect(rivalHtml).not.toContain("Gran Ruta");

    const emptyHtml = renderToStaticMarkup(
      createElement(BoardAwardCards, {
        view: state,
        playerId: "p3",
        compact: true,
      }),
    );
    expect(emptyHtml).toBe("");
  });
});
