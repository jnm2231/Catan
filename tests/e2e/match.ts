import { expect, type Browser, type Page } from "@playwright/test";
import type { PlayerViewDto } from "../../packages/protocol/src/game.js";

export const PORTRAIT = { width: 320, height: 568 };
export const LANDSCAPE = { width: 667, height: 320 };
export const SHORT_LANDSCAPE = { width: 800, height: 260 };
export const DESKTOP = { width: 1366, height: 768 };
export const RESOURCES = ["lumber", "brick", "wool", "grain", "ore"] as const;

export function observeGame(page: Page) {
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

export type Player = ReturnType<typeof observeGame>;

export async function tapBoard(page: Page, selector: string) {
  const matches = page.locator(selector);
  await expect(matches.first()).toBeAttached();
  // A rotation can move the camera between the hit test and pointer dispatch.
  await page.evaluate(() => new Promise<void>((done) =>
    requestAnimationFrame(() => requestAnimationFrame(() => done()))));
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

export async function startGame(browser: Browser) {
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

export async function setup(host: Player, guest: Player, desktop: Player) {
  for (const player of [host, guest, desktop, desktop, guest, host]) {
    await expect(player.page.getByTestId("turn-banner")).toContainText("Tu turno");
    const before = player.actions.length;
    await tapBoard(player.page, '[data-legal-vertex="true"]');
    await expect.poll(() => player.actions.slice(before)).toEqual(["PLACE_INITIAL_SETTLEMENT"]);
    await expect.poll(() => player.view().setupSubStep, {
      message: "The settlement tap sends an action for the active player",
    }).toBe("PLACE_ROAD");
    await tapBoard(player.page, '[data-legal-edge="true"]');
    await expect.poll(() => player.view().setupSubStep).not.toBe("PLACE_ROAD");
  }
  await expect(host.page.getByTestId("roll-dice-btn")).toBeEnabled();
}

export async function resolveRobber(active: Player, players: Player[], onDiscard?: (player: Player) => Promise<void>) {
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

export async function roll(player: Player, input: "button" | "readout" = "button") {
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
    if (player.view().phase === "MAIN") {
      await expect(page.getByTestId("end-turn-btn")).toBeDisabled();
    } else {
      await expect(page.getByTestId("phase-status")).toBeVisible();
      await expect(page.getByTestId("end-turn-btn")).toHaveCount(0);
    }
    await page.touchscreen.tap(x, y);
    expect(actions.filter((action) => action === "END_TURN")).toHaveLength(beforeEnds);
  } else {
    await main.click();
    await expect(main).toBeHidden();
  }
  expect(actions.filter((action) => action === "ROLL_DICE")).toHaveLength(beforeRolls + 1);
  expect(player.view().lastRoll?.turnNumber).toBe(player.view().turnNumber);
}

export async function capture(page: Page, name: string) {
  const directory = process.env.HEXIA_MOBILE_SCREENSHOTS;
  if (!directory) return;
  await expect(page.getByTestId("animation-overlay")).toHaveCount(0);
  await expect(page.locator(".dice-total-box.is-concealed")).toHaveCount(0);
  await page.evaluate(() => new Promise<void>((done) =>
    requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await page.screenshot({ path: directory + "/" + name + ".png" });
}

export async function grant(host: Player, resource: (typeof RESOURCES)[number], amount: number) {
  const page = host.page;
  const before = host.view().myResources[resource];
  const tools = page.getByTestId("preview-tools");
  await page.getByTestId("devtools-toggle-btn").tap();
  await tools.getByLabel("Recurso").selectOption(resource);
  await tools.getByLabel("Cantidad").fill(String(amount));
  await tools.getByRole("button", { name: "Añadir a mi mano" }).tap();
  await expect.poll(() => host.view().myResources[resource]).toBe(before + amount);
  await tools.getByRole("button", { name: "Cerrar" }).tap();
}

export async function expectEvent(page: Page, description: string | RegExp) {
  await page.getByTestId("history-btn").click();
  const log = page.getByTestId("action-log");
  await expect(log).toBeVisible();
  await expect(log).toContainText(description);
  await log.getByRole("button", { name: "Cerrar" }).click();
  await expect(log).toBeHidden();
}
