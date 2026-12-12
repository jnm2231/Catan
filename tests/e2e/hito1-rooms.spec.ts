import { expect, test } from "@playwright/test";

test.describe("Hito 1 — Pantalla principal, creación de salas y sesiones", () => {
  test("flujo completo multijugador: crear sala, entrar por código, recargar, entrar por enlace directo y aislamiento entre salas", async ({
    browser,
  }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const contextC = await browser.newContext();
    const contextD = await browser.newContext();

    try {
      const pageA = await contextA.newPage();
      const pageB = await contextB.newPage();
      const pageC = await contextC.newPage();
      const pageD = await contextD.newPage();

      // 1. Context A: crear sala como "Alicia"
      await pageA.goto("/");
      await expect(pageA.getByTestId("server-status")).toContainText(
        "Servidor activo",
      );

      await pageA.getByLabel("Tu nombre en la partida").fill("Alicia");
      await pageA
        .getByRole("button", { name: "Crear nueva partida" })
        .click();

      await pageA.waitForURL(/\/room\/[A-Z0-9]{6}$/);
      const roomCode = (await pageA.getByTestId("room-code").innerText()).trim();
      expect(roomCode).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);

      await expect(pageA.getByTestId("players-list")).toContainText("Alicia");
      await expect(pageA.getByTestId("players-list")).toContainText("Anfitrión");
      await expect(pageA.getByTestId("players-list")).toContainText("Tú");

      // 2. Context B: entrar mediante código desde la pantalla principal
      await pageB.goto("/");
      await pageB.getByLabel("Tu nombre en la partida").fill("Bruno");
      await pageB.getByRole("button", { name: "Entrar con código" }).click();
      await pageB.getByLabel("Código de sala").fill(roomCode.toLowerCase());
      await pageB
        .getByRole("button", { name: "Entrar en la sala" })
        .click();

      await pageB.waitForURL(new RegExp(`/room/${roomCode}$`));
      await expect(pageB.getByTestId("players-list")).toContainText("Alicia");
      await expect(pageB.getByTestId("players-list")).toContainText("Bruno");

      // 3. Context B recarga la página -> mantiene su sesión sin volver a pedir nombre
      await pageB.reload();
      await expect(pageB.getByTestId("room-code")).toHaveText(roomCode);
      await expect(pageB.getByTestId("players-list")).toContainText("Bruno");
      await expect(pageB.getByTestId("players-list")).toContainText("Tú");

      // 4. Context C abre el enlace directo de invitación -> entra como "Clara"
      await pageC.goto(`/room/${roomCode}`);
      await expect(
        pageC.getByRole("heading", { name: `Invitación a la sala ${roomCode}` }),
      ).toBeVisible();
      await pageC.getByLabel("Elige tu nombre para entrar").fill("Clara");
      await pageC
        .getByRole("button", { name: "Unirse a la sala" })
        .click();

      await expect(pageC.getByTestId("players-list")).toContainText("Alicia");
      await expect(pageC.getByTestId("players-list")).toContainText("Bruno");
      await expect(pageC.getByTestId("players-list")).toContainText("Clara");

      // 5. Context A recibe en tiempo real a los 3 jugadores sin recargar
      await expect(pageA.getByTestId("players-list")).toContainText("Bruno");
      await expect(pageA.getByTestId("players-list")).toContainText("Clara");

      // 6. Salas independientes: Context D crea su propia sala con "Diego"
      await pageD.goto("/");
      await pageD.getByLabel("Tu nombre en la partida").fill("Diego");
      await pageD
        .getByRole("button", { name: "Crear nueva partida" })
        .click();
      await pageD.waitForURL(/\/room\/[A-Z0-9]{6}$/);
      const roomCodeD = (
        await pageD.getByTestId("room-code").innerText()
      ).trim();

      expect(roomCodeD).not.toBe(roomCode);
      await expect(pageD.getByTestId("players-list")).toContainText("Diego");
      await expect(pageD.getByTestId("players-list")).not.toContainText(
        "Alicia",
      );
    } finally {
      await Promise.all([
        contextA.close(),
        contextB.close(),
        contextC.close(),
        contextD.close(),
      ]);
    }
  });

  test("muestra errores comprensibles para códigos inexistentes, nombres inválidos y nombres duplicados", async ({
    browser,
  }) => {
    const contextHost = await browser.newContext();
    const contextGuest = await browser.newContext();

    try {
      const pageHost = await contextHost.newPage();
      const pageGuest = await contextGuest.newPage();

      // Código inexistente
      await pageGuest.goto("/");
      await pageGuest.getByLabel("Tu nombre en la partida").fill("Elena");
      await pageGuest.getByRole("button", { name: "Entrar con código" }).click();
      await pageGuest.getByLabel("Código de sala").fill("ZZZZZZ");
      await pageGuest
        .getByRole("button", { name: "Entrar en la sala" })
        .click();

      await expect(pageGuest.getByTestId("error-banner")).toContainText(
        "No existe ninguna sala con ese código",
      );

      await pageGuest.getByRole("button", { name: "Volver", exact: true }).click();
      // Nombre demasiado corto
      await pageGuest.getByLabel("Tu nombre en la partida").fill("E");
      await pageGuest
        .getByRole("button", { name: "Crear nueva partida" })
        .click();
      await expect(pageGuest.getByTestId("error-banner")).toContainText(
        "entre 2 y 24 caracteres",
      );

      // Crear sala real y probar nombre duplicado (insensible a mayúsculas)
      await pageHost.goto("/");
      await pageHost.getByLabel("Tu nombre en la partida").fill("Marcos");
      await pageHost
        .getByRole("button", { name: "Crear nueva partida" })
        .click();
      await pageHost.waitForURL(/\/room\/[A-Z0-9]{6}$/);
      const code = (await pageHost.getByTestId("room-code").innerText()).trim();

      await pageGuest.getByLabel("Tu nombre en la partida").fill("marcos");
      await pageGuest.getByRole("button", { name: "Entrar con código" }).click();
      await pageGuest.getByLabel("Código de sala").fill(code);
      await pageGuest
        .getByRole("button", { name: "Entrar en la sala" })
        .click();

      await expect(pageGuest.getByTestId("error-banner")).toContainText(
        "Ya hay otro jugador con ese nombre",
      );
    } finally {
      await Promise.all([contextHost.close(), contextGuest.close()]);
    }
  });
});
