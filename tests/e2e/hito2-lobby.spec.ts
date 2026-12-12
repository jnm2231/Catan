import { expect, test } from "@playwright/test";

test.describe("Hito 2 — Lobby multijugador en tiempo real (hasta 6 jugadores)", () => {
  test("6 contextos independientes: unión en vivo, colores únicos, listo, configuración, reconexión, expulsión, transferencia y salida", async ({
    browser,
  }) => {
    const contexts = await Promise.all(
      Array.from({ length: 7 }, () => browser.newContext()),
    );
    const [ctx1, ctx2, ctx3, ctx4, ctx5, ctx6, ctx7] = contexts;

    try {
      const page1 = await ctx1!.newPage();
      const page2 = await ctx2!.newPage();
      const page3 = await ctx3!.newPage();
      const page4 = await ctx4!.newPage();
      const page5 = await ctx5!.newPage();
      const page6 = await ctx6!.newPage();
      const page7 = await ctx7!.newPage();

      // 1. Jugador 1 crea sala para 6 jugadores
      await page1.goto("/");
      await page1.getByLabel("Tu nombre en la partida").fill("Jugador 1");
      await page1.getByLabel("Capacidad de la sala").selectOption("6");
      await page1.getByRole("button", { name: "Crear nueva partida" }).click();
      await page1.waitForURL(/\/room\/[A-Z0-9]{6}$/);

      const roomCode = (await page1.getByTestId("room-code").innerText()).trim();
      await expect(page1.getByTestId("ws-status")).toHaveText("En vivo");

      // 2. Jugadores 2..5 entran (2 por código, 3..5 por enlace directo)
      await page2.goto("/");
      await page2.getByLabel("Tu nombre en la partida").fill("Jugador 2");
      await page2.getByRole("button", { name: "Entrar con código" }).click();
      await page2.getByLabel("Código de sala").fill(roomCode);
      await page2.getByRole("button", { name: "Entrar en la sala" }).click();
      await expect(page2.getByTestId("ws-status")).toHaveText("En vivo");

      for (const [idx, page] of [
        [3, page3],
        [4, page4],
        [5, page5],
      ] as const) {
        await page.goto(`/room/${roomCode}`);
        await page
          .getByLabel("Elige tu nombre para entrar")
          .fill(`Jugador ${idx}`);
        await page.getByRole("button", { name: "Unirse a la sala" }).click();
        await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
      }

      // 3. Selección de color único: Jugador 2 cambia a Turquesa (teal, aún libre)
      await expect(page2.getByTestId("color-option-teal")).toBeEnabled();
      await page2.getByTestId("color-option-teal").click();
      await expect(page2.getByTestId("color-option-teal")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await expect(page1.getByTestId("color-option-teal")).toBeDisabled();
      await expect(page1.getByTestId("color-option-teal")).toContainText(
        "Jugador 2",
      );

      // 4. Jugador 6 entra y ocupa la 6.ª plaza
      await page6.goto(`/room/${roomCode}`);
      await page6.getByLabel("Elige tu nombre para entrar").fill("Jugador 6");
      await page6.getByRole("button", { name: "Unirse a la sala" }).click();
      await expect(page6.getByTestId("ws-status")).toHaveText("En vivo");
      await expect(page1.getByTestId("player-row-Jugador 6")).toContainText("En línea");
      await expect(page2.getByTestId("player-row-Jugador 6")).toContainText("En línea");

      // Todos ven a los 6 jugadores en tiempo real
      for (const page of [page1, page2, page3, page4, page5, page6]) {
        const list = page.getByTestId("players-list");
        for (let i = 1; i <= 6; i += 1) {
          await expect(list).toContainText(`Jugador ${i}`);
        }
      }

      // 5. Un 7.º jugador no puede entrar porque la sala está llena
      await page7.goto("/");
      await page7.getByLabel("Tu nombre en la partida").fill("Jugador 7");
      await page7.getByRole("button", { name: "Entrar con código" }).click();
      await page7.getByLabel("Código de sala").fill(roomCode);
      await page7.getByRole("button", { name: "Entrar en la sala" }).click();
      await expect(page7.getByTestId("error-banner")).toContainText(
        "La sala está completa",
      );

      // 6. Estado Listo en tiempo real
      await page2.getByTestId("ready-toggle-btn").click();
      await expect(page1.getByTestId("player-row-Jugador 2")).toContainText(
        "Listo",
      );

      // 7. Configuración del anfitrión sincronizada a todos
      await page1.getByLabel("Puntos para la victoria").selectOption("12");
      await page1
        .getByLabel("Generación del tablero")
        .selectOption("balanced_random");
      await page1.getByLabel("Ladrón amigable").check();
      await expect(page1.getByText("Tablero ampliado", { exact: false })).toBeVisible();
      await expect(page1.getByLabel(/Reglas para 5–6|temporizador/i)).toHaveCount(0);

      await expect(page2.getByLabel("Puntos para la victoria")).toHaveValue(
        "12",
      );
      await expect(page2.getByLabel("Puntos para la victoria")).toBeDisabled();
      await expect(page2.getByLabel("Generación del tablero")).toHaveValue(
        "balanced_random",
      );
      await expect(page2.getByLabel("Ladrón amigable")).toBeChecked();
      await expect(page2.getByLabel("Ladrón amigable")).toBeDisabled();
      await expect(page2.getByTestId("start-game-btn")).toHaveCount(0);

      // 8. Recarga de página mantiene sesión, color y estado Listo
      await page2.reload();
      await expect(page2.getByTestId("ws-status")).toHaveText("En vivo");
      await expect(page2.getByTestId("color-option-teal")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await expect(page2.getByTestId("player-row-Jugador 2")).toContainText(
        "Listo",
      );

      // 9. Desconexión del anfitrión no destruye la sala
      await page1.close();
      await expect(page2.getByTestId("player-row-Jugador 1")).toContainText(
        "Desconectado",
      );
      await expect(page2.getByTestId("ws-status")).toHaveText("En vivo");

      // Anfitrión vuelve a abrir la URL en su contexto y recupera su rol
      const page1Reopened = await ctx1!.newPage();
      await page1Reopened.goto(`/room/${roomCode}`);
      await expect(page1Reopened.getByTestId("ws-status")).toHaveText(
        "En vivo",
      );
      await expect(
        page1Reopened.getByTestId("player-row-Jugador 1"),
      ).toContainText("Anfitrión");
      await expect(page2.getByTestId("player-row-Jugador 1")).toContainText("En línea");

      // 10. Expulsión de Jugador 6 por el anfitrión
      await page1Reopened
        .getByTestId("player-row-Jugador 6")
        .getByRole("button", { name: "Expulsar" })
        .click();

      await expect(page1Reopened.getByRole("dialog")).toContainText("Jugador 6");
      await page1Reopened.getByRole("button", { name: "Cancelar" }).click();
      await expect(page6.getByTestId("ws-status")).toHaveText("En vivo");
      await page1Reopened.getByTestId("player-row-Jugador 6").getByRole("button", { name: "Expulsar" }).click();
      await page1Reopened.getByTestId("confirm-action").click();
      await page6.waitForURL("/");
      await expect(page6.getByTestId("error-banner")).toContainText(
        "expulsado",
      );
      await expect(page2.getByTestId("players-list")).not.toContainText(
        "Jugador 6",
      );

      // 11. Transferencia de anfitrión a Jugador 2 y salida voluntaria de Jugador 1
      await page1Reopened
        .getByTestId("player-row-Jugador 2")
        .getByRole("button", { name: "Hacer anfitrión" })
        .click();
      await page1Reopened.getByTestId("confirm-action").click();
      await expect(page2.getByTestId("player-row-Jugador 2")).toContainText(
        "Anfitrión",
      );
      await expect(page2.getByLabel("Puntos para la victoria")).toBeEnabled();

      await page1Reopened
        .getByRole("button", { name: "Abandonar sala" })
        .click();
      await page1Reopened.getByTestId("confirm-action").click();
      await page1Reopened.waitForURL("/");
      await expect(page2.getByTestId("players-list")).not.toContainText(
        "Jugador 1",
      );
    } finally {
      await Promise.all(contexts.map((c) => c.close()));
    }
  });

  test("el servidor rechaza operaciones WebSocket no autorizadas y colores ya ocupados", async ({
    browser,
  }) => {
    const ctxHost = await browser.newContext();
    const ctxGuest = await browser.newContext();

    try {
      const pageHost = await ctxHost.newPage();
      const pageGuest = await ctxGuest.newPage();

      await pageHost.goto("/");
      await pageHost.getByLabel("Tu nombre en la partida").fill("Anfitriona");
      await pageHost
        .getByRole("button", { name: "Crear nueva partida" })
        .click();
      await pageHost.waitForURL(/\/room\/[A-Z0-9]{6}$/);
      const roomCode = (
        await pageHost.getByTestId("room-code").innerText()
      ).trim();

      await pageGuest.goto("/");
      await pageGuest.getByLabel("Tu nombre en la partida").fill("Invitado");
      await pageGuest.getByRole("button", { name: "Entrar con código" }).click();
      await pageGuest.getByLabel("Código de sala").fill(roomCode);
      await pageGuest.getByRole("button", { name: "Entrar en la sala" }).click();
      await expect(pageGuest.getByTestId("ws-status")).toHaveText("En vivo");

      // Extraemos el sessionToken de Invitado desde localStorage para probar rechazo directo en servidor
      const guestSessionRaw = await pageGuest.evaluate((code) => {
        return window.localStorage.getItem(`hexia:session:${code}`);
      }, roomCode);
      expect(guestSessionRaw).not.toBeNull();
      const guestSession = JSON.parse(guestSessionRaw!) as {
        sessionToken: string;
      };

      const errorsReceived = await pageGuest.evaluate(
        async ({ code, token }) => {
          const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
          const ws = new WebSocket(
            `${protocol}//${window.location.host}/ws/rooms/${code}`,
          );
          const errors: Array<{ code: string; message: string }> = [];

          await new Promise<void>((resolve, reject) => {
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
              if (typeof ev.data !== "string" || ev.data === "pong") {
                return;
              }
              const msg = JSON.parse(ev.data) as {
                type: string;
                code?: string;
                message?: string;
              };
              if (msg.type === "WELCOME") {
                // Intento no autorizado de cambiar configuración y elegir color ocupado
                ws.send(
                  JSON.stringify({
                    type: "LOBBY_UPDATE_CONFIG",
                    config: { victoryPointsToWin: 15 },
                  }),
                );
                ws.send(
                  JSON.stringify({
                    type: "LOBBY_SELECT_COLOR",
                    color: "terracotta",
                  }),
                );
              } else if (msg.type === "ERROR" && msg.code && msg.message) {
                errors.push({ code: msg.code, message: msg.message });
                if (errors.length >= 2) {
                  ws.close();
                  resolve();
                }
              }
            });
            ws.addEventListener("error", () =>
              reject(new Error("WebSocket error")),
            );
          });

          return errors;
        },
        { code: roomCode, token: guestSession.sessionToken },
      );

      expect(errorsReceived.map((e) => e.code)).toEqual([
        "UNAUTHORIZED",
        "COLOR_TAKEN",
      ]);
    } finally {
      await Promise.all([ctxHost.close(), ctxGuest.close()]);
    }
  });
});
