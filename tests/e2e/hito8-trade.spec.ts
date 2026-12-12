import { expect, test, type Page } from "@playwright/test";

const RESOURCE_KEYS = ["lumber", "brick", "wool", "grain", "ore"] as const;
type ResourceKey = (typeof RESOURCE_KEYS)[number];

async function placeSetupStep(page: Page, vertexPickIndex = 0) {
  const vertices = page.locator('[data-legal-vertex="true"]');
  const count = await vertices.count();
  const idx = Math.min(vertexPickIndex, Math.max(0, count - 1));
  await vertices.nth(idx).click({ force: true });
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

async function readHand(page: Page): Promise<Record<ResourceKey, number>> {
  await expect(page.getByTestId("my-hand-panel")).toHaveAttribute(
    "data-animating-resources",
    "false",
  );
  return await page.evaluate(() => {
    const keys = ["lumber", "brick", "wool", "grain", "ore"] as const;
    const out = { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
    for (const k of keys) {
      const el = document.querySelector(
        `[data-testid="my-resource-${k}"] .resource-qty`,
      );
      out[k] = Number(el?.textContent ?? "0");
    }
    return out;
  });
}

test.describe("Hito 8 — Sistema de comercio", () => {
  test("permite propuestas entre jugadores con rechazo parcial, intercambio atómico y comercio con banco/puertos", async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const ctxC = await browser.newContext();

    try {
      const pageA = await ctxA.newPage();
      const pageB = await ctxB.newPage();
      const pageC = await ctxC.newPage();

      // 1. Crear sala 3p con mapa fijo y orden determinista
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

      // 2. Completar colocación inicial repartiendo los 2.º poblados por zonas distintas
      await placeSetupStep(pageA, 0);
      await expect(pageB.getByTestId("turn-banner")).toContainText("Tu turno");
      await placeSetupStep(pageB, 4);
      await expect(pageC.getByTestId("turn-banner")).toContainText("Tu turno");
      await placeSetupStep(pageC, 10);

      await expect(pageC.getByTestId("turn-banner")).toContainText("2.º poblado");
      await placeSetupStep(pageC, 12);
      await expect(pageB.getByTestId("turn-banner")).toContainText("2.º poblado");
      await placeSetupStep(pageB, 6);
      await expect(pageA.getByTestId("turn-banner")).toContainText("2.º poblado");
      await placeSetupStep(pageA, 2);

      // 3. Turno 1: Alicia tira los dados -> MAIN, abre Comercio con el banco y muestra ratios
      await rollToMain(pageA, [pageA, pageB, pageC]);
      await expect(pageA.getByTestId("open-bank-trade-btn")).toBeEnabled();
      await pageA.getByTestId("open-bank-trade-btn").click();
      await expect(pageA.getByTestId("trade-panel")).toBeVisible();
      await expect(pageA.getByTestId("trade-rate-lumber")).toBeVisible();

      // 4. El servidor rechaza TRADE_BANK inválido (mismo recurso) vía WS
      const aliciaSessionRaw = await pageA.evaluate(
        (code) => window.localStorage.getItem(`hexia:session:${code}`),
        roomCode,
      );
      const aliciaToken = (
        JSON.parse(aliciaSessionRaw!) as { sessionToken: string }
      ).sessionToken;

      const invalidTradeCode = await pageA.evaluate(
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
                    actionId: "invalid-bank-same-res",
                    expectedRevision: msg.revision,
                    action: {
                      type: "TRADE_BANK",
                      give: "lumber",
                      receive: "lumber",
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
        { code: roomCode, token: aliciaToken },
      );
      expect(invalidTradeCode).toBe("ILLEGAL_ACTION");
      await pageA.reload();
      await expect(pageA.getByTestId("ws-status")).toHaveText("En vivo");

      // 5. Garantizar que el jugador en turno tiene un recurso A y un oponente un recurso B distinto
      const players = [
        { page: pageA, name: "Alicia" },
        { page: pageB, name: "Bruno" },
        { page: pageC, name: "Clara" },
      ];
      let proposerIdx = 0;
      let accepterIdx = 1;
      let declinerIdx = 2;
      let giveRes: ResourceKey | null = null;
      let reqRes: ResourceKey | null = null;

      for (let safety = 0; safety < 6; safety += 1) {
        const hands = await Promise.all(players.map((p) => readHand(p.page)));
        const activeHand = hands[proposerIdx]!;
        const oppIndices = [0, 1, 2].filter((idx) => idx !== proposerIdx);

        for (const g of RESOURCE_KEYS) {
          if (activeHand[g] < 1) continue;
          for (const oi of oppIndices) {
            for (const r of RESOURCE_KEYS) {
              if (r !== g && hands[oi]![r] >= 1) {
                giveRes = g;
                reqRes = r;
                accepterIdx = oi;
                declinerIdx = oppIndices.find((x) => x !== oi)!;
                break;
              }
            }
            if (giveRes) break;
          }
          if (giveRes) break;
        }
        if (giveRes && reqRes) break;

        // Pasar turno y tirar en el siguiente si aún no hay par distinto
        await players[proposerIdx]!.page.getByTestId("end-turn-btn").click();
        proposerIdx = (proposerIdx + 1) % 3;
        await rollToMain(
          players[proposerIdx]!.page,
          players.map((p) => p.page),
        );
      }

      expect(giveRes).not.toBeNull();
      expect(reqRes).not.toBeNull();

      const proposerPage = players[proposerIdx]!.page;
      const accepterPage = players[accepterIdx]!.page;
      const declinerPage = players[declinerIdx]!.page;

      const proposerBefore = await readHand(proposerPage);
      const accepterBefore = await readHand(accepterPage);

      // 6. Proponer oferta abierta entre jugadores
      await proposerPage.getByTestId("open-general-trade-btn").click();
      await proposerPage.getByTestId(`trade-offer-plus-${giveRes!}`).click();
      await proposerPage.getByTestId(`trade-request-plus-${reqRes!}`).click();
      await proposerPage.getByTestId("propose-trade-btn").click();

      for (const page of [pageA, pageB, pageC]) {
        await expect(page.getByTestId("active-trade-offer")).toBeVisible();
      }

      // 7. Un oponente rechaza; la oferta permanece abierta y el otro acepta atómicamente
      await declinerPage.getByTestId("decline-trade-btn").click();
      await expect(declinerPage.getByTestId("active-trade-offer")).toContainText(
        "Oferta rechazada",
      );
      await expect(accepterPage.getByTestId("accept-trade-btn")).toBeEnabled();

      await accepterPage.getByTestId("accept-trade-btn").click();

      for (const page of [pageA, pageB, pageC]) {
        await expect(page.getByTestId("active-trade-offer")).toBeHidden();
        await expect(page.getByTestId("action-log")).toContainText(
          "aceptó el intercambio",
        );
      }

      const proposerAfter = await readHand(proposerPage);
      const accepterAfter = await readHand(accepterPage);

      expect(proposerAfter[giveRes!]).toBe(proposerBefore[giveRes!] - 1);
      expect(proposerAfter[reqRes!]).toBe(proposerBefore[reqRes!] + 1);
      expect(accepterAfter[giveRes!]).toBe(accepterBefore[giveRes!] + 1);
      expect(accepterAfter[reqRes!]).toBe(accepterBefore[reqRes!] - 1);

      // 8. Recarga conserva las cartas intercambiadas
      await accepterPage.reload();
      await expect(accepterPage.getByTestId("ws-status")).toHaveText("En vivo");
      const accepterReloaded = await readHand(accepterPage);
      expect(accepterReloaded).toEqual(accepterAfter);
    } finally {
      await Promise.all([ctxA.close(), ctxB.close(), ctxC.close()]);
    }
  });
});
