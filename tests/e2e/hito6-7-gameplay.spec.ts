import { expect, test, type Page } from "@playwright/test";
import { expectEvent } from "./match.js";

async function placeNextSetupTurn(page: Page) {
  await page.locator('[data-legal-vertex="true"]').first().click({ force: true });
  await expect(page.locator('[data-legal-edge="true"]').first()).toBeAttached();
  await page.locator('[data-legal-edge="true"]').first().click({ force: true });
}

async function rollToMain(activePage: Page, allPages: Page[]) {
  await expect(activePage.getByTestId("roll-dice-btn")).toBeEnabled();
  await activePage.getByTestId("roll-dice-btn").click();
  await expect(activePage.getByTestId("roll-dice-btn")).toBeHidden();
  await expect(activePage.getByTestId("dice-readout")).toContainText("=");

  if (await activePage.getByTestId("robber-panel").isVisible().catch(() => false)) {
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
}

test.describe("Hitos 6 y 7 — Turnos, dados, economía y construcción", () => {
  test("gestiona tiradas autoritativas, rotación de turnos, privacidad de manos, construcción en fase principal y recarga", async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const ctxC = await browser.newContext();

    try {
      const pageA = await ctxA.newPage();
      const pageB = await ctxB.newPage();
      const pageC = await ctxC.newPage();

      // 1. Crear sala 3p en modo fijo y orden determinista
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

      // 2. Completar colocación inicial en ida y vuelta (Alicia -> Bruno -> Clara -> Clara -> Bruno -> Alicia)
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

      // Turno 1 PRE_ROLL de Alicia
      await expect(pageA.getByTestId("roll-dice-btn")).toBeEnabled();
      await expect(pageB.getByTestId("roll-dice-btn")).toBeDisabled();
      await expect(pageC.getByTestId("roll-dice-btn")).toBeDisabled();

      // 3. El servidor rechaza ROLL_DICE fuera de turno enviado por Bruno
      const brunoSessionRaw = await pageB.evaluate(
        (code) => window.localStorage.getItem(`hexia:session:${code}`),
        roomCode,
      );
      const brunoToken = (
        JSON.parse(brunoSessionRaw!) as { sessionToken: string }
      ).sessionToken;

      const outOfTurnRejected = await pageB.evaluate(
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
                    actionId: "illegal-roll-out-of-turn",
                    expectedRevision: msg.revision,
                    action: { type: "ROLL_DICE" },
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
      expect(outOfTurnRejected).toBe("ILLEGAL_ACTION");

      await pageB.reload();
      await expect(pageB.getByTestId("ws-status")).toHaveText("En vivo");

      // 4. Alicia tira los dados -> transición a MAIN, lectura sincronizada y prohibida doble tirada
      await rollToMain(pageA, [pageA, pageB, pageC]);
      await expect(pageA.getByTestId("end-turn-btn")).toBeEnabled();
      await pageA.getByTestId("open-build-btn").click();
      await expect(pageA.getByTestId("build-panel")).toBeVisible();
      await pageA.keyboard.press("Escape");
      await expect(pageA.getByTestId("my-resource-lumber")).toBeEnabled();

      for (const page of [pageA, pageB, pageC]) {
        await expect(page.getByTestId("dice-readout")).toContainText("=");
        await expect(page.getByTestId("turn-controls")).toContainText("Turno 1");
        await expect(page.getByTestId("turn-banner")).toContainText("Fase principal");
      }

      // Verificar privacidad de mano de Bruno vs su contador público
      const brunoHandSum = await pageB.evaluate(() => {
        const keys = ["lumber", "brick", "wool", "grain", "ore"];
        return keys.reduce((acc, k) => {
          const el = document.querySelector(
            `[data-testid="my-resource-${k}"] .resource-qty`,
          );
          return acc + Number(el?.textContent ?? "0");
        }, 0);
      });
      await expect(pageA.getByTestId("game-player-Bruno")).toContainText(
        `${brunoHandSum} ${brunoHandSum === 1 ? "carta" : "cartas"}`,
      );

      // 5. Rotar varios turnos y aprovechar construcción real cuando haya recursos disponibles
      const pagesByTurn = [pageA, pageB, pageC];
      let roadBuilt = false;
      for (let round = 0; round < 6; round += 1) {
        const activePage = pagesByTurn[round % 3]!;
        if (round > 0) {
          await rollToMain(activePage, pagesByTurn);
        }
        await expect(activePage.getByTestId("end-turn-btn")).toBeEnabled();

        if (!roadBuilt) {
          await activePage.getByTestId("open-build-btn").click();
          const roadBtn = activePage.getByTestId("build-road-btn");
          if (await roadBtn.isEnabled()) {
            const beforeRoads = await activePage
              .locator("[data-piece-road]")
              .count();
            await roadBtn.click();
            await expect(
              activePage.locator('[data-legal-edge="true"]').first(),
            ).toBeAttached();
            await activePage
              .locator('[data-legal-edge="true"]')
              .first()
              .click({ force: true });
            await expect(activePage.locator("[data-piece-road]")).toHaveCount(
              beforeRoads + 1,
            );
            await expectEvent(activePage, "construyó un camino");
            roadBuilt = true;
          } else {
            await activePage.keyboard.press("Escape");
          }
        }

        await activePage.getByTestId("end-turn-btn").click();
      }

      // 6. Verificar persistencia completa tras recarga en medio de la partida
      await expect(pageB.getByTestId("turn-controls")).toContainText("Turno 7");
      const diceTextBefore =
        (await pageB.getByTestId("dice-readout").textContent()) ?? "";
      await pageB.reload();
      await expect(pageB.getByTestId("ws-status")).toHaveText("En vivo");
      await expect(pageB.getByTestId("dice-readout")).toHaveText(diceTextBefore);
      await expect(pageB.getByTestId("my-hand-panel")).toBeVisible();
    } finally {
      await Promise.all([ctxA.close(), ctxB.close(), ctxC.close()]);
    }
  });
});
