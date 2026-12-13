import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { makePlayerView } from "../../test/player-view.js";
import { Results } from "./Results.js";
import { Turn } from "./Turn.js";

function finished(viewerPlayerId: string) {
  const view = makePlayerView({ phase: "FINISHED", viewerPlayerId, winnerPlayerId: "p2", turnNumber: 87 });
  const players = view.players.map((player) => player.playerId === "p2"
    ? { ...player, victoryPoints: 10, revealedVpCards: 2, cityCount: 2, settlementCount: 2, hasLongestRoad: true }
    : player);
  return { ...view, players };
}

it("leads with the declared winner and explains the final points", () => {
  const view = finished("p1");
  const html = renderToStaticMarkup(createElement(Results, {
    view, host: true, close: vi.fn(), lobby: vi.fn(), leave: vi.fn(),
  }));
  expect(html).toContain("Victoria de Bruno");
  expect(html).toContain("Turno 87");
  expect(html.indexOf("Bruno</strong>")).toBeLessThan(html.indexOf("Alicia</strong>"));
  expect(html).toContain("Ciudades</dt><dd>4 PV");
  expect(html).toContain("Cartas de victoria</dt><dd>2 PV");
  expect(html).toContain("Volver a la sala");
});

it("does not prompt the winner to keep playing after dismissing the results", () => {
  const view = finished("p2");
  const html = renderToStaticMarkup(createElement(Turn, {
    view, mode: "none", dice: null, disabled: false, roll: vi.fn(), history: vi.fn(),
  }));
  expect(html).toContain("Has ganado");
  expect(html).toContain("Fin de partida");
  expect(html).not.toContain("Tu turno");
});
