import { expect, test, type Page } from "@playwright/test";
import { watchRoom } from "./watch-room.js";

test("keeps menu actions, code entry and accessible settings usable after rotations", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await page.goto("/");
    const name = page.getByLabel("Tu nombre en la partida");
    await name.fill("Nicolás Fernández Montes");
    for (const [width, height] of [[320, 568], [390, 844], [568, 320], [800, 260], [844, 390], [768, 1024], [1366, 768], [2560, 1440]] as const) {
      await page.setViewportSize({ width, height });
      const join = page.getByRole("button", { name: "Entrar con código" });
      await expect(join).toBeInViewport({ ratio: 1 });
      await join.tap();
      await expect(page.getByLabel("Código de sala")).toBeFocused();
      const back = page.getByRole("button", { name: "Volver", exact: true });
      await expect(back).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => Array.from(document.querySelectorAll(".menu-panel,.menu-field,.wordmark,.menu-actions"))
        .filter((node) => node.scrollWidth > node.clientWidth + 2).map((node) => node.className))).toEqual([]);
      await back.tap();
      await expect(name).toHaveValue("Nicolás Fernández Montes");
    }
    const settings = page.getByRole("button", { name: "Ajustes" });
    await settings.focus();
    await page.keyboard.press("Enter");
    await page.getByTestId("anim-mode-reduced").click();
    await expect(page.getByTestId("anim-mode-reduced")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(settings).toBeFocused();
    await page.reload();
    await settings.tap();
    await expect(page.getByTestId("anim-mode-reduced")).toHaveAttribute("aria-pressed", "true");
  } finally {
    await context.close();
  }
});

test("loads the board after the menu and restores the same seat if its download fails", async ({ page }) => {
  await checkBoardRecovery(page, "js");
});

test("waits for board styles when resuming from home during a slow download", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await checkBoardRecovery(page, "css");
});

async function checkBoardRecovery(page: Page, asset: "js" | "css") {
  const seen = await watchRoom(page);
  let requests = 0;
  let unblock!: () => void;
  const withheld = new Promise<void>((resolve) => { unblock = resolve; });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Delay one actual Vite module, leaving the Worker, lobby and WebSocket live.
  const assetPattern = asset === "js"
    ? /\/(?:assets\/BoardScreen-[\w-]+\.js|src\/components\/BoardScreen\.tsx)(?:\?|$)/
    : /\/(?:assets\/BoardScreen-[\w-]+\.css|src\/styles\/board\.css)(?:\?|$)/;
  await page.route(assetPattern, async (route) => {
    requests++;
    await withheld;
    await route.abort("connectionfailed");
  }, { times: 1 });
  try {
    await page.goto("/");
    await page.getByLabel("Tu nombre en la partida").fill("Mar");
    expect(requests).toBe(0);
    await page.getByRole("button", { name: "Crear nueva partida" }).click();
    await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
    const roomUrl = page.url();
    await expect.poll(() => requests).toBe(1);
    await page.getByTestId("start-game-btn").click();
    await page.getByTestId("confirm-action").click();
    await expect(page.getByText("Preparando el tablero…")).toBeVisible();
    const playerId = seen.view.viewerPlayerId;
    const home = page.getByRole("button", { name: "Volver al inicio" });
    if (asset === "css") {
      await home.click();
      await page.getByTestId("resume-room").click();
      await expect(page).toHaveURL(roomUrl);
      await expect.poll(() => seen.welcomes).toBeGreaterThan(1);
      await expect(page.getByText("Preparando el tablero…")).toBeVisible();
      await expect(page.getByTestId("board-screen")).toHaveCount(0);
    }
    const homePosition = await home.boundingBox();
    unblock();
    await expect(page.getByRole("alert")).toHaveText("No se ha podido cargar el tablero.");
    expect(await home.boundingBox()).toEqual(homePosition);
    await page.getByRole("button", { name: "Volver a cargar" }).click();
    await expect(page.getByTestId("board-screen")).toBeVisible();
    await expect(page).toHaveURL(roomUrl);
    await expect(page.getByTestId("game-player-Mar")).toBeVisible();
    await expect(page.getByTestId("game-player-Mar")).toHaveAttribute("data-player-id", playerId);
    const vertex = page.locator('[data-legal-vertex="true"]').first();
    await expect(vertex).toBeInViewport();
    await vertex.click();
    await expect(page.locator("[data-piece-settlement]")).toHaveCount(1);
    expect(errors).toEqual([]);
  } finally {
    unblock();
  }
}

test("holds the lobby controls still while each optional note fades in", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  await page.getByLabel("Tu nombre en la partida").fill("Alicia");
  await page.getByRole("button", { name: "Crear nueva partida" }).click();
  await expect(page.getByTestId("ws-status")).toHaveText("En vivo");

  const controls = page.locator(".room-invite, .room-heading, .crew-colors, .rules select, .rules input, .room-start button");
  const positions = () => controls.evaluateAll((nodes) => nodes.map((node) => {
    const { x, y, width, height } = node.getBoundingClientRect();
    return [x, y, width, height];
  }));
  const baseline = await positions();
  const limit = page.getByLabel("Número de jugadores");
  const toggle = page.getByLabel("Ladrón amigable");
  const map = page.getByText("Tablero ampliado", { exact: false });
  const robber = page.getByText("El ladrón evita", { exact: false });
  await toggle.check();
  await expect(robber).toBeVisible();
  const location = await robber.boundingBox();
  await limit.selectOption("6");
  await expect(map).toBeInViewport({ ratio: 1 });
  expect(await positions()).toEqual(baseline);
  expect(await robber.boundingBox()).toEqual(location);
  expect(await map.evaluate((node) => {
    const style = getComputedStyle(node);
    return [style.animationName, style.animationDuration, style.transform];
  })).toEqual(["textIn", "0.16s", "none"]);
  await limit.selectOption("4");
  await expect(map).toBeHidden();
  expect(await robber.boundingBox()).toEqual(location);
  await toggle.uncheck();
  await expect(robber).toBeHidden();
  expect(await positions()).toEqual(baseline);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
  await limit.selectOption("6");
  await expect(map).toBeVisible();
  await expect(map).toHaveCSS("animation-name", "none");
  expect(await positions()).toEqual(baseline);
});

test("keeps lobby controls reachable across rotations and guards a solo start", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await page.goto("/");
    await page.getByLabel("Tu nombre en la partida").fill("Nicolás Fernández Montes");
    await page.getByRole("button", { name: "Crear nueva partida" }).tap();
    await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
    const color = page.getByTestId("color-option-terracotta");
    await color.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByTestId("color-option-navy")).toHaveAttribute("aria-checked", "true");
    const start = page.getByTestId("start-game-btn");
    const toggle = page.getByLabel("Ladrón amigable");

    for (const [width, height] of [[320, 568], [390, 844], [568, 320], [800, 260], [844, 390], [768, 1024], [1366, 768]] as const) {
      await page.setViewportSize({ width, height });
      await expect(start).toBeInViewport({ ratio: 1 });
      await toggle.scrollIntoViewIfNeeded();
      await expect(toggle).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => Array.from(document.querySelectorAll(".room-scroll,.crew-list,.rules,.room-foot,.room-invite"))
        .filter((node) => node.scrollWidth > node.clientWidth + 2).map((node) => node.className))).toEqual([]);
      await expect(start).toBeInViewport({ ratio: 1 });
    }
    await start.tap();
    await expect(page.getByRole("dialog")).toContainText("Estás a solas");
    await page.keyboard.press("Escape");
    await expect(start).toBeVisible();
    await start.tap();
    await page.getByTestId("confirm-action").tap();
    await expect(page.getByTestId("board-screen")).toBeVisible();
    const first = page.locator('[data-legal-vertex="true"]').first();
    const initial = await first.getAttribute("data-vertex-id");
    await first.focus();
    for (let step = 0; step < 5; step++) await page.keyboard.press("+");
    await expect.poll(() => first.evaluate((node) => {
      const frame = document.querySelector(".board-fit")!.getBoundingClientRect();
      const ring = node.getBoundingClientRect();
      return ring.top >= frame.top && ring.bottom <= frame.bottom &&
        ring.left >= frame.left && ring.right <= frame.right;
    })).toBe(true);
    await page.keyboard.press("ArrowRight");
    const chosen = page.locator('[data-legal-vertex="true"]:focus');
    await expect(chosen).toHaveCount(1);
    const id = await chosen.getAttribute("data-vertex-id");
    expect(id).not.toBe(initial);
    await expect.poll(() => chosen.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === node;
    })).toBe(true);
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await expect(page.locator(`[data-piece-settlement="${id}"]`)).toHaveCount(1);
    await page.locator('[data-legal-edge="true"]').first().focus();
    await page.keyboard.press("Space");
    await expect(page.locator("[data-piece-road]")).toHaveCount(1);
    await page.locator("[data-legal-vertex]").first().click();
    await page.locator("[data-legal-edge]").first().click();
    await expect(page.getByTestId("roll-dice-btn")).toBeEnabled();
    await expect(page.locator("[data-piece-road]")).toHaveCount(2);
    await expect(page.locator("[data-inspection]")).toHaveCount(0);
    await expect(page.getByTestId("info-toggle-btn")).toHaveAttribute("data-selected", "false");
  } finally {
    await context.close();
  }
});

test("respects display cutouts through touch placement, fullscreen and rotation", async ({ browser, browserName }) => {
  test.skip(browserName !== "chromium", "Requires Chromium safe area emulation");
  const context = await browser.newContext({ hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const vertical = { width: 390, height: 844, top: 47, bottom: 34, left: 0, right: 0 };
  const horizontal = { width: 844, height: 390, top: 0, bottom: 21, left: 47, right: 47 };

  async function check({ width, height, ...insets }: typeof vertical, selector: string) {
    await page.setViewportSize({ width, height });
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets });
    await expect.poll(() => page.evaluate(({ selector, top, left, bottom, right }) => {
      const nodes = [...document.querySelectorAll(selector)];
      if (!nodes.length) return ["missing"];
      return nodes.filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.width && rect.height && (rect.left < left - 1 || rect.top < top - 1 ||
          rect.right > innerWidth - right + 1 || rect.bottom > innerHeight - bottom + 1);
      }).map((node) => node.getAttribute("data-testid") ?? node.tagName);
    }, { selector, ...insets })).toEqual([]);
  }

  try {
    await page.goto("/");
    await page.getByLabel("Tu nombre en la partida").fill("Alicia");
    await check(vertical, "button, input, select");
    await page.getByRole("button", { name: "Crear nueva partida" }).tap();
    await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
    await check(horizontal, '[data-testid="start-game-btn"], [data-testid="ready-toggle-btn"]');
    await page.getByLabel("Ladrón amigable").scrollIntoViewIfNeeded();
    await expect(page.getByLabel("Ladrón amigable")).toBeInViewport({ ratio: 1 });
    await page.getByTestId("start-game-btn").tap();
    await page.getByTestId("confirm-action").tap();
    const controls = ".board-page button, [data-port-id] rect, .game-players, .game-turn-readout";
    const place = page.locator("[data-legal-vertex]").first();
    await expect(place).toBeVisible();
    await check(vertical, controls);
    await place.tap();
    await expect(page.getByTestId("confirm-placement")).toBeVisible();
    await check(horizontal, controls);
    await page.getByTestId("confirm-placement").tap();
    await expect(page.locator("[data-piece-settlement]")).toHaveCount(1);
    await expect(page.getByTestId("info-toggle-btn")).toHaveAttribute("data-selected", "false");
    await page.getByTestId("settings-toggle-btn").tap();
    await check(vertical, "dialog[open]");
    if (await page.evaluate(() => document.fullscreenEnabled)) {
      await page.getByRole("button", { name: "Pantalla completa", exact: true }).tap();
      await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
      await page.getByRole("button", { name: "Salir de pantalla completa" }).tap();
      await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
    }
    await page.keyboard.press("Escape");
    await page.getByTestId("open-build-btn").tap();
    await check(horizontal, "dialog[open]");
  } finally {
    await context.close();
  }
});
