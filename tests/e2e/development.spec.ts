import { expect, test } from "@playwright/test";
import {
  capture, grant, PORTRAIT, RESOURCES, resolveRobber, roll, setup,
  SHORT_LANDSCAPE, startGame, tapBoard,
} from "./match.js";

test("plays development cards with real bank supply and keeps the deck private", async ({ browser }) => {
  test.skip(process.env.HEXIA_E2E_PREVIEW !== "1", "Requires the local preview Worker");
  test.setTimeout(150_000);
  const { host, guest, desktop, players, close } = await startGame(browser);
  const page = host.page;
  const kinds = ["year_of_plenty", "monopoly", "road_building"] as const;

  async function finishRound() {
    for (const player of players) {
      await expect.poll(() => player.view().activePlayerId).toBe(player.view().viewerPlayerId);
      if (player !== host) {
        await roll(player);
        await resolveRobber(player, players);
      }
      const turn = player.view().turnNumber;
      await player.page.getByTestId("end-turn-btn").click();
      await expect.poll(() => player.view().turnNumber).toBe(turn + 1);
    }
    await roll(host);
    await resolveRobber(host, players);
  }

  try {
    await setup(host, guest, desktop);
    await roll(host);
    await resolveRobber(host, players);

    // Take ordinary purchases in secret draw order. Only the supply comes from preview controls.
    for (let count = 0; count < 25; count++) {
      if (kinds.every((kind) => host.view().myDevCards.some((c) => c.kind === kind))) break;
      for (const resource of ["wool", "grain", "ore"] as const) {
        if (!host.view().myResources[resource]) await grant(host, resource, 6);
      }
      if (!count) await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.getByTestId("open-build-btn").tap();
      await page.getByTestId("buy-dev-card-btn").tap();
      await expect.poll(() => host.view().myDevCards.length).toBe(count + 1);
      if (!count) {
        const back = page.locator("[data-animation-card]");
        await expect(back).toBeAttached();
        await expect(back.locator("svg")).toHaveCount(1);
        await expect(back).toHaveText("");
        await expect(guest.page.locator("[data-animation-card]")).toHaveCount(0);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(back).toHaveCount(0);
      }
    }
    expect(guest.view().myDevCards).toHaveLength(0);
    expect(desktop.view().myDevCards).toHaveLength(0);
    for (const kind of kinds) {
      await finishRound();
      const before = host.view();
      await page.getByTestId("open-dev-cards-btn").tap();
      await page.locator(`[data-testid="dev-card-${kind}"][data-stack-bucket="playable"]`).tap();
      const play = page.getByTestId("play-" + kind.replaceAll("_", "-") + "-btn");
      if (kind === "year_of_plenty") {
        await expect(play).toBeDisabled();
        const resource = RESOURCES.find((key) => before.bank[key] >= 2)!;
        await page.getByTestId("plenty-plus-" + resource).tap();
        await capture(page, "portrait-plenty");
        await page.setViewportSize(SHORT_LANDSCAPE);
        await expect(play).toBeDisabled();
        await page.getByTestId("plenty-plus-" + resource).tap();
        await expect(play).toBeInViewport({ ratio: 1 });
        await expect(page.getByTestId("plenty-plus-" + resource)).toBeDisabled();
        await capture(page, "landscape-plenty");
        await play.tap();
        await expect.poll(() => host.view().myResources[resource]).toBe(before.myResources[resource] + 2);
        expect(host.view().bank[resource]).toBe(before.bank[resource] - 2);
        await page.setViewportSize(PORTRAIT);
      } else if (kind === "monopoly") {
        const ore = players.reduce((total, p) => total + p.view().myResources.ore, 0);
        await expect(play).toBeDisabled();
        await page.getByRole("button", { name: "Piedra", exact: true }).tap();
        await capture(page, "portrait-monopoly");
        await play.tap();
        await expect.poll(() => host.view().playedDevCardThisTurn).toBe(true);
        expect(host.view().myResources.ore).toBe(ore);
        for (const other of [guest, desktop]) await expect.poll(() => other.view().myResources.ore).toBe(0);
      } else {
        const roads = Object.keys(before.edgePieces).length;
        await play.tap();
        for (let i = 1; i <= 2; i++) {
          await expect.poll(() => host.view().phase).toBe("ROAD_BUILDING");
          await tapBoard(page, '[data-legal-edge="true"]');
          await expect.poll(() => Object.keys(host.view().edgePieces).length).toBe(roads + i);
        }
        expect(host.view().myResources).toEqual(before.myResources);
      }
      await expect.poll(() => host.view().phase).toBe("MAIN");
      expect(host.view().myDevCards.length).toBe(before.myDevCards.length - 1);
      expect(host.view().playedDevCardThisTurn).toBe(true);
      await page.getByTestId("open-dev-cards-btn").tap();
      await expect(page.locator('[data-stack-bucket="playable"]')).toHaveCount(0);
      await page.getByTestId("dev-cards-panel").getByRole("button", { name: "Cerrar" }).tap();
    }
  } finally {
    await close();
  }
});
