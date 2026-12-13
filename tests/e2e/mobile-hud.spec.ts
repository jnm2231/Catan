import { expect, test, type Browser, type Page } from "@playwright/test";
import { buildBoardTopology, type EdgeId, type VertexId } from "../../packages/geometry/src/index.js";
import type { PlayerViewDto } from "../../packages/protocol/src/game.js";

const PORTRAIT = { width: 320, height: 568 };
const LANDSCAPE = { width: 667, height: 320 };
const SHORT_LANDSCAPE = { width: 800, height: 260 };
const DESKTOP = { width: 1366, height: 768 };
const RESOURCES = ["lumber", "brick", "wool", "grain", "ore"] as const;

function observeGame(page: Page) {
  let latest: PlayerViewDto | undefined;
  const actions: string[] = [];

  page.on("websocket", (socket) => {
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string" || payload === "pong") return;
      const packet = JSON.parse(payload) as { gameView?: PlayerViewDto };
      if (packet.gameView) latest = packet.gameView;
    });
    socket.on("framesent", ({ payload }) => {
      if (typeof payload !== "string" || payload === "ping") return;
      const packet = JSON.parse(payload) as { action?: { type: string } };
      if (packet.action) actions.push(packet.action.type);
    });
  });

  return {
    page,
    actions,
    view() {
      if (!latest) throw new Error("Missing authoritative player view");
      return latest;
    },
  };
}

type Player = ReturnType<typeof observeGame>;

async function tapBoard(page: Page, selector: string) {
  const matches = page.locator(selector);
  await expect(matches.first()).toBeAttached();
  const hit = await matches.evaluateAll((nodes) => {
    for (const [index, node] of nodes.entries()) {
      const rect = node.getBoundingClientRect();
      const x = Math.round(rect.x + rect.width / 2);
      const y = Math.round(rect.y + rect.height / 2);
      if (document.elementFromPoint(x, y) === node) {
        return { index, x, y, isLine: node instanceof SVGLineElement };
      }
    }
    return null;
  });
  if (!hit) throw new Error("No accessible board target for " + selector);
  const target = matches.nth(hit.index);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  if (hit.isLine) {
    // Vertical SVG lines have zero layout width, but their stroke is clickable.
    if (touch) await page.touchscreen.tap(hit.x, hit.y);
    else await page.mouse.click(hit.x, hit.y);
  } else if (touch) {
    await target.tap();
  } else {
    await target.click();
  }
  if (touch) {
    const confirm = page.getByTestId("confirm-placement");
    await expect(confirm).toBeInViewport({ ratio: 1 });
    await confirm.tap();
    await expect(confirm).toHaveCount(0);
  }
}

async function startGame(browser: Browser) {
  const contexts = await Promise.all([
    browser.newContext({ viewport: PORTRAIT, isMobile: true, hasTouch: true, reducedMotion: "reduce" }),
    browser.newContext({ viewport: LANDSCAPE, isMobile: true, hasTouch: true, reducedMotion: "reduce" }),
    browser.newContext({ viewport: DESKTOP, reducedMotion: "reduce" }),
  ]);
  const players = (await Promise.all(contexts.map((context) => context.newPage()))).map(observeGame);
  const host = players[0]!;
  const guest = players[1]!;
  const desktop = players[2]!;
  try {
    await host.page.goto("/");
    await host.page.getByLabel("Tu nombre en la partida").fill("Alicia");
    await host.page.getByLabel("Capacidad de la sala").selectOption("3");
    await host.page.getByRole("button", { name: "Crear nueva partida" }).click();
    await host.page.waitForURL(/\/room\/[A-Z0-9]{6}$/);
    for (const [player, name] of [[guest, "Bruno"], [desktop, "Clara"]] as const) {
      await player.page.goto(host.page.url());
      await player.page.getByLabel("Elige tu nombre para entrar").fill(name);
      await player.page.getByRole("button", { name: "Unirse a la sala" }).click();
      await expect(player.page.getByTestId("ws-status")).toHaveText("En vivo");
    }
    await host.page.getByLabel("Generación del tablero").selectOption("fixed");
    await host.page.getByLabel("Orden inicial aleatorio").uncheck();
    await host.page.getByLabel("Puntos para la victoria").selectOption("15");
    await host.page.getByTestId("start-game-btn").click();
    for (const { page } of players) await expect(page.getByTestId("board-screen")).toBeVisible();
    return { players, host, guest, desktop, close: () => Promise.all(contexts.map((c) => c.close())) };
  } catch (error) {
    await Promise.all(contexts.map((c) => c.close()));
    throw error;
  }
}

async function setup(host: Player, guest: Player, desktop: Player) {
  for (const player of [host, guest, desktop, desktop, guest, host]) {
    await expect(player.page.getByTestId("turn-banner")).toContainText("Tu turno");
    await tapBoard(player.page, '[data-legal-vertex="true"]');
    await expect.poll(() => player.view().setupSubStep, {
      message: "The settlement tap sends an action for the active player",
    }).toBe("PLACE_ROAD");
    await tapBoard(player.page, '[data-legal-edge="true"]');
    await expect.poll(() => player.view().setupSubStep).not.toBe("PLACE_ROAD");
  }
  await expect(host.page.getByTestId("roll-dice-btn")).toBeEnabled();
}

async function resolveRobber(active: Player, players: Player[], onDiscard?: (player: Player) => Promise<void>) {
  if (active.view().phase === "DISCARD") {
    for (const player of players) {
      const required = active.view().pendingDiscards[player.view().viewerPlayerId];
      if (required === undefined) continue;
      const panel = player.page.getByRole("dialog", { name: "Descartar recursos" });
      await expect(panel).toBeVisible();
      await onDiscard?.(player);
      await expect(panel.getByTestId("discard-count")).toHaveText(`0 de ${required}`);
      let remaining = required;
      for (const resource of RESOURCES) {
        const count = Math.min(player.view().myResources[resource], remaining);
        for (let index = 0; index < count; index += 1) {
          await panel.getByTestId("discard-plus-" + resource).click();
        }
        remaining -= count;
      }
      await expect(panel.getByTestId("discard-count")).toHaveText(`${required} de ${required}`);
      await expect(panel.locator('[data-testid^="discard-plus-"]:enabled')).toHaveCount(0);
      await panel.getByTestId("confirm-discard-btn").click();
    }
    await expect.poll(() => active.view().phase).toBe("MOVE_ROBBER");
  }
  if (active.view().phase === "MOVE_ROBBER") {
    await expect(active.page.getByTestId("robber-panel")).toContainText("Mueve el ladrón");
    await tapBoard(active.page, "[data-legal-robber-hex]");
    await expect.poll(() => active.view().phase).not.toBe("MOVE_ROBBER");
  }
  if (active.view().phase === "STEAL_ROBBER") {
    await active.page.locator('[data-testid^="steal-victim-"]').first().click();
  }
  await expect(active.page.getByTestId("end-turn-btn")).toBeEnabled();
}

async function roll(player: Player, input: "button" | "readout" = "button") {
  const { page, actions } = player;
  const main = page.getByTestId("roll-dice-btn");
  await expect(main).toBeEnabled();
  const beforeRolls = actions.filter((action) => action === "ROLL_DICE").length;
  const beforeEnds = actions.filter((action) => action === "END_TURN").length;
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  if (touch) {
    const faces = page.getByTestId("roll-dice-readout-btn");
    await expect(faces).toBeEnabled();
    await expect(main).toHaveClass(/btn-primary/);
    const mainRect = (await (input === "readout" ? faces.locator("svg").first() : main).boundingBox())!;
    const x = Math.round(mainRect.x + mainRect.width / 2);
    const y = Math.round(mainRect.y + mainRect.height / 2);
    if (input === "readout") await faces.locator("svg").first().tap();
    else await main.tap();

    // A real second touch, even if the Worker has already changed the label.
    await expect(main).toBeHidden();
    const end = page.getByTestId("end-turn-btn");
    await expect(end).toBeDisabled();
    await page.touchscreen.tap(x, y);
    expect(actions.filter((action) => action === "END_TURN")).toHaveLength(beforeEnds);
  } else {
    await main.click();
    await expect(main).toBeHidden();
  }
  expect(actions.filter((action) => action === "ROLL_DICE")).toHaveLength(beforeRolls + 1);
}

async function checkTradePanel(page: Page, title: string, submitId: string) {
  const panel = page.getByRole("dialog", { name: title, exact: true });
  await expect(panel).toBeVisible();
  await expect(panel).toBeInViewport({ ratio: 0.99 });
  await expect(panel).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const areas = await panel.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const board = element.closest(".board-page")!;
    const style = getComputedStyle(board);
    return {
      width: rect.width,
      top: rect.top,
      bottom: rect.bottom,
      safeTop: Number.parseFloat(style.paddingTop),
      safeBottom: innerHeight - Number.parseFloat(style.paddingBottom),
    };
  });
  expect(areas.width).toBeLessThanOrEqual(Math.min(760, page.viewportSize()!.width));
  expect(areas.top).toBeGreaterThanOrEqual(areas.safeTop);
  await expect(panel).toHaveJSProperty("open", true);
  expect(areas.bottom).toBeLessThanOrEqual(areas.safeBottom + 1);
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

async function checkLeftPan(page: Page) {
  const svg = page.locator(".board-svg");
  const world = svg.locator(":scope > g").first();
  const before = await world.getAttribute("transform");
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
  const afterPinch = await world.getAttribute("transform");
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 270, y: 128 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 135, y: 128 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(world).not.toHaveAttribute("transform", afterPinch!);
  const panX = (value: string | null) => Number(value?.match(/translate\((-?[\d.]+)/)?.[1]);
  expect(panX(await world.getAttribute("transform"))).toBeLessThan(panX(afterPinch));
  await expect(svg).toHaveCSS("padding-left", "0px");
  await expect(svg).toHaveCSS("padding-right", "0px");
  // A position inside the old clipped strip and between the player cards.
  expect(await svg.evaluate((element) => {
    const [first, second] = document.querySelectorAll(".player-strip-card");
    if (!first || !second) return false;
    const a = first.getBoundingClientRect();
    const b = second.getBoundingClientRect();
    const y = (a.bottom + b.top) / 2;
    return document.elementFromPoint(a.left + a.width / 2, y)?.closest("svg") === element;
  })).toBe(true);
  await capture(page, "01-tablero-paneo-800x260");
  await client.detach();

  const camera = await world.getAttribute("transform");
  const viewport = await svg.getAttribute("viewBox");
  await page.setViewportSize(PORTRAIT);
  await expect(svg).not.toHaveAttribute("viewBox", viewport!);
  await expect(world).toHaveAttribute("transform", camera!);
  await page.setViewportSize(SHORT_LANDSCAPE);
  await expect(svg).toHaveAttribute("viewBox", viewport!);
  await expect(world).toHaveAttribute("transform", camera!);
  await page.getByTestId("recenter-board-btn").tap();
  await expect(world).toHaveAttribute("transform", before!);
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
    "game-topbar", "game-players-panel", "hex-board-stage", "recenter-board-btn",
    "dice-readout", "open-dev-cards-btn", "open-bank-trade-btn",
    "build-road-btn", "build-settlement-btn", "build-city-btn", "buy-dev-card-btn",
    ...RESOURCES.map((res) => "my-resource-" + res),
  ]) {
    const item = screen.getByTestId(id);
    await expect(item).toHaveCount(1);
    await expect(item).toBeInViewport({ ratio: 0.95 });
  }
  await expect(screen.locator(".mobile-turn-action")).toHaveCount(1);
  await expect(screen.locator(".mobile-turn-action")).toBeInViewport();
  await checkDiceFrame(page);
  await expect(screen.getByTestId("dev-cards-panel")).toBeHidden();
  await expect(screen.getByTestId("open-general-trade-btn")).toHaveCount(1);
  if (landscape) {
    await expect(screen.getByTestId("mobile-trade-btn")).toBeHidden();
    await expect(screen.getByTestId("open-general-trade-btn")).toBeVisible();
    await expect(screen.getByTestId("board-sidebar").getByText("Oferta general")).toHaveCount(0);
    const board = await screen.getByTestId("hex-board-stage").boundingBox();
    expect(board?.width).toBe(LANDSCAPE.width);
    expect(board?.height).toBe(LANDSCAPE.height);
  } else {
    await expect(screen.getByTestId("mobile-trade-btn")).toBeInViewport();
    await expect(screen.getByTestId("open-general-trade-btn")).toBeHidden();
    const players = screen.getByTestId("game-players-panel");
    expect(await players.evaluate((el) => el.scrollWidth)).toBeGreaterThan(PORTRAIT.width - 12);
  }
  expect(await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - innerWidth,
    y: document.documentElement.scrollHeight - innerHeight,
  }))).toEqual({ x: 0, y: 0 });
}

async function capture(page: Page, name: string) {
  const directory = process.env.HEXIA_MOBILE_SCREENSHOTS;
  if (!directory) return;
  await expect(page.getByTestId("animation-overlay")).toHaveCount(0);
  await expect(page.locator(".dice-total-box.is-concealed")).toHaveCount(0);
  await page.evaluate(() => new Promise<void>((done) =>
    requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await page.screenshot({ path: directory + "/" + name + ".png" });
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
      const world = host.page.locator(".board-svg > g").first();
      const initial = await world.getAttribute("transform");
      const svg = (await host.page.locator(".board-svg").boundingBox())!;
      const client = await host.page.context().newCDPSession(host.page);
      const x = Math.round(svg.x + svg.width / 2);
      const y = Math.round(svg.y + svg.height / 2);
      await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 25, y: y + 15 }] });
      await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect(world).not.toHaveAttribute("transform", initial!);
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
      await host.page.getByTestId("recenter-board-btn").tap();
      await expect(world).toHaveAttribute("transform", initial!);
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

    await host.page.getByTestId("mobile-trade-btn").tap();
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
    await host.page.getByTestId("open-bank-trade-btn").tap();
    await checkTradePanel(host.page, "Banco y puertos", "trade-bank-btn");
    await expect(host.page.getByTestId("trade-rate-lumber")).toBeVisible();
    await host.page.getByTestId("close-trade-drawer-btn").tap();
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
    await host.page.getByTestId("settings-toggle-btn").tap();

    let sampledTwoDigitRoll = false;
    for (let turn = 0; turn < 54 && !sampledTwoDigitRoll; turn += 1) {
      const active = players.find((player) => player.view().viewerPlayerId === host.view().activePlayerId)!;
      await roll(active);
      if ((active.view().lastRoll?.total ?? 0) >= 10) {
        const readout = host.page.getByTestId("dice-readout");
        await expect(readout).toHaveAttribute("data-dice-animating", "true");
        await checkDiceFrame(host.page);
        await expect(readout).toHaveAttribute("data-dice-animating", "false");
        await expect(host.page.locator(".dice-total-box")).toHaveText(String(active.view().lastRoll!.total));
        await checkDiceFrame(host.page);
        await capture(host.page, "03-dados-total-dos-digitos");
        sampledTwoDigitRoll = true;
      }
      await resolveRobber(active, players);
      if (!sampledTwoDigitRoll) {
        const nextTurn = host.view().turnNumber + 1;
        await active.page.getByTestId("end-turn-btn").click();
        await expect.poll(() => host.view().turnNumber).toBe(nextTurn);
      }
    }
    expect(sampledTwoDigitRoll).toBe(true);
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
  async function grant(resource: (typeof RESOURCES)[number], amount: number) {
    const before = host.view().myResources[resource];
    const tools = page.getByTestId("preview-tools");
    await page.getByTestId("devtools-toggle-btn").tap();
    await tools.getByLabel("Recurso").selectOption(resource);
    await tools.getByLabel("Cantidad").fill(String(amount));
    await tools.getByRole("button", { name: "Añadir a mi mano" }).tap();
    await expect.poll(() => host.view().myResources[resource]).toBe(before + amount);
    await page.getByTestId("devtools-toggle-btn").tap();
  }
  try {
    await setup(host, guest, desktop);
    await roll(host);
    await resolveRobber(host, players);
    await grant("lumber", 10);
    await page.getByTestId("open-bank-trade-btn").tap();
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
    if (shortfall > 0) await grant("lumber", shortfall);
    const request = RESOURCES.find((res) => res !== "lumber" && guest.view().myResources[res] > 0)!;
    expect(request).toBeTruthy();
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
    await page.getByTestId("mobile-trade-btn").tap();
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
    await page.getByTestId("devtools-toggle-btn").tap();
    for (const edge of findRoadPath(host.view())) {
      if (host.view().edgePieces[edge]) continue;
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

    for (const resource of ["wool", "grain", "ore"] as const) await grant(resource, 10);
    const knightCards = () => host.view().myDevCards.filter((card) => card.kind === "knight").length;
    const knightsPlayed = () => host.view().players.find(
      (player) => player.playerId === host.view().viewerPlayerId,
    )!.knightsPlayed;
    while (knightCards() < 3) {
      const count = host.view().myDevCards.length;
      await page.getByTestId("buy-dev-card-btn").tap();
      await expect.poll(() => host.view().myDevCards.length).toBe(count + 1);
      if (!host.view().canBuyDevCard && knightCards() < 3) {
        for (const resource of ["wool", "grain", "ore"] as const) await grant(resource, 5);
      }
    }

    await page.getByTestId("open-dev-cards-btn").tap();
    await expect(page.getByTestId("dev-card-knight")).toBeVisible();
    await expect(guest.page.getByTestId("open-dev-cards-btn")).toHaveText("Mis cartas (0)");
    await guest.page.getByTestId("open-dev-cards-btn").tap();
    await expect(guest.page.getByTestId("dev-card-knight")).toHaveCount(0);
    await guest.page.getByTestId("dev-cards-panel").getByRole("button", { name: "Cerrar" }).tap();
    await page.getByTestId("dev-cards-panel").getByRole("button", { name: "Cerrar" }).tap();

    let sawDiscard = false;
    const startedTurn = host.view().turnNumber;
    for (let index = 0; index < 48; index += 1) {
      const active = players.find((player) => player.view().viewerPlayerId === host.view().activePlayerId)!;
      const hand = host.view().myResources;
      if (!sawDiscard && Object.values(hand).reduce((n, count) => n + count, 0) < 9) {
        const pile = RESOURCES.find((resource) => host.view().bank[resource] >= 8)!;
        await grant(pile, 8);
      }
      if (active.view().phase === "MAIN") {
        const after = host.view().turnNumber + 1;
        await active.page.getByTestId("end-turn-btn").click();
        await expect.poll(() => host.view().turnNumber).toBe(after);
        continue;
      }
      if (active === host && host.view().turnNumber > startedTurn && knightsPlayed() < 3) {
        await page.getByTestId("open-dev-cards-btn").tap();
        await page.locator('[data-testid="dev-card-knight"][data-stack-bucket="playable"]').tap();
        const play = page.getByRole("dialog").getByRole("button", { name: "Jugar Caballero" });
        await expect(play).toBeEnabled();
        if (knightsPlayed() === 0) await capture(page, "portrait-private-knight");
        await play.tap();
        await expect(page.getByTestId("dev-cards-panel")).toBeHidden();
        await expect.poll(() => host.view().phase).toBe("MOVE_ROBBER");
        await expect(page.getByTestId("robber-panel")).toContainText("Ladrón activo");
        if (knightsPlayed() === 1) await capture(page, "portrait-robber");
        await tapBoard(page, "[data-legal-robber-hex]");
        await expect.poll(() => host.view().phase).not.toBe("MOVE_ROBBER");
        if (host.view().phase === "STEAL_ROBBER") {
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
    for (const { page: viewer } of [host, guest]) {
      const owner = viewer.getByTestId("game-player-Alicia");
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
