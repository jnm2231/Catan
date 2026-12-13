import { expect, test, type Page } from "@playwright/test";
import { expectEvent } from "./match.js";

async function placeNextSetupTurn(page: Page) {
  await page.locator('[data-legal-vertex="true"]').first().click({ force: true });
  await expect(page.locator('[data-legal-edge="true"]').first()).toBeAttached();
  await page.locator('[data-legal-edge="true"]').first().click({ force: true });
}

async function resolveTurnRollToMain(activePage: Page, allPages: Page[]) {
  await expect(activePage.getByTestId("roll-dice-btn")).toBeEnabled();
  await activePage.getByTestId("roll-dice-btn").click();
  await expect(activePage.getByTestId("roll-dice-btn")).toBeHidden();
  await expect(activePage.getByTestId("dice-readout")).toContainText("=");

  if (
    await activePage.getByTestId("robber-panel").isVisible().catch(() => false)
  ) {
    for (const p of allPages) {
      const btn = p.getByTestId("confirm-discard-btn");
      if (await btn.isVisible().catch(() => false)) {
        const resKeys = ["lumber", "brick", "wool", "grain", "ore"] as const;
        for (let step = 0; step < 12; step += 1) {
          if (await btn.isEnabled().catch(() => false)) break;
          for (const k of resKeys) {
            const plus = p.getByTestId(`discard-plus-${k}`);
            if (await plus.isEnabled().catch(() => false)) {
              await plus.click();
              break;
            }
          }
        }
        await btn.click();
      }
    }
    if ((await activePage.locator("[data-legal-robber-hex]").count()) > 0) {
      await activePage
        .locator("[data-legal-robber-hex]")
        .first()
        .click({ force: true });
      await expect(
        activePage.locator("[data-legal-robber-hex]"),
      ).toHaveCount(0);
    }
    const stealBtn = activePage
      .locator('[data-testid^="steal-victim-"]')
      .first();
    if (await stealBtn.isVisible().catch(() => false)) {
      await stealBtn.click();
    }
  }
  await expect(activePage.getByTestId("end-turn-btn")).toBeEnabled();
}

test.describe("Hitos 9, 10 y 11 — Ladrón, cartas de desarrollo y bonificaciones", () => {
  test("muestra mazo de 25 cartas y contadores de ruta/ejército, rechaza acciones ilegales vía WS y persiste tras recarga", async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const ctxC = await browser.newContext();

    try {
      const pageA = await ctxA.newPage();
      const pageB = await ctxB.newPage();
      const pageC = await ctxC.newPage();

      // 1. Crear sala 3p activando ladrón amigable y orden determinista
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
      await pageA.getByLabel("Ladrón amigable").check();
      await pageA.getByTestId("start-game-btn").click();

      for (const page of [pageA, pageB, pageC]) {
        await expect(page.getByTestId("board-screen")).toBeVisible();
      }

      // 2. Completar colocación inicial
      await placeNextSetupTurn(pageA);
      await expect(pageB.getByTestId("turn-banner")).toContainText("Tu turno");
      await placeNextSetupTurn(pageB);
      await expect(pageC.getByTestId("turn-banner")).toContainText("Tu turno");
      await placeNextSetupTurn(pageC);
      await expect(pageC.getByTestId("turn-banner")).toContainText("2.º poblado");
      await placeNextSetupTurn(pageC);
      await expect(pageB.getByTestId("turn-banner")).toContainText("2.º poblado");
      await placeNextSetupTurn(pageB);
      await expect(pageA.getByTestId("turn-banner")).toContainText("2.º poblado");
      await placeNextSetupTurn(pageA);

      // 3. Verificar panel de cartas de desarrollo y estadísticas de caballeros/ruta
      for (const page of [pageA, pageB, pageC]) {
        await expect(page.getByTestId("dev-cards-panel")).toBeVisible();
        await expect(page.getByTestId("dev-deck-count")).toContainText("25");
        await expect(page.getByTestId("game-player-Alicia")).toHaveAttribute(
          "data-knights-played",
          "0",
        );
        await expect(page.getByTestId("game-player-Alicia")).toHaveAttribute(
          "data-road-length",
          "1",
        );
      }

      // 4. El servidor rechaza MOVE_ROBBER fuera de fase y BUY_DEV_CARD sin recursos
      const aliciaSessionRaw = await pageA.evaluate(
        (code) => window.localStorage.getItem(`hexia:session:${code}`),
        roomCode,
      );
      const aliciaToken = (
        JSON.parse(aliciaSessionRaw!) as { sessionToken: string }
      ).sessionToken;

      const rejectedCodes = await pageA.evaluate(
        async ({ code, token }) => {
          const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
          const ws = new WebSocket(
            `${protocol}//${window.location.host}/ws/rooms/${code}`,
          );
          return await new Promise<string[]>((resolve, reject) => {
            const codes: string[] = [];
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
                    actionId: "illegal-robber-phase",
                    expectedRevision: msg.revision,
                    action: { type: "MOVE_ROBBER", hexId: "H:0,0" },
                  }),
                );
                ws.send(
                  JSON.stringify({
                    type: "GAME_ACTION",
                    actionId: "illegal-buy-dev-preroll",
                    expectedRevision: msg.revision,
                    action: { type: "BUY_DEV_CARD" },
                  }),
                );
              } else if (msg.type === "ACTION_REJECTED" && msg.code) {
                codes.push(msg.code);
                if (codes.length === 2) {
                  ws.close();
                  resolve(codes);
                }
              }
            });
            ws.addEventListener("error", () => reject(new Error("WS error")));
          });
        },
        { code: roomCode, token: aliciaToken },
      );
      expect(rejectedCodes).toEqual(["ILLEGAL_ACTION", "ILLEGAL_ACTION"]);

      await pageA.reload();
      await expect(pageA.getByTestId("ws-status")).toHaveText("En vivo");

      // 5. Jugar varios turnos, resolviendo cualquier ladrón o comprando carta si hay recursos
      const pagesByTurn = [pageA, pageB, pageC];
      let boughtDev = false;
      for (let i = 0; i < 6; i += 1) {
        const active = pagesByTurn[i % 3]!;
        await resolveTurnRollToMain(active, pagesByTurn);

        if (!boughtDev) {
          await active.getByTestId("open-build-btn").click();
          const buyBtn = active.getByTestId("buy-dev-card-btn");
          if (await buyBtn.isEnabled()) {
            await buyBtn.click();
            await expect(active.getByTestId("dev-deck-count")).toContainText(
              "24",
            );
            await expectEvent(active, "compró una carta de desarrollo");
            boughtDev = true;
          } else {
            await active.keyboard.press("Escape");
          }
        }
        await active.getByTestId("end-turn-btn").click();
      }

      // 6. Recarga mantiene mazo de desarrollo y estadísticas de ruta/ejército
      await pageB.reload();
      await expect(pageB.getByTestId("ws-status")).toHaveText("En vivo");
      await expect(pageB.getByTestId("dev-cards-panel")).toBeVisible();
      await expect(pageB.getByTestId("game-player-Alicia")).toContainText("PV");
    } finally {
      await Promise.all([ctxA.close(), ctxB.close(), ctxC.close()]);
    }
  });
});
