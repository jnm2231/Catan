import { expect, test, type Page } from "@playwright/test";
import { observeGame, RESOURCES } from "./match.js";

async function placeNextSetupTurn(page: Page, vertexPickIndex = 0) {
  await expect(page.locator('[data-legal-vertex="true"]').first()).toBeVisible();
  const vertices = page.locator('[data-legal-vertex="true"]');
  const count = await vertices.count();
  const idx = Math.min(vertexPickIndex, Math.max(0, count - 1));
  await vertices.nth(idx).click({ force: true });
  await expect(page.locator('[data-legal-edge="true"]').first()).toBeAttached();
  await page.locator('[data-legal-edge="true"]').first().click({ force: true });
}

test.describe("Animaciones y feedback visual en partida", () => {
  test("persiste preferencias de animación, limpia nodos temporales tras tirar dados y no repite animaciones al recargar", async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const ctxC = await browser.newContext();

    try {
      const pageA = await ctxA.newPage();
      const pageB = await ctxB.newPage();
      const pageC = await ctxC.newPage();
      const alicia = observeGame(pageA);

      // 1. Crear sala 3p determinista
      await pageA.goto("/");
      await pageA.getByLabel("Tu nombre en la partida").fill("Alicia");
      await pageA.getByLabel("Capacidad de la sala").selectOption("3");
      await pageA.getByRole("button", { name: "Crear nueva partida" }).click();
      await pageA.waitForURL(/\/room\/[A-Z0-9]{6}$/);
      const roomCode = (
        await pageA.getByTestId("room-code").innerText()
      ).trim();

      await pageB.goto(`/room/${roomCode}`);
      await pageB.getByLabel("Elige tu nombre para entrar").fill("Bruno");
      await pageB.getByRole("button", { name: "Unirse a la sala" }).click();
      await expect(pageB.getByTestId("ws-status")).toHaveText("En vivo");

      await pageC.goto(`/room/${roomCode}`);
      await pageC.getByLabel("Elige tu nombre para entrar").fill("Clara");
      await pageC.getByRole("button", { name: "Unirse a la sala" }).click();
      await expect(pageC.getByTestId("ws-status")).toHaveText("En vivo");

      await pageA.getByLabel("Generación del tablero").selectOption("fixed");
      await pageA.getByLabel("Orden inicial aleatorio").uncheck();
      await pageA.getByTestId("start-game-btn").click();

      for (const page of [pageA, pageB, pageC]) {
        await expect(page.getByTestId("board-screen")).toBeVisible();
      }

      // 2. Ajustes: cambiar modo de animaciones a "Reducidas" y verificar persistencia tras recarga
      await pageA.getByTestId("settings-toggle-btn").click();
      await expect(pageA.getByTestId("settings-popover")).toBeVisible();
      await pageA.getByTestId("anim-mode-reduced").click();
      await expect(pageA.getByTestId("anim-mode-reduced")).toHaveAttribute("aria-pressed", "true");
      await pageA.getByTestId("hud-scale-large").click();
      await expect(pageA.getByTestId("board-screen")).toHaveAttribute(
        "data-hud-scale",
        "large",
      );
      await pageA.reload();
      await expect(pageA.getByTestId("board-screen")).toHaveAttribute(
        "data-hud-scale",
        "large",
      );
      await pageA.getByTestId("settings-toggle-btn").click();
      await pageA.getByTestId("hud-scale-normal").click();
      await expect(pageA.getByTestId("board-screen")).toHaveAttribute(
        "data-hud-scale",
        "normal",
      );

      await pageA.reload();
      await expect(pageA.getByTestId("board-screen")).toBeVisible();
      await pageA.getByTestId("settings-toggle-btn").click();
      await expect(pageA.getByTestId("anim-mode-reduced")).toHaveAttribute("aria-pressed", "true");
      await pageA.getByTestId("anim-mode-full").click();
      await pageA.keyboard.press("Escape");
      await expect(pageA.getByTestId("settings-popover")).toBeHidden();

      // 3. Completar colocación inicial
      await placeNextSetupTurn(pageA, 0);
      await expect(pageB.getByTestId("turn-banner")).toContainText("Tu turno");
      await placeNextSetupTurn(pageB, 3);
      await expect(pageC.getByTestId("turn-banner")).toContainText("Tu turno");
      await placeNextSetupTurn(pageC, 6);

      await expect(pageC.getByTestId("turn-banner")).toContainText(
        "2.º poblado",
      );
      await placeNextSetupTurn(pageC, 9);
      await expect(pageB.getByTestId("turn-banner")).toContainText(
        "2.º poblado",
      );
      await placeNextSetupTurn(pageB, 4);
      await expect(pageA.getByTestId("turn-banner")).toContainText(
        "2.º poblado",
      );
      // Reduce motion while an actual settlement payout is in the air.
      await pageA.locator('[data-legal-vertex="true"]').nth(2).click();
      const icons = pageA.locator("[data-animation-flight]");
      await expect(icons.first()).toBeAttached();
      await expect.poll(() => icons.first().evaluate((el) => el.getAnimations().length)).toBe(1);
      const mine = pageA.getByTestId("game-player-Alicia");
      await expect(icons.first()).toHaveAttribute("data-recipient", (await mine.getAttribute("data-player-id"))!);
      await expect(icons.first().locator(".color-mark")).toHaveAttribute("data-color",
        (await mine.locator(".color-mark").getAttribute("data-color"))!);
      await expect(icons.first()).toHaveCSS("border-top-color", "rgb(230, 83, 50)");
      await pageA.emulateMedia({ reducedMotion: "reduce" });
      await expect(pageA.locator("html")).toHaveAttribute("data-motion", "reduced");
      await expect(icons).toHaveCount(0);
      for (const resource of RESOURCES) {
        await expect(pageA.getByTestId("my-resource-" + resource).locator(".resource-qty"))
          .toHaveText(String(alicia.view().myResources[resource]));
      }
      await pageA.getByTestId("settings-toggle-btn").click();
      await expect(pageA.getByTestId("anim-mode-full")).toBeDisabled();
      await pageA.keyboard.press("Escape");
      await pageA.emulateMedia({ reducedMotion: "no-preference" });
      await expect(pageA.locator("html")).toHaveAttribute("data-motion", "full");
      await pageA.locator('[data-legal-edge="true"]').first().click();
      await expect(pageA.getByTestId("my-hand-panel")).toHaveAttribute(
        "data-animating-resources",
        "false",
        { timeout: 6000 },
      );
      await expect(pageA.getByTestId("my-total-cards")).toContainText(
        /cartas?/i,
      );

      // 4. Tirar dados -> ambos jugadores ven el resultado real y los nodos temporales se limpian
      await expect(pageA.getByTestId("roll-dice-btn")).toBeEnabled();
      await pageA.getByTestId("roll-dice-btn").click();
      await expect(pageA.getByTestId("dice-readout")).toHaveAttribute("data-dice-animating", "true");
      await expect(pageA.getByTestId("turn-controls")).toContainText("Tirando…");

      for (const page of [pageA, pageB, pageC]) {
        await expect(page.getByTestId("dice-readout")).toContainText("=");
        await expect(page.getByTestId("dice-readout")).toHaveAttribute(
          "data-dice-animating",
          "false",
          { timeout: 4000 },
        );
        await expect(page.getByTestId("my-hand-panel")).toHaveAttribute(
          "data-animating-resources",
          "false",
          { timeout: 6000 },
        );
        await expect(page.locator("[data-animation-flight]")).toHaveCount(0);
      }

      const rolledTotal = alicia.view().lastRoll!.total;
      for (const page of [pageA, pageB, pageC]) {
        await expect(page.locator(".dice-total-box")).toHaveText(String(rolledTotal));
      }
      if (rolledTotal !== 7) {
        await expect(
          pageA.locator('[data-number-highlighted="true"]').first(),
        ).toBeAttached();
      }

      // 5. Recargar no vuelve a disparar animaciones históricas
      await pageB.reload();
      await expect(pageB.getByTestId("ws-status")).toHaveText("En vivo");
      await expect(pageB.getByTestId("dice-readout")).toHaveAttribute(
        "data-dice-animating",
        "false",
      );
      await expect(pageB.locator("[data-animation-flight]")).toHaveCount(0);
    } finally {
      await Promise.all([ctxA.close(), ctxB.close(), ctxC.close()]);
    }
  });
});
