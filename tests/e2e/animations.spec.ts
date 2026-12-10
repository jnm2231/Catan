import { expect, test, type Page } from "@playwright/test";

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
      await expect(pageA.getByTestId("anim-mode-reduced")).toHaveClass(
        /is-active/,
      );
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
      await expect(pageA.getByTestId("anim-mode-reduced")).toHaveClass(
        /is-active/,
      );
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
      await placeNextSetupTurn(pageA, 2);
      await expect(pageA.getByTestId("my-hand-panel")).toHaveAttribute(
        "data-animating-resources",
        "false",
        { timeout: 6000 },
      );
      await expect(pageA.getByTestId("my-total-cards")).toContainText(
        /cartas/i,
      );

      // 4. Tirar dados -> ambos jugadores ven el resultado real y los nodos temporales se limpian
      await expect(pageA.getByTestId("roll-dice-btn")).toBeEnabled();
      await pageA.getByTestId("roll-dice-btn").click();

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

      const rolledText = await pageA.getByTestId("dice-readout").innerText();
      const totalMatch = /=\s*(\d+)/.exec(rolledText);
      const rolledTotal = totalMatch ? Number(totalMatch[1]) : 7;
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
