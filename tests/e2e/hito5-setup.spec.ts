import { expect, test, type Page } from "@playwright/test";
import { expectEvent } from "./match.js";

async function placeNextSetupTurn(page: Page, preferredVertexId?: string) {
  if (preferredVertexId) {
    await page
      .locator(`[data-vertex-id="${preferredVertexId}"][data-legal-vertex="true"]`)
      .click({ force: true });
  } else {
    await page.locator('[data-legal-vertex="true"]').first().click({ force: true });
  }
  await expect(page.locator('[data-legal-edge="true"]').first()).toBeAttached();
  await page.locator('[data-legal-edge="true"]').first().click({ force: true });
}

test.describe("Hito 5 — Estado de partida y colocación inicial", () => {
  test("completa la colocación inicial en ida y vuelta con 3 navegadores, rechaza jugadas fuera de turno y recupera tras recargar", async ({
    browser,
  }) => {
    const ctxAlicia = await browser.newContext();
    const ctxBruno = await browser.newContext();
    const ctxClara = await browser.newContext();

    try {
      const pageA = await ctxAlicia.newPage();
      const pageB = await ctxBruno.newPage();
      const pageC = await ctxClara.newPage();

      // 1. Crear sala de 3 jugadores con orden determinista (sin orden aleatorio)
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

      // Configurar modo fijo, semilla y desactivar orden aleatorio
      await pageA.getByLabel("Generación del tablero").selectOption("fixed");
      const seedInput = pageA.getByLabel("Semilla opcional");
      await seedInput.fill("setup-hito5");
      await seedInput.press("Enter");
      await pageA.getByLabel("Orden inicial aleatorio").uncheck();

      // Iniciar partida
      await pageA.getByTestId("start-game-btn").click();
      for (const page of [pageA, pageB, pageC]) {
        await expect(page.getByTestId("board-screen")).toBeVisible();
      }
      await expect(pageA.getByTestId("turn-banner")).toContainText("Tu turno");
      await expect(pageB.getByTestId("turn-banner")).toContainText("Alicia");
      await expect(pageC.getByTestId("turn-banner")).toContainText("Alicia");

      // 2. Alicia ve los 54 vértices legales; Bruno y Clara ven 0
      await expect(pageA.locator('[data-legal-vertex="true"]')).toHaveCount(54);
      await expect(pageB.locator('[data-legal-vertex="true"]')).toHaveCount(0);
      await expect(pageC.locator('[data-legal-vertex="true"]')).toHaveCount(0);

      // Salir del tablero conserva la identidad y no altera los turnos.
      await pageA.getByTestId("settings-toggle-btn").click();
      await pageA.getByTestId("leave-game").click();
      await expect(pageA.getByRole("dialog")).toContainText("Tu plaza se conserva");
      await pageA.getByTestId("confirm-action").click();
      await pageA.waitForURL("/");
      await expect(pageB.getByTestId("turn-banner")).toContainText("Alicia");
      await expect(pageA.getByTestId("resume-room")).toContainText(roomCode);
      await pageA.getByTestId("resume-room").click();
      await expect(pageA.getByTestId("ws-status")).toHaveText("En vivo");
      await expect(pageA.locator('[data-legal-vertex="true"]')).toHaveCount(54);

      // 3. El servidor rechaza jugada fuera de turno enviada por Bruno
      const brunoSessionRaw = await pageB.evaluate(
        (code) => window.localStorage.getItem(`hexia:session:${code}`),
        roomCode,
      );
      const brunoToken = (JSON.parse(brunoSessionRaw!) as { sessionToken: string })
        .sessionToken;

      const rejectedCode = await pageB.evaluate(
        async ({ code, token }) => {
          const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
          const ws = new WebSocket(
            `${protocol}//${window.location.host}/ws/rooms/${code}`,
          );
          return await new Promise<string>((resolve, reject) => {
            ws.addEventListener("open", () => {
              ws.send(
                JSON.stringify({
                  type: "HELLO",
                  protocolVersion: 1,
                  sessionToken: token,
                }),
              );
            });
            ws.addEventListener("message", (ev) => {
              if (typeof ev.data !== "string" || ev.data === "pong") return;
              const msg = JSON.parse(ev.data) as {
                type: string;
                code?: string;
                revision: number;
              };
              if (msg.type === "WELCOME") {
                ws.send(
                  JSON.stringify({
                    type: "GAME_ACTION",
                    actionId: "illegal-turn-action-1",
                    expectedRevision: msg.revision,
                    action: {
                      type: "PLACE_INITIAL_SETTLEMENT",
                      vertexId: "V:0,0:N",
                    },
                  }),
                );
              } else if (msg.type === "ACTION_REJECTED" && msg.code) {
                ws.close();
                resolve(msg.code);
              }
            });
            ws.addEventListener("error", () => reject(new Error("WS error")));
          });
        },
        { code: roomCode, token: brunoToken },
      );
      expect(rejectedCode).toBe("ILLEGAL_ACTION");

      // Recargamos pageB tras reemplazar temporalmente su socket en la prueba anterior
      await pageB.reload();
      await expect(pageB.getByTestId("ws-status")).toHaveText("En vivo");

      // 4. Hacer zoom en pageA y verificar que NO se reinicia al construir (y la rueda no hace scroll)
      const boardStage = pageA.getByTestId("hex-board-stage");
      const initialZoom = await boardStage.getAttribute("data-zoom-percent");

      const boardBox = await pageA.locator(".board-svg").boundingBox();
      expect(boardBox).not.toBeNull();
      const scrollYBeforeWheel = await pageA.evaluate(() => window.scrollY);
      await pageA.mouse.move(
        boardBox!.x + boardBox!.width * 0.42,
        boardBox!.y + boardBox!.height * 0.45,
      );
      await pageA.mouse.wheel(0, -240);
      const scrollYAfterWheel = await pageA.evaluate(() => window.scrollY);
      expect(scrollYAfterWheel).toBe(scrollYBeforeWheel);
      await expect(boardStage).not.toHaveAttribute(
        "data-zoom-percent",
        initialZoom ?? "",
      );
      const wheelZoomed = await boardStage.getAttribute("data-zoom-percent");

      // Ronda 1 (ida): Alicia (en V:0,0:N) -> Bruno -> Clara
      await placeNextSetupTurn(pageA, "V:0,0:N");
      await expect(boardStage).toHaveAttribute(
        "data-zoom-percent",
        wheelZoomed ?? "",
      );

      // Regla de distancia: V:0,0:N + sus 3 vecinos bloqueados => 50 vértices legales para Bruno
      await expect(pageB.getByTestId("turn-banner")).toContainText("Tu turno");
      await expect(pageB.locator('[data-legal-vertex="true"]')).toHaveCount(50);

      await placeNextSetupTurn(pageB);
      await expect(pageC.getByTestId("turn-banner")).toContainText("Tu turno");

      await placeNextSetupTurn(pageC);

      // 5. Ronda 2 (vuelta): Clara -> Bruno -> Alicia (reciben recursos iniciales)
      await expect(pageC.getByTestId("turn-banner")).toContainText("2.º poblado");
      await placeNextSetupTurn(pageC);

      await expect(pageB.getByTestId("turn-banner")).toContainText("2.º poblado");
      await placeNextSetupTurn(pageB);

      await expect(pageA.getByTestId("turn-banner")).toContainText("2.º poblado");
      await placeNextSetupTurn(pageA);

      // 6. Transición automática a Turno 1 (PRE_ROLL) en los 3 navegadores
      for (const page of [pageA, pageB, pageC]) {
        await expect(page.getByTestId("turn-controls")).toContainText("Turno 1");
        await expect(page.getByTestId("turn-banner")).toContainText(page === pageA ? "Tirar dados" : "Va a tirar los dados");
        await expectEvent(page, "Colocación inicial completada");
        await expect(page.locator("[data-piece-settlement]")).toHaveCount(6);
        await expect(page.locator("[data-piece-road]")).toHaveCount(6);
        await expect(page.locator('[data-legal-vertex="true"]')).toHaveCount(0);
        await expect(page.locator('[data-legal-edge="true"]')).toHaveCount(0);
        await expect(page.getByTestId("game-player-Alicia")).toContainText(
          "2 PV",
        );
        await expect(page.getByTestId("game-player-Bruno")).toContainText(
          "2 PV",
        );
        await expect(page.getByTestId("game-player-Clara")).toContainText(
          "2 PV",
        );
      }

      await expectEvent(pageA, "recursos iniciales");

      // 7. Recarga de Bruno conserva piezas, PV y recursos iniciales
      await pageB.reload();
      await expect(pageB.getByTestId("turn-controls")).toContainText("Turno 1");
      await expect(pageB.locator("[data-piece-settlement]")).toHaveCount(6);
      await expect(pageB.locator("[data-piece-road]")).toHaveCount(6);
      await pageB.getByTestId("open-build-btn").click();
      await expect(
        pageB.getByTestId("build-settlement-btn").locator(".cost-action-supply"),
      ).toHaveText("3");
      await expect(
        pageB.getByTestId("build-road-btn").locator(".cost-action-supply"),
      ).toHaveText("13");
    } finally {
      await Promise.all([
        ctxAlicia.close(),
        ctxBruno.close(),
        ctxClara.close(),
      ]);
    }
  });
});
