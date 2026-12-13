import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { makePlayerView } from "../../test/player-view.js";
import { PayoutSummary } from "./ResourceSummary.js";
import { Turn } from "./Turn.js";

it("totals same material across tiles for each seat and keeps the viewer first", () => {
  const view = makePlayerView({
    viewerPlayerId: "p2",
    lastProduction: [
      { hexId: "H:0,1", resource: "ore", payouts: { p1: 1, p2: 2 } },
      { hexId: "H:1,1", resource: "ore", payouts: { p2: 1 } },
      { hexId: "H:1,0", resource: "grain", payouts: { p1: 1 } },
    ],
  });
  const html = renderToStaticMarkup(createElement(PayoutSummary, { view, message: "Producción" }));
  expect(html.indexOf('data-payout="p2"')).toBeLessThan(html.indexOf('data-payout="p1"'));
  expect(html).toContain("Tú</strong>");
  expect(html).toContain('data-color="navy"');
  expect(html).toContain("+3</b>");
  expect(html.match(/data-resource="ore"/g)).toHaveLength(2);
  expect(html.match(/data-resource="grain"/g)).toHaveLength(1);
});

it("limits crowded rolls to the available space without losing the accessible description", () => {
  const [base] = makePlayerView().players;
  const players = ["Ana", "Bel", "Carlos", "Dani", "Eva", "Fede"].map((name, seatIndex) =>
    ({ ...base!, name, seatIndex, playerId: "p" + seatIndex }));
  const view = makePlayerView({ players, viewerPlayerId: "p5", lastProduction: [{
    hexId: "H:0,1", resource: "grain", payouts: { p1: 1, p2: 1, p3: 1 },
  }, {
    hexId: "H:1,1", resource: "ore", payouts: { p0: 2, p4: 1, p5: 1 },
  }] });
  const message = players.map((player) => player.name).join(" · ");
  const html = renderToStaticMarkup(createElement(PayoutSummary, { view, message }));
  expect(html).toContain('data-payout="p5"');
  expect(html).toContain("y 4 más");
  expect(html).toContain('aria-label="' + message + '"');
});

it.each(["p1", "p2", "p3"])("shows only the projected stolen card in the current revision for %s", (viewerPlayerId) => {
  const view = makePlayerView({
    viewerPlayerId, revision: 3,
    lastSteal: {
      revision: 3, thiefPlayerId: "p1", victimPlayerId: "p2",
      resource: viewerPlayerId === "p3" ? null : "ore",
    },
    events: [{
      type: "RESOURCE_STOLEN", id: "s", revision: 3, timestamp: "2026-12-13T00:00:00.000Z",
      playerId: "p1", message: "Alicia robó una carta a Bruno.",
    }],
  });
  const render = () => renderToStaticMarkup(createElement(Turn, {
    view, mode: "none", dice: null, disabled: false, roll: vi.fn(), history: vi.fn(),
  }));
  const html = render();
  expect(html).toContain('data-lost="p2"');
  expect(html).toContain('data-received="p1"');
  expect(html.includes("Piedra")).toBe(viewerPlayerId !== "p3");
  expect(html.includes('data-resource="ore"')).toBe(viewerPlayerId !== "p3");
  const stale = { ...view, lastSteal: { ...view.lastSteal!, revision: 2 } };
  const old = renderToStaticMarkup(createElement(Turn, {
    view: stale, mode: "none", dice: null, disabled: false, roll: vi.fn(), history: vi.fn(),
  }));
  expect(old).not.toContain('data-testid="steal-summary"');
  expect(old).not.toContain("Piedra");
});
