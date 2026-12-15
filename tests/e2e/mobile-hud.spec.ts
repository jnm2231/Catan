import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  PORTRAIT, LANDSCAPE, SHORT_LANDSCAPE, DESKTOP, RESOURCES, tapBoard, startGame, setup, resolveRobber, roll, capture, grant
} from "./match.js";
import { buildBoardTopology, type EdgeId, type VertexId } from "../../packages/geometry/src/index.js";
import type { PlayerViewDto } from "../../packages/protocol/src/game.js";

async function checkTradePanel(page: Page, title: string, submitId: string) {
  const panel = page.getByRole("dialog", { name: title, exact: true });
  await expect(panel).toBeVisible();
  await expect(panel).toBeInViewport({ ratio: 0.99 });
  await expect(panel).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(panel).toHaveJSProperty("open", true);
  // A mobile viewport and its native dialog can finish a rotation on different frames.
  await expect.poll(() => panel.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element.closest(".board-page")!);
    return {
      width: rect.width <= Math.min(760, innerWidth),
      top: rect.top >= Number.parseFloat(style.paddingTop),
      bottom: rect.bottom <= innerHeight - Number.parseFloat(style.paddingBottom) + 1,
    };
  })).toEqual({ width: true, top: true, bottom: true });
  for (const id of ["close-trade-drawer-btn", submitId]) {
    const control = panel.getByTestId(id);
    await expect(control).toBeInViewport();
    expect(await control.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    })).toBe(true);
  }
}

async function checkDiceFrame(page: Page) {
  const frame = page.locator(".game-turn-readout .dice-stage");
  const parts = frame.locator(".die-pip-tile svg, .dice-total-box");
  await expect(parts).toHaveCount(3);
  // Read every rectangle on the same frame, including when a rotation just changed the layout.
  await expect.poll(() => frame.evaluate((element) => {
    const outer = element.getBoundingClientRect();
    const parts = element.querySelectorAll(".die-pip-tile svg, .dice-total-box");
    return parts.length === 3 && Array.from(parts).every((part) => {
      const inner = part.getBoundingClientRect();
      return inner.x > outer.x + 1 && inner.y > outer.y + 1 &&
        inner.right < outer.right - 1 && inner.bottom < outer.bottom - 1;
    });
  })).toBe(true);
}

// Observe the actual SVG-to-screen mapping, independent of how the camera is implemented.
function projection(world: Locator) {
  return world.evaluate((node) => {
    const matrix = (node as SVGGraphicsElement).getScreenCTM()!;
    return { x: matrix.e, y: matrix.f, scale: matrix.a };
  });
}

async function maskImage(surface: Locator) {
  return surface.evaluate((node) => getComputedStyle(node).maskImage);
}

async function checkLeftPan(page: Page) {
  const svg = page.locator(".board-svg");
  const world = svg.locator("[data-island]");
  const before = await projection(world);
  const mask = await maskImage(svg);
  expect(mask).toContain("linear-gradient");
  const stage = page.getByTestId("hex-board-stage");
  const zoomBefore = Number(await stage.getAttribute("data-zoom-percent"));
  const client = await page.context().newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart", touchPoints: [{ id: 1, x: 370, y: 110 }, { id: 2, x: 430, y: 110 }],
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchMove", touchPoints: [{ id: 1, x: 240, y: 110 }, { id: 2, x: 460, y: 110 }],
  });
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(async () => Number(await stage.getAttribute("data-zoom-percent"))).toBeGreaterThan(zoomBefore);
  await expect(page.locator(".board-fit")).toHaveCSS("box-shadow", "none");
  await expect(svg.locator("[data-island]")).toHaveCount(1);
  const afterPinch = await projection(world);
  expect(afterPinch.scale).toBeGreaterThan(before.scale);
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 270, y: 128 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 135, y: 128 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(async () => (await projection(world)).x - afterPinch.x).toBeCloseTo(-135, 0);
  expect(await maskImage(svg)).toBe(mask);
  await expect(svg).toHaveCSS("padding-left", "0px");
  await expect(svg).toHaveCSS("padding-right", "0px");
  // A drag between cards still reaches the gesture surface, without any zoomed tiles under the controls.
  expect(await svg.evaluate((element) => {
    const [first, second] = document.querySelectorAll(".player-strip-card");
    if (!first || !second) return false;
    const a = first.getBoundingClientRect();
    const b = second.getBoundingClientRect();
    const y = (a.bottom + b.top) / 2;
    return document.elementFromPoint(a.left + a.width / 2, y) === element;
  })).toBe(true);
  await capture(page, "01-tablero-paneo-800x260");
  await client.detach();

  const camera = await projection(world);
  const zoom = await stage.getAttribute("data-zoom-percent");
  await page.setViewportSize(PORTRAIT);
  await expect.poll(() => maskImage(svg)).not.toBe(mask);
  await expect(stage).toHaveAttribute("data-zoom-percent", zoom!);
  await expect.poll(async () => (await projection(world)).scale).not.toBe(camera.scale);
  await page.setViewportSize(SHORT_LANDSCAPE);
  await expect.poll(() => maskImage(svg)).toBe(mask);
  await expect.poll(() => projection(world)).toEqual(camera);
  await page.getByTestId("recenter-board-btn").tap();
  await expect.poll(() => projection(world)).toEqual(before);
  await expect(page.locator(".board-fit")).toHaveCSS("box-shadow", "none");
}

async function simulateSafeInsets(page: Page, left: number, right: number) {
  await page.getByTestId("board-screen").evaluate((element, { left, right }) => {
    element.style.setProperty("--mobile-left", left + "px");
    element.style.setProperty("--mobile-right", right + "px");
    element.style.setProperty("--mobile-top", "11px");
    element.style.setProperty("--mobile-bottom", "9px");
    window.dispatchEvent(new Event("resize"));
  }, { left, right });
  await expect.poll(async () => (await page.getByTestId("recenter-board-btn").boundingBox())?.x).toBe(left);
  const cards = (await page.getByTestId("open-dev-cards-btn").boundingBox())!;
  expect(cards.x + cards.width).toBeLessThanOrEqual(page.viewportSize()!.width - right + 1);
}

async function checkMobileHud(page: Page, landscape: boolean) {
  const screen = page.getByTestId("board-screen");
  for (const id of [
    "game-players-panel", "hex-board-stage", "recenter-board-btn", "turn-controls",
    "open-dev-cards-btn", "open-general-trade-btn", "open-build-btn",
    "history-btn", "info-toggle-btn", "settings-toggle-btn",
    ...RESOURCES.map((res) => "my-resource-" + res),
  ]) {
    const item = screen.getByTestId(id);
    await expect(item).toHaveCount(1);
    await expect(item).toBeInViewport({ ratio: 0.95 });
  }
  await expect(screen.locator(".cmd-main")).toHaveCount(1);
  await expect(screen.locator(".cmd-main")).toBeInViewport({ ratio: 1 });
  if (await screen.locator(".setup-hint").count()) {
    await expect(screen.locator(".setup-hint")).toBeInViewport();
  } else {
    await checkDiceFrame(page);
  }
  await expect(screen.getByTestId("dev-cards-panel")).toBeHidden();
  const players = screen.getByTestId("game-players-panel");
  await expect(players.locator(".player-strip-card")).toHaveCount(3);
  for (const seat of await players.getByRole("button").all()) {
    await expect(seat).toBeInViewport({ ratio: 1 });
  }
  expect(await players.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  const board = await screen.getByTestId("hex-board-stage").boundingBox();
  expect(board?.width).toBe(landscape ? LANDSCAPE.width : PORTRAIT.width);
  expect(board?.height).toBe(landscape ? LANDSCAPE.height : PORTRAIT.height);
  await screen.getByTestId("open-build-btn").tap();
  const build = page.getByRole("dialog", { name: "Construir" });
  await expect(build).toBeInViewport({ ratio: .99 });
  for (const id of ["build-road-btn", "build-settlement-btn", "build-city-btn", "buy-dev-card-btn"]) {
    await expect(build.getByTestId(id)).toBeVisible();
  }
  await capture(page, landscape ? "landscape-projects" : "portrait-projects");
  await build.getByRole("button", { name: "Cerrar" }).tap();
  expect(await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - innerWidth,
    y: document.documentElement.scrollHeight - innerHeight,
  }))).toEqual({ x: 0, y: 0 });
}

test("keeps the live mobile game usable across touch, rotation and desktop", async ({ browser, browserName }) => {
  test.setTimeout(90_000);
  const { host, guest, desktop, players, close } = await startGame(browser);
  try {
    await checkMobileHud(host.page, false);
    await checkMobileHud(guest.page, true);
    await expect(desktop.page.getByTestId("dev-cards-panel")).toBeVisible();
    await expect(desktop.page.getByTestId("recenter-board-btn")).toHaveCount(0);
    await expect(desktop.page.getByTestId("open-dev-cards-btn")).toHaveCount(0);

    const candidate = host.page.locator('[data-legal-vertex="true"]').first();
    await expect(candidate).toHaveAccessibleName(/Colocar poblado/);
    await candidate.tap();
    await expect(host.page.getByTestId("confirm-placement")).toHaveText("Colocar poblado");
    await expect(host.page.locator(".play-spot.is-aimed")).toHaveCount(1);
    expect(host.actions).not.toContain("PLACE_INITIAL_SETTLEMENT");
    await host.page.getByRole("button", { name: "Cancelar", exact: true }).tap();
    await expect(host.page.getByTestId("confirm-placement")).toHaveCount(0);
    expect(host.actions).not.toContain("PLACE_INITIAL_SETTLEMENT");
    await capture(host.page, "setup-portrait");
    await capture(guest.page, "setup-landscape");
    if (browserName === "chromium") {
      const world = host.page.locator(".board-svg [data-island]");
      const initial = await projection(world);
      const svg = (await host.page.locator(".board-svg").boundingBox())!;
      const client = await host.page.context().newCDPSession(host.page);
      const x = Math.round(svg.x + svg.width / 2);
      const y = Math.round(svg.y + svg.height / 2);
      await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 25, y: y + 15 }] });
      await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect.poll(async () => (await projection(world)).x - initial.x).toBeCloseTo(25, 0);
      expect((await projection(world)).y - initial.y).toBeCloseTo(15, 0);
      const stage = host.page.getByTestId("hex-board-stage");
      const zoom = Number(await stage.getAttribute("data-zoom-percent"));
      await client.send("Input.dispatchTouchEvent", {
        type: "touchStart", touchPoints: [{ id: 1, x: x - 15, y }, { id: 2, x: x + 15, y }],
      });
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove", touchPoints: [{ id: 1, x: x - 45, y }, { id: 2, x: x + 45, y }],
      });
      await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect.poll(async () => Number(await stage.getAttribute("data-zoom-percent"))).toBeGreaterThan(zoom);
      expect(host.actions).not.toContain("PLACE_INITIAL_SETTLEMENT");
      await expect(host.page.getByTestId("confirm-placement")).toHaveCount(0);
      // Cancel a stroke at high zoom. The next finger must start a fresh pan
      // and a tap on a visible legal site must still hit that exact site.
      const enlarged = await projection(world);
      expect(enlarged.scale / initial.scale).toBeCloseTo(3, 2);
      await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await client.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
      await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - 40, y }] });
      await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect.poll(async () => (await projection(world)).x - enlarged.x).toBeCloseTo(-40, 0);
      await expect(host.page.getByTestId("confirm-placement")).toHaveCount(0);
      const site = await world.locator("[data-legal-vertex]").evaluateAll((nodes) => {
        for (const node of nodes) {
          const rect = node.getBoundingClientRect();
          const x = rect.x + rect.width / 2;
          const y = rect.y + rect.height / 2;
          const id = node.getAttribute("data-vertex-id");
          if (id && document.elementFromPoint(x, y) === node) return { x, y, id };
        }
        return null;
      });
      if (!site) throw new Error("No legal site visible at 3×");
      await host.page.touchscreen.tap(site.x, site.y);
      await expect(host.page.getByTestId("confirm-placement")).toHaveText("Colocar poblado");
      await expect(world.locator(".is-aimed [data-play-target]")).toHaveAttribute("data-play-target", site.id);
      await host.page.getByRole("button", { name: "Cancelar", exact: true }).tap();
      expect(host.actions).not.toContain("PLACE_INITIAL_SETTLEMENT");
      await host.page.getByTestId("recenter-board-btn").tap();
      await expect.poll(() => projection(world)).toEqual(initial);
      await client.detach();
    }

    await setup(host, guest, desktop);
    await expect(guest.page.getByTestId("roll-dice-btn")).toBeDisabled();
    await expect(guest.page.getByTestId("roll-dice-readout-btn")).toBeDisabled();
    await capture(host.page, "04-turno-por-tirar");
    await roll(host);
    await resolveRobber(host, players);
    await expect(host.page.getByTestId("dice-readout")).toContainText("=");
    await capture(host.page, "portrait-320x568");
    await capture(host.page, "04-turno-para-terminar");
    await capture(guest.page, "landscape-667x320");
    await capture(desktop.page, "desktop-1366x768");

    await host.page.getByTestId("open-general-trade-btn").tap();
    await checkTradePanel(host.page, "Oferta general", "propose-trade-btn");
    await host.page.getByTestId("close-trade-drawer-btn").tap();
    await host.page.getByTestId("open-dev-cards-btn").tap();
    await expect(host.page.getByTestId("dev-cards-panel")).toContainText("Sin cartas");
    const revision = host.view().revision;
    await host.page.setViewportSize(LANDSCAPE);
    await expect(host.page.getByTestId("dev-cards-panel")).toBeVisible();
    await expect(host.page.getByTestId("dev-cards-panel").getByRole("button", { name: "Cerrar" })).toBeInViewport();
    expect(host.view().revision).toBe(revision);
    await host.page.getByTestId("dev-cards-panel").getByRole("button", { name: "Cerrar" }).tap();
    await checkMobileHud(host.page, true);
    await host.page.setViewportSize({ width: 568, height: 300 });
    await checkDiceFrame(host.page);
    await host.page.setViewportSize(SHORT_LANDSCAPE);
    await simulateSafeInsets(host.page, 26, 6);
    if (browserName === "chromium") await checkLeftPan(host.page);
    await simulateSafeInsets(host.page, 6, 26);
    await host.page.getByTestId("open-general-trade-btn").tap();
    await expect(host.page.getByTestId("trade-panel")).toContainText("Oferta general");
    await host.page.getByTestId("close-trade-drawer-btn").tap();
    await host.page.getByTestId("my-resource-lumber").tap();
    await checkTradePanel(host.page, "Banco y puertos", "trade-bank-btn");
    await expect(host.page.getByTestId("trade-rate-lumber")).toBeVisible();
    await host.page.getByTestId("close-trade-drawer-btn").tap();
    await host.page.getByTestId("game-player-Bruno").getByRole("button").tap();
    await host.page.getByTestId("trade-player-Bruno").tap();
    await expect(host.page.getByTestId("trade-panel")).toContainText("Comercio · Bruno");
    await host.page.getByTestId("close-trade-drawer-btn").tap();

    await host.page.getByTestId("end-turn-btn").tap();
    await roll(guest, "readout");
    await resolveRobber(guest, players);
    await guest.page.getByTestId("end-turn-btn").tap();
    await expect(desktop.page.getByTestId("roll-dice-btn")).toBeEnabled();
    await expect(host.page.getByTestId("roll-dice-btn")).toBeDisabled();

    // Reach a real two-digit roll at phone size without replacing the Worker RNG.
    await host.page.getByTestId("board-screen").evaluate((element) => {
      for (const prop of ["--mobile-left", "--mobile-right", "--mobile-top", "--mobile-bottom"]) {
        element.style.removeProperty(prop);
      }
    });
    await host.page.setViewportSize(PORTRAIT);
    await host.page.emulateMedia({ reducedMotion: "no-preference" });
    await host.page.getByTestId("settings-toggle-btn").tap();
    await host.page.getByTestId("anim-mode-full").tap();
    await host.page.getByTestId("settings-popover").getByRole("button", { name: "Cerrar" }).tap();

    let sampledTwoDigitRoll = false;
    let sampledPayout = false;
    for (let turn = 0; turn < 54 && (!sampledTwoDigitRoll || !sampledPayout); turn += 1) {
      const active = players.find((player) => player.view().viewerPlayerId === host.view().activePlayerId)!;
      await roll(active);
      if (!sampledTwoDigitRoll && (active.view().lastRoll?.total ?? 0) >= 10) {
        const readout = host.page.getByTestId("dice-readout");
        await expect(readout).toHaveAttribute("data-dice-animating", "true");
        await checkDiceFrame(host.page);
        await expect(readout).toHaveAttribute("data-dice-animating", "false");
        await expect(host.page.locator(".dice-total-box")).toHaveText(String(active.view().lastRoll!.total));
        await checkDiceFrame(host.page);
        await capture(host.page, "03-dados-total-dos-digitos");
        sampledTwoDigitRoll = true;
      }
      if (!sampledPayout && active.view().lastProduction.some((record) => Object.keys(record.payouts).length)) {
        const { lastProduction, revision } = active.view();
        for (const player of players) {
          await expect.poll(() => player.view().revision).toBe(revision);
          const summary = player.page.locator(".payout-summary");
          await expect(summary).toBeInViewport({ ratio: 1 });
          const ids = await summary.locator("[data-payout]").evaluateAll((nodes) =>
            nodes.map((node) => node.getAttribute("data-payout")!));
          const recipients = [...new Set(lastProduction.flatMap(({ payouts }) => Object.keys(payouts)))];
          expect(ids.sort()).toEqual(recipients.sort());
          if (await summary.getAttribute("data-inline") === "true") {
            await expect(summary.locator("[data-payout]:visible")).toHaveCount(recipients.length);
          }
          expect(await summary.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
          for (const id of ids) {
            const row = summary.locator(`[data-payout="${id}"]`);
            const seat = player.view().players.find((p) => p.playerId === id)!;
            await expect(row.locator(".color-mark")).toHaveAttribute("data-color", seat.color);
            for (const kind of RESOURCES) {
              const amount = lastProduction.reduce((sum, record) =>
                sum + (record.resource === kind ? record.payouts[id] ?? 0 : 0), 0);
              if (amount > 0) {
                await expect(row.locator(`[data-resource="${kind}"]`).locator("..")).toHaveText("+" + amount);
              }
            }
          }
          await capture(player.page, "payout-" + player.page.viewportSize()!.width);
        }
        sampledPayout = true;
      }
      await resolveRobber(active, players);
      if (!sampledTwoDigitRoll || !sampledPayout) {
        const nextTurn = host.view().turnNumber + 1;
        await active.page.getByTestId("end-turn-btn").click();
        await expect.poll(() => host.view().turnNumber).toBe(nextTurn);
      }
    }
    expect(sampledTwoDigitRoll).toBe(true);
    expect(sampledPayout).toBe(true);
  } finally {
    await close();
  }
});

function findRoadPath(view: PlayerViewDto): EdgeId[] {
  const topology = buildBoardTopology(view.board.hexes
    .filter((hex) => hex.terrain !== "sea").map((hex) => hex.coord));
  function search(vertex: VertexId, path: EdgeId[]): EdgeId[] | undefined {
    if (path.length === 5) return path;
    const piece = view.vertexPieces[vertex];
    if (piece && piece.playerId !== view.viewerPlayerId) return undefined;
    for (const edge of topology.vertexToEdges[vertex] ?? []) {
      if (path.includes(edge)) continue;
      const road = view.edgePieces[edge];
      if (road && road.playerId !== view.viewerPlayerId) continue;
      if (path.length === 0 && !road) continue;
      const pair = topology.edgeToVertices[edge];
      const next = pair?.find((end) => end !== vertex);
      if (!next) continue;
      const result = search(next, [...path, edge]);
      if (result) return result;
    }
    return undefined;
  }
  for (const vertex of topology.vertexIds) {
    const path = search(vertex, []);
    if (path) return path;
  }
  throw new Error("No path for longest road");
}

test("uses existing preview tools to verify transactions, discard and public awards on mobile", async ({ browser }) => {
  test.skip(process.env.HEXIA_E2E_PREVIEW !== "1", "Run against the local preview Worker with APP_ENV=preview");
  test.setTimeout(150_000);
  const { host, guest, desktop, players, close } = await startGame(browser);
  const page = host.page;
  try {
    await setup(host, guest, desktop);
    await roll(host);
    await resolveRobber(host, players);
    await grant(host, "lumber", 10);
    await page.getByTestId("my-resource-lumber").tap();
    await checkTradePanel(page, "Banco y puertos", "trade-bank-btn");
    await capture(page, "portrait-bank");
    await page.setViewportSize(SHORT_LANDSCAPE);
    await checkTradePanel(page, "Banco y puertos", "trade-bank-btn");
    await capture(page, "02-banco-800x260-inicio");
    const fields = page.getByTestId("trade-drawer-fields");
    expect(await fields.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
    expect(await fields.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    const rate = host.view().tradeRates.lumber;
    const beforeBank = host.view().myResources;
    await page.getByTestId("trade-rate-lumber").tap();
    await page.getByTestId("trade-receive-ore").tap();
    await expect(page.getByTestId("trade-receive-ore")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("trade-receive-brick")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("trade-receive-ore")).toHaveCSS("background-color", "rgb(255, 246, 223)");
    await capture(page, "02-banco-800x260");
    await page.getByTestId("trade-bank-btn").tap();
    await expect.poll(() => host.view().myResources.lumber).toBe(beforeBank.lumber - rate);
    expect(host.view().myResources.ore).toBe(beforeBank.ore + 1);
    if (await page.getByTestId("close-trade-drawer-btn").isVisible()) {
      await page.getByTestId("close-trade-drawer-btn").tap();
    }

    // Keep a wood card for the public offer and ensure both players must discard
    // on the next seven, even if the knights first steal three cards from Bruno.
    const shortfall = 12 - host.view().myResources.lumber;
    if (shortfall > 0) await grant(host, "lumber", shortfall);
    const request = RESOURCES.find((res) => res !== "lumber" && guest.view().myResources[res] > 0)!;
    expect(request).toBeTruthy();
    await page.getByTestId("game-player-Bruno").getByRole("button").tap();
    await page.getByTestId("trade-player-Bruno").tap();
    await checkTradePanel(page, "Comercio · Bruno", "propose-trade-btn");
    for (let i = 0; i < 11; i++) await page.getByTestId("trade-offer-plus-lumber").tap();
    await page.getByTestId("trade-request-plus-" + request).tap();
    await capture(page, "02-comercio-directo-800x260");
    await page.getByTestId("propose-trade-btn").tap();
    await expect(guest.page.getByTestId("active-trade-offer")).toBeInViewport();
    await capture(guest.page, "landscape-direct-offer");
    const beforeGuest = guest.view().myResources;
    await guest.page.getByTestId("accept-trade-btn").tap();
    await expect.poll(() => guest.view().myResources.lumber).toBe(beforeGuest.lumber + 11);
    expect(guest.view().myResources[request]).toBe(beforeGuest[request] - 1);
    if (await page.getByTestId("close-trade-drawer-btn").isVisible()) {
      await page.getByTestId("close-trade-drawer-btn").tap();
    }

    await page.setViewportSize(PORTRAIT);
    await page.getByTestId("open-general-trade-btn").tap();
    await checkTradePanel(page, "Oferta general", "propose-trade-btn");
    await page.getByTestId("trade-offer-plus-lumber").tap();
    await page.getByTestId("trade-request-plus-" + request).tap();
    await capture(page, "02-oferta-general-vertical");
    await page.getByTestId("propose-trade-btn").tap();
    await expect.poll(() => host.view().activeTradeOffer?.toPlayerId).toBeNull();
    await page.getByTestId("cancel-trade-btn").tap();
    await expect.poll(() => host.view().activeTradeOffer).toBeNull();

    await page.getByTestId("devtools-toggle-btn").tap();
    const freeBuild = page.getByLabel("Construir gratis");
    await freeBuild.tap();
    await expect(freeBuild).toBeChecked();
    await expect.poll(() => host.view().legalRoadEdges.length).toBeGreaterThan(0);
    await page.getByTestId("preview-tools").getByRole("button", { name: "Cerrar" }).tap();
    for (const edge of findRoadPath(host.view())) {
      if (host.view().edgePieces[edge]) continue;
      await page.getByTestId("open-build-btn").tap();
      await page.getByTestId("build-road-btn").tap();
      await tapBoard(page, '[data-legal-edge="true"][data-edge-id="' + edge + '"]');
      await expect(page.locator('[data-piece-road="' + edge + '"]')).toBeAttached();
    }

    for (const player of [host, guest]) {
      const card = player.page.getByTestId("game-player-Alicia");
      await expect(card.getByText("Gran Ruta", { exact: true })).toBeInViewport();
      await expect(player.page.getByTestId("game-player-Bruno").getByText("Gran Ruta")).toHaveCount(0);
    }
    await capture(page, "portrait-longest-road");

    for (const resource of ["wool", "grain", "ore"] as const) await grant(host, resource, 10);
    const knightCards = () => host.view().myDevCards.filter((card) => card.kind === "knight").length;
    const knightsPlayed = () => host.view().players.find(
      (player) => player.playerId === host.view().viewerPlayerId,
    )!.knightsPlayed;
    while (knightCards() < 3) {
      const count = host.view().myDevCards.length;
      await page.getByTestId("open-build-btn").tap();
      await page.getByTestId("buy-dev-card-btn").tap();
      await expect.poll(() => host.view().myDevCards.length).toBe(count + 1);
      if (!host.view().canBuyDevCard && knightCards() < 3) {
        for (const resource of ["wool", "grain", "ore"] as const) await grant(host, resource, 5);
      }
    }

    await page.getByTestId("open-dev-cards-btn").tap();
    const bought = page.getByTestId("dev-card-knight");
    await expect(bought).toBeVisible();
    await expect(bought).toHaveAttribute("data-stack-bucket", "locked");
    await expect(bought.locator(".card-print")).toHaveCount(1);
    await capture(page, "portrait-card-hand");
    await bought.tap();
    await expect(page.getByRole("dialog", { name: "Caballero" })).toContainText("Comprada este turno");
    await expect(page.getByTestId("play-knight-btn")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Caballero" })).toHaveCount(0);
    await expect(page.getByTestId("dev-cards-panel")).toBeVisible();
    const rival = guest.page.getByTestId("game-player-Alicia");
    await expect(rival.getByTestId("seat-development")).toBeVisible();
    await expect(rival.getByTestId("seat-development")).toHaveText(String(host.view().myDevCards.length));
    await expect(rival.getByTestId("seat-knights")).toHaveText("0");
    await expect(guest.page.getByTestId("open-dev-cards-btn")).toHaveAccessibleName("Mis cartas (0)");
    await guest.page.getByTestId("open-dev-cards-btn").tap();
    await expect(guest.page.getByTestId("dev-card-knight")).toHaveCount(0);
    await guest.page.getByTestId("dev-cards-panel").getByRole("button", { name: "Cerrar" }).tap();
    await page.getByTestId("dev-cards-panel").getByRole("button", { name: "Cerrar" }).tap();

    let sawDiscard = false;
    const startedTurn = host.view().turnNumber;
    let checkedTheft = false;
    for (let index = 0; index < 48; index += 1) {
      const active = players.find((player) => player.view().viewerPlayerId === host.view().activePlayerId)!;
      const hand = host.view().myResources;
      if (!sawDiscard && Object.values(hand).reduce((n, count) => n + count, 0) < 9) {
        const pile = RESOURCES.find((resource) => host.view().bank[resource] >= 8)!;
        await grant(host, pile, 8);
      }
      if (active.view().phase === "MAIN") {
        const after = host.view().turnNumber + 1;
        await active.page.getByTestId("end-turn-btn").click();
        await expect.poll(() => host.view().turnNumber).toBe(after);
        continue;
      }
      if (active === host && host.view().turnNumber > startedTurn && knightsPlayed() < 3) {
        const playable = page.locator('[data-testid="dev-card-knight"][data-stack-bucket="playable"]');
        if (knightsPlayed() === 1) {
          await page.setViewportSize(DESKTOP);
          await expect(playable).toHaveAttribute("data-draggable", "true");
          for (const cancel of [true, false]) {
            await playable.hover();
            await page.mouse.down();
            await page.mouse.move(DESKTOP.width / 2, DESKTOP.height / 2, { steps: 6 });
            await expect(page.getByTestId("dev-card-drag-ghost")).toBeVisible();
            if (cancel) await page.keyboard.press("Escape");
            else await capture(page, "desktop-play-knight");
            await page.mouse.up();
            await expect(page.getByTestId("dev-card-drag-ghost")).toBeHidden();
            if (cancel) {
              expect(knightsPlayed()).toBe(1);
              await expect(page.getByRole("dialog", { name: "Caballero" })).toHaveCount(0);
            }
          }
          await expect.poll(knightsPlayed).toBe(2);
          await page.setViewportSize(PORTRAIT);
        } else {
          await page.getByTestId("open-dev-cards-btn").tap();
          if (knightsPlayed() === 0) await playable.tap();
          else await playable.press("Enter");
          const play = page.getByRole("dialog", { name: "Caballero" }).getByRole("button", { name: "Jugar Caballero" });
          await expect(play).toBeEnabled();
          if (knightsPlayed() === 0) await capture(page, "portrait-private-knight");
          await play.tap();
        }
        await expect(page.getByTestId("dev-cards-panel")).toBeHidden();
        await expect.poll(() => host.view().phase).toBe("MOVE_ROBBER");
        await expect(page.getByTestId("robber-panel")).toContainText("Ladrón activo");
        if (knightsPlayed() === 1) await capture(page, "portrait-robber");
        const state = host.view();
        const guestId = guest.view().viewerPlayerId;
        const topology = buildBoardTopology(state.board.hexes
          .filter((hex) => hex.terrain !== "sea").map((hex) => hex.coord));
        const adjacent = topology.vertexIds.filter((id) => state.vertexPieces[id]?.playerId === guestId)
          .flatMap((vertex) => topology.vertexToHexes[vertex] ?? [])
          .find((id) => state.legalRobberHexes.includes(id));
        if (!checkedTheft) {
          expect(adjacent).toBeDefined();
          await desktop.page.emulateMedia({ reducedMotion: "no-preference" });
          await expect(desktop.page.locator("html")).toHaveAttribute("data-motion", "full");
        }
        await tapBoard(page, adjacent ? `[data-legal-robber-hex="${adjacent}"]` : "[data-legal-robber-hex]");
        await expect.poll(() => host.view().phase).not.toBe("MOVE_ROBBER");
        if (!checkedTheft) {
          await page.getByTestId("steal-victim-Bruno").click();
          const hidden = desktop.page.locator('[data-origin="steal"]');
          await expect(hidden).toHaveAttribute("data-animation-flight", "mystery");
          await expect(hidden).toHaveAttribute("data-recipient", state.viewerPlayerId);
          // Frames for three independent sockets can arrive in any order.
          await expect.poll(() => host.view().lastSteal?.revision ?? -1).toBeGreaterThan(state.revision);
          const revision = host.view().lastSteal!.revision;
          await expect.poll(() => players.map((player) => player.view().lastSteal?.revision))
            .toEqual(players.map(() => revision));
          const resource = host.view().lastSteal?.resource;
          expect(resource).toBeTruthy();
          for (const player of players) {
            const receipt = player.page.getByTestId("steal-summary");
            await expect(receipt).toBeInViewport({ ratio: 1 });
            await expect(receipt.locator(`[data-lost="${guestId}"]`)).toContainText("−1");
            await expect(receipt.locator(`[data-received="${state.viewerPlayerId}"]`)).toContainText("+1");
            if (player === desktop) {
              expect(player.view().lastSteal?.resource).toBeNull();
              await expect(receipt.locator("[data-resource]")).toHaveCount(0);
              await expect(receipt).not.toHaveAttribute("aria-label", /Carta robada/);
            } else {
              await expect(player.page.locator("html")).toHaveAttribute("data-motion", "reduced");
              await expect(player.page.locator('[data-origin="steal"]')).toHaveCount(0);
              await expect(receipt.locator("..")).toHaveCSS("animation-name", "none");
              expect(player.view().lastSteal?.resource).toBe(resource);
              await expect(receipt.locator("[data-resource]")).toHaveAttribute("data-resource", resource!);
            }
          }
          await Promise.all([capture(page, "steal-host"), capture(guest.page, "steal-guest"),
            capture(desktop.page, "steal-observer")]);
          await desktop.page.emulateMedia({ reducedMotion: "reduce" });
          checkedTheft = true;
        } else if (host.view().phase === "STEAL_ROBBER") {
          await page.locator('[data-testid^="steal-victim-"]').first().click();
        }
        await expect(page.getByTestId("roll-dice-btn")).toBeEnabled();
      }
      await roll(active);
      const together = !sawDiscard && active.view().phase === "DISCARD";
      const chosen = RESOURCES.find((key) => host.view().myResources[key] > 0)!;
      if (together) {
        expect(active.view().pendingDiscards[guest.view().viewerPlayerId]).toBeGreaterThan(0);
        await page.getByTestId("discard-plus-" + chosen).tap();
        await page.keyboard.press("Escape");
        await expect(page.getByTestId("confirm-discard-btn")).toBeDisabled();
      }
      await resolveRobber(active, [guest, host, desktop], async (player) => {
        if (player === host && together) {
          await expect.poll(() => host.view().pendingDiscards[guest.view().viewerPlayerId]).toBeUndefined();
          await expect(page.getByTestId("discard-count")).toHaveText(/^1 de /);
          await capture(page, "portrait-discard");
          await page.setViewportSize(SHORT_LANDSCAPE);
          await expect(page.getByTestId("discard-plus-ore")).toBeInViewport();
          await capture(page, "landscape-discard");
          await page.getByTestId("discard-minus-" + chosen).tap();
          await page.setViewportSize(PORTRAIT);
          sawDiscard = true;
        }
      });
      if (sawDiscard && knightsPlayed() === 3) break;
    }
    expect(sawDiscard).toBe(true);
    expect(knightsPlayed()).toBe(3);
    expect(checkedTheft).toBe(true);
    for (const { page: viewer } of [host, guest]) {
      const owner = viewer.getByTestId("game-player-Alicia");
      await expect(owner.getByTestId("seat-knights")).toBeInViewport({ ratio: 1 });
      await expect(owner.getByTestId("seat-knights")).toHaveText("3");
      await expect(owner.getByTestId("seat-development")).toHaveText(String(host.view().myDevCards.length));
      await expect(owner.getByText("Gran Ejército", { exact: true })).toBeVisible();
      await expect(owner.getByText("Gran Ejército", { exact: true })).toBeInViewport();
      await expect(owner.getByText("Gran Ruta", { exact: true })).toBeInViewport();
      await expect(viewer.getByTestId("game-player-Bruno").getByText("Gran Ejército")).toHaveCount(0);
    }
    await capture(guest.page, "landscape-public-awards");
  } finally {
    await close();
  }
});
