import { expect, test, type Page } from "@playwright/test";
import { capture, expectEvent, observeGame, resolveRobber, roll, setup } from "./match.js";

const SIZES = [
  [941, 601], [1024, 768], [1366, 768], [1920, 1080], [2560, 1440],
] as const;

async function checkLayout(page: Page, width: number, height: number, count: number) {
  await page.setViewportSize({ width, height });
  const screen = page.getByTestId("board-screen");
  await expect(screen).not.toHaveClass(/is-mobile-hud/);
  await expect(screen.locator(".player-strip-card")).toHaveCount(count);
  await expect(screen.locator(".inventory-card")).toHaveCount(5);
  await expect(screen.getByTestId("action-log")).toHaveCount(0);
  await expect(screen.getByTestId("build-panel")).toHaveCount(0);
  await expect(screen.getByTestId("open-general-trade-btn")).toHaveCount(1);
  await expect(screen.getByTestId("recenter-board-btn")).toHaveCount(0);

  // The SVG camera refits after the DOM has received its new size.
  await expect.poll(() => screen.evaluate((root) => {
    const issues: string[] = [];
    const rect = (selector: string) => root.querySelector(selector)!.getBoundingClientRect();
    const inside = (a: DOMRect, b: DOMRect) => a.left >= b.left - 1 && a.right <= b.right + 1 &&
      a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    const overlaps = (a: DOMRect, b: DOMRect) => a.right > b.left + 1 && b.right > a.left + 1 &&
      a.bottom > b.top + 1 && b.bottom > a.top + 1;
    const bounded = (selector: string, parent: string) => {
      const area = rect(parent);
      for (const element of root.querySelectorAll(selector)) {
        const box = element.getBoundingClientRect();
        if (!inside(box, area) || !box.width || !box.height) issues.push(selector + " outside " + parent);
      }
    };
    const separate = (selector: string) => {
      const boxes = Array.from(root.querySelectorAll(selector), (el) => el.getBoundingClientRect());
      for (const [i, a] of boxes.entries()) {
        if (boxes.slice(i + 1).some((b) => overlaps(a, b))) issues.push(selector + " overlap " + i);
      }
    };
    const doc = document.documentElement;
    if (doc.scrollHeight > innerHeight + 1 || doc.scrollWidth > innerWidth + 1) issues.push("page scroll");
    const stage = rect(".board-stage");
    if (stage.width !== innerWidth || stage.height !== innerHeight) issues.push("stage");
    const dock = rect(".bottom-hud-bar");
    if (Math.abs(dock.left + dock.right - innerWidth) > 2 || dock.width < innerWidth * .88) issues.push("dock");
    const regions = ".game-topbar, .game-players, .board-sidebar, .bottom-hud-bar, .board-fit";
    bounded(regions, ".board-stage");
    separate(regions);
    bounded(".game-turn-readout, .card-shelf", ".board-sidebar");
    separate(".game-turn-readout, .card-shelf");
    bounded(".player-strip-card", ".game-players");
    bounded('[data-testid="seat-development"], [data-testid="seat-knights"]', ".game-players");
    separate(".player-strip-card");
    for (const card of root.querySelectorAll(".player-strip-card")) {
      const line = card.getBoundingClientRect();
      if (Math.abs(line.left - rect(".game-players").left) > 1) issues.push("player column");
      for (const label of card.querySelectorAll(".seat-name, .seat-count, .seat-score, .seat-count > span")) {
        if (!inside(label.getBoundingClientRect(), line)) issues.push("overflow " + label.className);
      }
    }
    bounded(".inventory-card, .cmd-main, .cmd", ".bottom-hud-bar");
    separate(".inventory-card, .cmd-main, .cmd");
    // The terrain uses clipped symbols. Its unpainted source extends past the coast.
    bounded("[data-port-id] rect, [data-layer=ocean] path", ".board-fit");
    for (const control of root.querySelectorAll(".cmd, .inventory-card, .table-tools button")) {
      if (control.scrollWidth > control.clientWidth + 1) issues.push("text " + control.textContent);
    }
    return issues;
  }), { message: count + " players at " + width + " × " + height }).toEqual([]);
}

for (const seats of [3, 6]) {
  test("fits the island, controls and " + seats + " players at desktop sizes and large text", async ({ browser }) => {
    const contexts = await Promise.all(Array.from({ length: seats }, (_, i) =>
      browser.newContext({ deviceScaleFactor: i === 0 && seats === 6 ? 2 : 1, reducedMotion: "reduce" })));
    try {
      const players = (await Promise.all(contexts.map((context) => context.newPage()))).map(observeGame);
      const host = players[0]!;
      const { page } = host;
      await page.goto("/");
      await page.getByLabel("Tu nombre en la partida").fill("Alicia");
      await page.getByLabel("Capacidad de la sala").selectOption(String(seats));
      await page.getByRole("button", { name: "Crear nueva partida" }).click();
      await page.waitForURL(/\/room\/[A-Z0-9]{6}$/);
      for (const [i, player] of players.slice(1).entries()) {
        const guest = player.page;
        await guest.goto(page.url());
        await guest.getByLabel("Elige tu nombre para entrar").fill(i ? "Jugador " + (i + 2) : "Bruno");
        await guest.getByRole("button", { name: "Unirse a la sala" }).click();
        await expect(guest.getByTestId("ws-status")).toHaveText("En vivo");
      }
      await page.getByLabel("Generación del tablero").selectOption("fixed");
      await page.getByLabel("Orden inicial aleatorio").uncheck();
      await page.getByTestId("start-game-btn").click();
      for (const player of players) {
        await expect(player.page.getByTestId("board-screen")).toBeVisible();
        await expect(player.page.getByTestId("ws-status")).toHaveText("En vivo");
      }
      if (seats === 3) {
        await setup(host, players[1]!, players[2]!);
        await roll(host);
        await resolveRobber(host, players);
        await expectEvent(page, "Colocación inicial completada");
      }
      await page.getByTestId("info-toggle-btn").click();
      await expect(page.getByTestId("selection-inspector")).toBeInViewport({ ratio: .99 });
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("selection-inspector")).toBeHidden();
      await expect(page.getByTestId("info-toggle-btn")).toBeFocused();

      for (const [width, height] of SIZES) {
        await checkLayout(page, width, height, seats);
        await capture(page, "hud-" + seats + "p-" + width + "x" + height);
        if (seats === 3) {
          await page.getByTestId("my-resource-ore").click();
          const trade = page.getByTestId("trade-panel");
          await expect(trade).toBeInViewport({ ratio: .99 });
          await expect(page.getByTestId("trade-rate-ore")).toHaveAttribute("aria-pressed", "true");
          await page.getByTestId("trade-tab-players").click();
          await expect(trade).toBeInViewport({ ratio: .99 });
          await expect(page.getByTestId("propose-trade-btn")).toBeInViewport({ ratio: .99 });
          await page.getByTestId("close-trade-drawer-btn").click();
          await expect(trade).toBeHidden();
        }
      }
      await page.getByTestId("settings-toggle-btn").click();
      await page.getByTestId("hud-scale-xlarge").click();
      await page.keyboard.press("Escape");
      for (const [width, height] of SIZES.slice(0, 3)) {
        await checkLayout(page, width, height, seats);
      }
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });
}
