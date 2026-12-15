import { expect, test, type Browser, type Page } from "@playwright/test";
import { buildBoardTopology } from "../../packages/geometry/src/index.js";
import { watchRoom, type ObservedRoom } from "./watch-room.js";
import type { RoomInfo } from "../../packages/protocol/src/rooms.js";

const PREVIEW = process.env.HEXIA_E2E_PREVIEW === "1";
const RESOURCES = ["lumber", "brick", "wool", "grain", "ore"] as const;
const LAND_TO_RESOURCE = {
  forest: "lumber", hills: "brick", pasture: "wool", fields: "grain", mountains: "ore",
} as const;

async function makeRoom(browser: Browser, capacity: string, isMobile = false) {
  const context = await browser.newContext({
    isMobile, hasTouch: isMobile,
    viewport: isMobile ? { width: 360, height: 640 } : { width: 1366, height: 768 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const seen = await watchRoom(page);
  await page.goto("/");
  await page.getByLabel("Tu nombre en la partida").fill("Alicia");
  await page.getByLabel("Capacidad de la sala").selectOption(capacity);
  await page.getByRole("button", { name: "Crear nueva partida" }).click();
  await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
  return { context, page, seen };
}

async function capture(page: Page, name: string) {
  const folder = process.env.HEXIA_BOT_SCREENSHOTS;
  if (folder) await page.screenshot({ path: folder + "/" + name + ".png" });
}

async function setBots(page: Page, seen: ObservedRoom, count: number) {
  await page.getByLabel("Cantidad de bots").selectOption(String(count));
  await expect.poll(() => seen.room.players.filter((player) => player.isBot).length).toBe(count);
}

async function joinLobby(page: Page, url: string) {
  await page.goto(url);
  await page.getByLabel("Elige tu nombre para entrar").fill("Bruno");
  await page.getByRole("button", { name: "Unirse a la sala" }).click();
  await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
}

async function placeHumanSetup(page: Page) {
  await page.locator('[data-legal-vertex="true"]').first().click();
  await expect(page.locator('[data-legal-edge="true"]').first()).toBeAttached();
  await page.locator('[data-legal-edge="true"]').first().click();
}

async function discardAsHuman(page: Page, seen: ObservedRoom) {
  const view = seen.view;
  let remaining = view.pendingDiscards[view.viewerPlayerId] ?? 0;
  const confirm = page.getByTestId("confirm-discard-btn");
  for (const resource of RESOURCES) {
    const amount = Math.min(remaining, view.myResources[resource]);
    for (let index = 0; index < amount; index += 1) {
      await page.getByTestId("discard-plus-" + resource).click();
    }
    remaining -= amount;
  }
  await confirm.click();
  await expect(confirm).toBeHidden();
}

async function playHumanRoll(page: Page, seen: ObservedRoom) {
  await page.getByTestId("roll-dice-btn").click();
  await expect.poll(() => seen.view.phase).not.toBe("PRE_ROLL");
  if (seen.view.phase === "DISCARD" && seen.view.pendingDiscards[seen.view.viewerPlayerId]) {
    await discardAsHuman(page, seen);
  }
  if (seen.view.phase === "DISCARD") {
    await expect.poll(() => seen.view.phase, { timeout: 15_000 }).toBe("MOVE_ROBBER");
  }
  if (seen.view.phase === "MOVE_ROBBER") {
    await page.locator("[data-legal-robber-hex]").first().click({ force: true });
    await expect.poll(() => seen.view.phase).not.toBe("MOVE_ROBBER");
  }
  if (seen.view.phase === "STEAL_ROBBER") {
    await page.locator('[data-testid^="steal-victim-"]').first().click();
  }
  await expect(page.getByTestId("end-turn-btn")).toBeEnabled();
}

async function waitForHumanTurn(page: Page, seen: ObservedRoom) {
  for (let step = 0; step < 12; step += 1) {
    await expect.poll(() => {
      const view = seen.view;
      return view.phase === "PRE_ROLL" && view.activePlayerId === view.viewerPlayerId ||
        view.phase === "DISCARD" && (view.pendingDiscards[view.viewerPlayerId] ?? 0) > 0;
    }, { timeout: 40_000 }).toBe(true);

    if (seen.view.phase === "PRE_ROLL") return;
    await discardAsHuman(page, seen);
  }
  throw new Error("Bot rotation did not reach the human turn");
}

async function offerToBot(page: Page, seen: ObservedRoom) {
  const view = seen.view;
  const land = view.board.hexes.filter((hex) => hex.terrain !== "sea");
  const topology = buildBoardTopology(land.map((hex) => hex.coord));
  const hexes = new Map(land.map((hex) => [hex.id, hex]));
  const candidates = seen.room.players.filter((player) => player.isBot).flatMap((player) => {
    const vertex = topology.vertexIds.find(
      (id) => view.vertexPieces[id]?.playerId === player.playerId && !seen.initialReverse.vertexPieces[id],
    );
    if (!vertex) return [];
    const resources = new Set((topology.vertexToHexes[vertex] ?? []).flatMap((id) => {
      const hex = hexes.get(id);
      if (!hex || hex.terrain === "sea" || hex.terrain === "desert" || hex.terrain === "gold") return [];
      return [LAND_TO_RESOURCE[hex.terrain]];
    }));
    return [...resources].map((resource) => ({ player, resource }));
  });
  expect(candidates.length).toBeGreaterThan(0);
  for (const { player, resource } of candidates.slice(0, 5)) {
    const give = RESOURCES.find((candidate) => candidate !== resource)!;
    if (seen.view.myResources[give] < 7) {
      await page.getByTestId("devtools-toggle-btn").click();
      const preview = page.getByTestId("preview-tools");
      const before = seen.view.myResources[give];
      await preview.getByLabel("Recurso").selectOption(give);
      await preview.getByLabel("Cantidad").fill("7");
      await preview.getByRole("button", { name: "Añadir a mi mano" }).click();
      await expect.poll(() => seen.view.myResources[give]).toBe(before + 7);
      await preview.getByRole("button", { name: "Cerrar" }).click();
    }

    await page.getByTestId("game-player-" + player.name).getByRole("button").click();
    await page.getByTestId("trade-player-" + player.name).click();
    for (let index = 0; index < 7; index += 1) await page.getByTestId("trade-offer-plus-" + give).click();
    await page.getByTestId("trade-request-plus-" + resource).click();
    const before = seen.view.myResources[resource];
    const revision = seen.view.revision;
    await page.getByTestId("propose-trade-btn").click();
    await expect.poll(() => seen.view.revision).toBeGreaterThanOrEqual(revision + 2);
    if (seen.view.myResources[resource] === before + 1) {
      expect(seen.view.events.some((event) =>
        event.type === "TRADE_COMPLETED" && event.revision > revision,
      )).toBe(true);
      return;
    }
  }
  throw new Error("None of the bots accepted an affordable offer");
}

test.describe("Bots experimentales", () => {
  test.skip(!PREVIEW, "Run with the preview Worker");
  test("entra desde móvil, ajusta bots y juega varias rondas con tres bots", async ({ browser }) => {
    test.setTimeout(150_000);
    const { context, page, seen } = await makeRoom(browser, "4", true);
    try {
      const selector = page.getByLabel("Cantidad de bots");
      await expect(selector).toHaveValue("0");
      await expect(selector.locator('option[value="4"]')).toBeDisabled();
      await setBots(page, seen, 3);
      await selector.scrollIntoViewIfNeeded();
      await capture(page, "01-bots-lobby-vertical");
      for (const bot of seen.room.players.filter((player) => player.isBot)) {
        const row = page.getByTestId("player-row-" + bot.name);
        await expect(row.getByText("Bot", { exact: true })).toBeVisible();
        await expect(row.getByText("Listo", { exact: true })).toBeVisible();
        await expect(row.getByRole("button", { name: "Hacer anfitrión" })).toHaveCount(0);
      }
      await page.setViewportSize({ width: 800, height: 350 });
      await setBots(page, seen, 1);
      await expect(page.getByTestId("start-game-btn")).toBeDisabled();
      await expect(page.getByText("Con bots, este tablero necesita al menos 3 jugadores.")).toBeVisible();
      await seen.send({ type: "LOBBY_START_GAME" });
      await expect(page.getByTestId("error-banner")).toContainText("al menos 3");
      await setBots(page, seen, 0);
      await setBots(page, seen, 3);
      const pace = page.getByLabel("Ritmo de los bots");
      await expect(pace).toHaveValue("normal");
      await pace.selectOption("fast");
      await expect.poll(() => seen.room.config.botPace).toBe("fast");
      await selector.scrollIntoViewIfNeeded();
      await capture(page, "02-bots-lobby-horizontal");
      expect(new Set(seen.room.players.map((player) => player.name)).size).toBe(4);
      expect(new Set(seen.room.players.map((player) => player.color)).size).toBe(4);

      await page.getByLabel("Orden inicial aleatorio").uncheck();
      await page.getByLabel("Generación del tablero").selectOption("fixed");
      await page.getByTestId("start-game-btn").click();
      await page.setViewportSize({ width: 1366, height: 768 });
      await expect(page.getByTestId("board-screen")).toBeVisible();
      await expect(page.getByTestId("board-screen")).toHaveAttribute("data-pace", seen.room.config.botPace);
      await seen.send({ type: "LOBBY_SET_BOTS", count: 0 });
      await expect(page.getByTestId("error-banner")).toContainText("sala de espera");
      expect(seen.room.players.filter((player) => player.isBot)).toHaveLength(3);
      await page.getByTestId("error-banner").getByRole("button", { name: "Cerrar aviso" }).click();

      await placeHumanSetup(page);
      await expect.poll(() => Object.keys(seen.view.vertexPieces).length, { timeout: 25_000 }).toBe(7);
      await placeHumanSetup(page);
      await expect(page.getByTestId("roll-dice-btn")).toBeEnabled();
      expect(Object.keys(seen.view.edgePieces)).toHaveLength(8);

      await playHumanRoll(page, seen);
      await offerToBot(page, seen);
      await capture(page, "03-bots-partida");
      expect(seen.view).not.toHaveProperty("devCardDeck");
      for (const player of seen.view.players) {
        expect(player).not.toHaveProperty("resources");
        expect(player).not.toHaveProperty("devCards");
      }

      const playerId = seen.view.viewerPlayerId;
      const firstTurn = seen.view.turnNumber;
      await page.getByTestId("end-turn-btn").click();
      await page.reload();
      await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
      await waitForHumanTurn(page, seen);
      expect(seen.view.viewerPlayerId).toBe(playerId);
      expect(seen.view.turnNumber).toBe(firstTurn + 4);
      await playHumanRoll(page, seen);
      await page.getByTestId("end-turn-btn").click();
      await waitForHumanTurn(page, seen);
      expect(seen.view.turnNumber).toBe(firstTurn + 8);
      const rolls = seen.view.rollHistory;
      expect(new Set(rolls.map((roll) => roll.turnNumber)).size).toBe(rolls.length);
      expect(new Set(rolls.map((roll) => roll.rolledBy)).size).toBe(4);
    } finally {
      await context.close();
    }
  });

  test("mantiene el selector bajo el dedo al añadir y quitar plazas", async ({ browser }) => {
    const { context, page, seen } = await makeRoom(browser, "6", true);
    try {
      const selector = page.getByLabel("Cantidad de bots");
      const pace = page.getByLabel("Ritmo de los bots");
      await expect(pace).toBeDisabled();
      await selector.scrollIntoViewIfNeeded();
      await selector.focus();
      const position = await selector.boundingBox();
      const movements = await page.evaluateHandle(() => {
        const snapshots: string[][] = [];
        const list = document.querySelector(".crew-list")!;
        new MutationObserver(() => {
          snapshots.push(Array.from(document.querySelectorAll<HTMLElement>("[data-flow]"))
            .filter((node) => node.getAnimations().some((a) =>
              a.effect instanceof KeyframeEffect && a.effect.getKeyframes().some((frame) => frame.transform)))
            .map((node) => node.className));
        }).observe(list, { childList: true });
        return snapshots;
      });
      for (const reduced of [false, true]) {
        await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
        await expect(page.locator("html")).toHaveAttribute("data-motion", reduced ? "reduced" : "full");
        for (const count of [5, 0]) {
          await setBots(page, seen, count);
          await expect(selector).toHaveValue(String(count));
          if (count === 0) await expect(pace).toBeDisabled();
          else await expect(pace).toBeEnabled();
          await expect(selector).toBeFocused();
          const shifted = await movements.evaluate((items) => items.at(-1));
          if (reduced) expect(shifted).toEqual([]);
          else expect(shifted).toContain("crew-colors");
          expect(shifted).not.toContain("room-config");
          await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
          expect(await selector.boundingBox()).toEqual(position);
        }
      }
    } finally {
      await context.close();
    }
  });

  test("permite cinco bots con un solo anfitrión y conserva el tablero ampliado", async ({ browser }) => {
    const { context, page, seen } = await makeRoom(browser, "6");
    try {
      const fifth = page.getByLabel("Cantidad de bots").locator('option[value="5"]');
      await expect(fifth).toBeEnabled();
      await setBots(page, seen, 5);
      await expect(page.getByLabel("Número de jugadores").locator('option[value="5"]')).toBeDisabled();
      expect(new Set(seen.room.players.map((p) => p.name)).size).toBe(6);
      expect(new Set(seen.room.players.map((p) => p.color)).size).toBe(6);
      await page.reload();
      await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
      await expect(page.getByLabel("Cantidad de bots")).toHaveValue("5");
      await page.getByLabel("Orden inicial aleatorio").uncheck();
      await expect.poll(() => seen.room.config.randomTurnOrder).toBe(false);
      await page.getByTestId("start-game-btn").click();
      await expect(page.getByTestId("board-screen")).toBeVisible();
      expect(seen.view.board.layoutId).toBe("extended_5_6");
      expect(seen.view.players).toHaveLength(6);
      await placeHumanSetup(page);
      await expect.poll(() => Object.keys(seen.view.vertexPieces).length).toBeGreaterThan(1);
    } finally {
      await context.close();
    }
  });

  test("rechaza permisos, conserva plazas concurrentes y admite juego mixto ampliado", async ({ browser, request }) => {
    const { context, page, seen } = await makeRoom(browser, "6");
    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    const guestSeen = await watchRoom(guest);
    try {
      await joinLobby(guest, page.url());
      await expect(guest.getByLabel("Cantidad de bots")).toBeDisabled();
      await guestSeen.send({ type: "LOBBY_SET_BOTS", count: 1 });
      await expect(guest.getByTestId("error-banner")).toContainText("Solo el anfitrión");
      await expect(page.getByLabel("Cantidad de bots").locator('option[value="5"]')).toBeDisabled();
      await seen.send({ type: "LOBBY_SET_BOTS", count: 5 });
      await expect(page.getByTestId("error-banner")).toContainText("hasta 4 bots");
      await setBots(page, seen, 4);
      await page.getByLabel("Ritmo de los bots").selectOption("calm");
      await expect(guest.getByLabel("Ritmo de los bots")).toHaveValue("calm");
      await expect(guest.getByLabel("Ritmo de los bots")).toBeDisabled();
      const bot = seen.room.players.find((player) => player.isBot)!;
      await seen.send({ type: "LOBBY_TRANSFER_HOST", targetPlayerId: bot.playerId });
      await expect(page.getByTestId("error-banner")).toContainText("Un bot no puede ser anfitrión");
      expect(seen.room.hostPlayerId).not.toBe(bot.playerId);
      await setBots(page, seen, 3);

      const roomUrl = "/api/rooms/" + seen.room.roomCode + "/join";
      const joins = await Promise.all(["Clara", "Daniel"].map((playerName) =>
        request.post(roomUrl, { data: { playerName } }),
      ));
      expect(joins.map((response) => response.status()).sort()).toEqual([201, 409]);
      const accepted = await joins.find((response) => response.status() === 201)!.json() as {
        room: RoomInfo;
        session: { playerId: string };
      };
      expect(accepted.room.players.find((player) => player.playerId === accepted.session.playerId)?.isBot).toBe(false);
      await expect.poll(() => seen.room.players.length).toBe(6);
      await seen.send({ type: "LOBBY_SET_BOTS", count: 4 });
      await expect(page.getByTestId("error-banner")).toContainText("hasta 3 bots");
      await page.getByTestId("start-game-btn").click();
      await expect(page.getByRole("dialog")).toContainText("sin conexión");
      await page.getByTestId("confirm-action").click();
      await expect(page.getByTestId("board-screen")).toBeVisible();
      expect(seen.view.board.layoutId).toBe("extended_5_6");
      expect(seen.view.players).toHaveLength(6);
      await seen.send({ type: "LOBBY_KICK_PLAYER", targetPlayerId: bot.playerId });
      await expect(page.getByTestId("error-banner")).toContainText("sala de espera");
      expect(seen.room.players).toHaveLength(6);
    } finally {
      await Promise.all([context.close(), guestContext.close()]);
    }
  });
});

test("el lobby sin bots mantiene el flujo y la reconexión en producción", async ({ browser }) => {
  test.skip(PREVIEW, "Run with the production configuration");
  const { page, context, seen } = await makeRoom(browser, "4");
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  try {
    await joinLobby(guest, page.url());
    await expect(page.getByLabel("Cantidad de bots")).toHaveCount(0);
    await expect(page.getByLabel("Ritmo de los bots")).toHaveCount(0);
    await seen.send({ type: "LOBBY_SET_BOTS", count: 2 });
    await expect(page.getByTestId("error-banner")).toContainText("lobby experimental");
    const id = seen.room.hostPlayerId;
    await page.reload();
    await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
    expect(seen.room.hostPlayerId).toBe(id);
    expect(seen.room.players.every((player) => !player.isBot)).toBe(true);
    await page.getByTestId("start-game-btn").click();
    await expect(guest.getByTestId("board-screen")).toBeVisible();
  } finally {
    await Promise.all([context.close(), guestContext.close()]);
  }
});
