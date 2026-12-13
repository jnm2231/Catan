import { writeFile } from "node:fs/promises";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { observeBot } from "../../apps/worker/src/bots/bot-board.js";
import { chooseBotActions } from "../../apps/worker/src/bots/bot-policy.js";
import { GameActionSchema, type PlayerViewDto } from "../../packages/protocol/src/game.js";
import { watchRoom, type ObservedRoom } from "./watch-room.js";

const enabled = process.env.HEXIA_E2E_PREVIEW === "1" && process.env.HEXIA_LONG_MATCH === "1";

async function advance(page: Page, seen: ObservedRoom, view: PlayerViewDto) {
  // The driver only sees the browser's own projection. Dice, deck, bot turns,
  // legality and victory stay in the local Worker throughout the match.
  const offer = view.activeTradeOffer;
  const waiting = offer?.fromPlayerId === view.viewerPlayerId && view.turnOrder.some((id) =>
    id !== view.viewerPlayerId && (!offer.toPlayerId || offer.toPlayerId === id) && !offer.declinedBy.includes(id));
  const action = waiting ? undefined : chooseBotActions(observeBot(view), () => 0.5)[0];
  if (action?.type === "ROLL_DICE" || action?.type === "END_TURN") {
    await page.getByTestId(action.type === "ROLL_DICE" ? "roll-dice-btn" : "end-turn-btn").click();
  } else if (action) {
    expect(action.type.startsWith("PREVIEW_")).toBe(false);
    await seen.send({
      type: "GAME_ACTION", actionId: "full-match-" + view.revision,
      expectedRevision: view.revision, action: GameActionSchema.parse(action),
    });
  }
  await expect.poll(() => seen.rejection !== null || seen.view.revision > view.revision, {
    intervals: [80, 120, 200], timeout: 20_000,
    message: "Sin avance en " + view.phase + " tras " + (action?.type ?? "esperar al servidor"),
  }).toBe(true);
  expect(seen.rejection).toBeNull();
}

async function startSampling(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const started = Date.now();
  return async (seen: ObservedRoom) => {
    const { metrics } = await cdp.send("Performance.getMetrics");
    const metric = (name: string) => metrics.find((item) => item.name === name)?.value;
    const { turnNumber, revision } = seen.view;
    return {
      turnNumber, revision, elapsedMs: Date.now() - started, ...seen.traffic,
      heapBytes: metric("JSHeapUsedSize"), taskSeconds: metric("TaskDuration"),
      elements: await page.locator("*").count(),
    };
  };
}

for (const seats of [4, 6] as const) {
  test("complete match with " + (seats - 1) + " bots, resume and return to lobby", async ({ page }, info) => {
    await playMatch(page, info, seats);
  });
}

async function playMatch(page: Page, info: TestInfo, seats: 4 | 6) {
  test.skip(!enabled, "Set HEXIA_LONG_MATCH=1 and HEXIA_E2E_PREVIEW=1 with the preview Worker");
  test.setTimeout(20 * 60_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const seen = await watchRoom(page);
  await page.goto("/");
  await page.getByLabel("Tu nombre en la partida").fill("Alicia");
  await page.getByLabel("Capacidad de la sala").selectOption(String(seats));
  await page.getByRole("button", { name: "Crear nueva partida" }).click();
  await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
  await page.getByLabel("Cantidad de bots").selectOption(String(seats - 1));
  await expect.poll(() => seen.room.players.filter((p) => p.isBot).length).toBe(seats - 1);
  await page.getByLabel("Ritmo de los bots").selectOption("fast");
  await expect.poll(() => seen.room.config.botPace).toBe("fast");
  await page.getByTestId("start-game-btn").click();
  await expect(page.getByTestId("board-screen")).toBeVisible();

  expect(seen.view.players).toHaveLength(seats);
  expect(seen.view.board.hexes.filter((hex) => hex.terrain !== "sea")).toHaveLength(seats === 6 ? 30 : 19);
  const sample = await startSampling(page);
  const samples = [await sample(seen)];
  const events: Record<string, number> = {};
  let threshold = 10;
  let reconnectedAt = 0;
  while (seen.view.phase !== "FINISHED") {
    const view = seen.view;
    expect(view.turnNumber).toBeLessThan(350);
    if (view.turnNumber >= threshold) {
      samples.push(await sample(seen));
      console.log("Turno", view.turnNumber, "revisión", view.revision);
      threshold += 10;
    }
    if (!reconnectedAt && view.turnNumber >= 10 && view.phase === "PRE_ROLL" &&
      view.activePlayerId === view.viewerPlayerId) {
      // No server bot acts during our pre-roll. A clean reconnect must restore this exact state.
      const before = seen.welcomes;
      await seen.disconnect();
      await expect.poll(() => seen.welcomes, { timeout: 15_000 }).toBeGreaterThan(before);
      await expect(page.getByTestId("ws-status")).toContainText("En vivo");
      await expect(page.getByTestId("roll-dice-btn")).toBeEnabled();
      expect(seen.view).toEqual(view);
      reconnectedAt = view.turnNumber;
    }
    await advance(page, seen, view);
    for (const event of seen.view.events) {
      if (event.revision > view.revision) events[event.type] = (events[event.type] ?? 0) + 1;
    }
  }

  const final = seen.view;
  expect(seen.room.status).toBe("FINISHED");
  const winner = final.players.find((p) => p.playerId === final.winnerPlayerId);
  if (!winner) throw new Error("Missing winner");
  expect(winner.victoryPoints).toBeGreaterThanOrEqual(final.victoryPointsToWin);
  expect(events.GAME_WON).toBe(1);
  expect(events.DICE_ROLLED).toBeGreaterThan(0);
  expect(events.RESOURCES_PRODUCED).toBeGreaterThan(0);
  const results = page.getByTestId("victory-banner");
  await expect(results).toBeVisible();
  const ranking = results.getByTestId("victory-breakdown-table").locator("li");
  await expect(ranking).toHaveCount(final.players.length);
  await expect(ranking.first()).toContainText(winner.name);
  for (const player of final.players) {
    const total = player.settlementCount + 2 * player.cityCount + player.revealedVpCards +
      2 * Number(player.hasLargestArmy) + 2 * Number(player.hasLongestRoad);
    expect(player.victoryPoints).toBe(total);
    await expect(ranking.filter({ hasText: player.name }).locator("summary b")).toHaveText(total + " PV");
  }
  samples.push(await sample(seen));
  expect(reconnectedAt).toBeGreaterThanOrEqual(10);
  expect(seen.traffic.compactSnapshots).toBe(seen.traffic.snapshots);
  expect(seen.traffic.boardBytesSaved).toBeGreaterThan(0);
  const report = { seats, reconnectedAt, samples, events, winningScore: winner.victoryPoints, goal: final.victoryPointsToWin };
  await writeFile(info.outputPath("match.json"), JSON.stringify(report, null, 2));
  console.log("Partida completa", samples.at(-1), events);
  await page.screenshot({ path: info.outputPath("result.png") });
  await results.getByRole("button", { name: "Ver tablero" }).click();
  await expect(results).toBeHidden();
  await page.screenshot({ path: info.outputPath("board.png") });
  await page.getByRole("button", { name: "Resultados" }).click();
  await expect(results).toBeVisible();
  await page.reload();
  await expect(results).toBeVisible();
  expect(seen.view.winnerPlayerId).toBe(winner.playerId);
  expect(seen.view.revision).toBe(final.revision);
  await results.getByRole("button", { name: "Volver a la sala" }).click();
  await page.getByTestId("confirm-action").click();
  await expect(page.getByTestId("start-game-btn")).toBeEnabled();
  expect(seen.room.status).toBe("LOBBY");
  expect(seen.room.players).toHaveLength(seats);
  expect(errors).toEqual([]);
}
