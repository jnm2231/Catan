import { expect, test } from "@playwright/test";

test.describe("Hito 4 — Motor geométrico y tablero interactivo", () => {
  test("sincroniza tableros deterministas de 3-4 y 5-6 jugadores con capas SVG, zoom y selección de vértices/aristas", async ({
    browser,
  }) => {
    const ctxHost = await browser.newContext();
    const ctxGuest = await browser.newContext();

    try {
      const pageHost = await ctxHost.newPage();
      const pageGuest = await ctxGuest.newPage();

      // 1. Crear sala y configurar semilla y modo equilibrado
      await pageHost.goto("/");
      await pageHost.getByLabel("Tu nombre en la partida").fill("Alicia");
      await pageHost
        .getByRole("button", { name: "Crear nueva partida" })
        .click();
      await pageHost.waitForURL(/\/room\/[A-Z0-9]{6}$/);
      const roomCode = (
        await pageHost.getByTestId("room-code").innerText()
      ).trim();

      await pageGuest.goto(`/room/${roomCode}`);
      await pageGuest.getByLabel("Elige tu nombre para entrar").fill("Bruno");
      await pageGuest.getByRole("button", { name: "Unirse a la sala" }).click();
      await expect(pageGuest.getByTestId("ws-status")).toHaveText("En vivo");

      await pageHost
        .getByLabel("Generación del tablero")
        .selectOption("balanced_random");
      const seedInput = pageHost.getByLabel("Semilla opcional");
      await seedInput.fill("semilla-hito4");
      await seedInput.press("Enter");
      await expect(pageGuest.getByLabel("Semilla opcional")).toHaveValue(
        "semilla-hito4",
      );

      // 2. Iniciar tablero estándar 3-4 jugadores
      await pageHost.getByLabel("Orden inicial aleatorio").uncheck();
      await expect(pageGuest.getByLabel("Orden inicial aleatorio")).not.toBeChecked();
      await pageHost.getByTestId("start-game-btn").click();

      for (const page of [pageHost, pageGuest]) {
        await expect(page.getByTestId("board-screen")).toBeVisible();
        await page.getByTestId("info-toggle-btn").click();
        await expect(page.getByTestId("board-layout-label")).toHaveText(
          "Estándar 3–4 jugadores",
        );
        await expect(page.getByTestId("board-seed")).toHaveText(
          "semilla-hito4",
        );
        await expect(page.getByTestId("board-stats")).toContainText(
          "19 losetas · 54 vértices · 72 aristas · 9 puertos",
        );

        await page.keyboard.press("Escape");
        // Verificar las 6 capas gráficas independientes y conteos exactos sin duplicados
        for (const layer of [
          "ocean",
          "terrain",
          "ports",
          "tokens",
          "edges",
          "vertices",
        ]) {
          await expect(
            page.locator(`[data-layer="${layer}"]`),
          ).toBeAttached();
        }
        await expect(page.locator("[data-hex-id]")).toHaveCount(19);
        await expect(page.locator("[data-port-id]")).toHaveCount(9);
        await expect(page.locator('[data-layer="ocean"] path')).toHaveCount(6);
        await expect(page.locator('[data-layer="terrain"] use')).toHaveCount(19);
        await expect(page.locator('[aria-label="Puerto de piedra, dos por uno"]')).toBeVisible();
        const frame = await page.locator(".board-fit").boundingBox();
        expect(frame).not.toBeNull();
        for (const label of await page.locator("[data-port-id] rect").all()) {
          const box = (await label.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(frame!.x);
          expect(box.y).toBeGreaterThanOrEqual(frame!.y);
          expect(box.x + box.width).toBeLessThanOrEqual(frame!.x + frame!.width);
          expect(box.y + box.height).toBeLessThanOrEqual(frame!.y + frame!.height);
        }
        await expect(page.locator("[data-vertex-id]")).toHaveCount(54);
        await expect(page.locator("[data-edge-id]")).toHaveCount(72);
      }

      // 3. Bruno puede inspeccionar posiciones mientras Alicia construye.
      await pageGuest
        .locator('[data-vertex-id="V:0,0:N"]')
        .click();
      await pageGuest.getByTestId("info-toggle-btn").click();
      await expect(pageGuest.getByTestId("selection-inspector")).toContainText(
        "Vértice ·",
      );
      await expect(pageGuest.getByTestId("selection-inspector")).toContainText(
        "V:0,0:N",
      );
      await pageGuest.keyboard.press("Escape");

      await pageGuest
        .locator('[data-edge-id="E:0,0:NE"]')
        .click();
      await pageGuest.getByTestId("info-toggle-btn").click();
      await expect(pageGuest.getByTestId("selection-inspector")).toContainText(
        "Arista ·",
      );
      await expect(pageGuest.getByTestId("selection-inspector")).toContainText(
        "E:0,0:NE",
      );
      await pageGuest.keyboard.press("Escape");
      await expect(pageGuest.getByTestId("info-toggle-btn")).toHaveAttribute("data-selected", "false");
      await expect(pageGuest.locator("[data-inspection]")).toHaveCount(0);

      // 4. Controles de zoom con rueda y recentrado con doble clic
      const boardStage = pageHost.getByTestId("hex-board-stage");
      const initialZoom = await boardStage.getAttribute("data-zoom-percent");
      const stageBox = await boardStage.boundingBox();
      expect(stageBox).not.toBeNull();
      const targetX = stageBox!.x + stageBox!.width * 0.42;
      const targetY = stageBox!.y + stageBox!.height * 0.45;
      await pageHost.mouse.move(targetX, targetY);
      await pageHost.mouse.wheel(0, -240);
      await expect(boardStage).not.toHaveAttribute(
        "data-zoom-percent",
        initialZoom ?? "",
      );
      await expect(pageHost.locator(".board-fit")).toHaveCSS("box-shadow", "none");
      await pageHost.mouse.dblclick(targetX, targetY);
      await expect(boardStage).toHaveAttribute(
        "data-zoom-percent",
        initialZoom ?? "",
      );

      // 5. Recarga conserva el tablero y la sesión
      await pageGuest.reload();
      await expect(pageGuest.getByTestId("board-screen")).toBeVisible();
      await pageGuest.getByTestId("info-toggle-btn").click();
      await expect(pageGuest.getByTestId("board-seed")).toHaveText(
        "semilla-hito4",
      );

      // 6. Volver al lobby, cambiar a 6 jugadores y generar tablero ampliado 5-6p
      await pageHost.getByTestId("settings-toggle-btn").click();
      await pageHost.getByRole("button", { name: "Volver a la sala" }).click();
      await expect(pageHost.getByRole("dialog")).toContainText("se perderá el progreso");
      await pageHost.getByTestId("confirm-action").click();
      await expect(pageGuest.getByTestId("ready-toggle-btn")).toBeVisible();

      await pageHost.getByLabel("Número de jugadores").selectOption("6");
      await expect(pageGuest.getByLabel("Número de jugadores")).toHaveValue(
        "6",
      );

      await pageHost.getByTestId("start-game-btn").click();
      for (const page of [pageHost, pageGuest]) {
        await expect(page.getByTestId("board-screen")).toBeVisible();
        await page.getByTestId("info-toggle-btn").click();
        await expect(page.getByTestId("board-layout-label")).toHaveText(
          "Ampliado 5–6 jugadores",
        );
        await expect(page.getByTestId("board-stats")).toContainText(
          "30 losetas · 80 vértices · 109 aristas · 11 puertos",
        );
        await expect(page.locator("[data-hex-id]")).toHaveCount(30);
        await expect(page.locator("[data-port-id]")).toHaveCount(11);
        await expect(page.locator("[data-vertex-id]")).toHaveCount(80);
        await expect(page.locator("[data-edge-id]")).toHaveCount(109);
      }
    } finally {
      await Promise.all([ctxHost.close(), ctxGuest.close()]);
    }
  });
});
