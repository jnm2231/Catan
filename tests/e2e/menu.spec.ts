import { expect, test } from "@playwright/test";

test("keeps menu actions, code entry and accessible settings usable after rotations", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await page.goto("/");
    const name = page.getByLabel("Tu nombre en la partida");
    await name.fill("Nicolás Fernández Montes");
    for (const [width, height] of [[320, 568], [390, 844], [568, 320], [800, 260], [844, 390], [768, 1024], [1366, 768], [2560, 1440]] as const) {
      await page.setViewportSize({ width, height });
      const join = page.getByRole("button", { name: "Entrar con código" });
      await expect(join).toBeInViewport({ ratio: 1 });
      await join.tap();
      await expect(page.getByLabel("Código de sala")).toBeFocused();
      const back = page.getByRole("button", { name: "Volver", exact: true });
      await expect(back).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => Array.from(document.querySelectorAll(".menu-panel,.menu-field,.wordmark,.menu-actions"))
        .filter((node) => node.scrollWidth > node.clientWidth + 2).map((node) => node.className))).toEqual([]);
      await back.tap();
      await expect(name).toHaveValue("Nicolás Fernández Montes");
    }
    const settings = page.getByRole("button", { name: "Ajustes" });
    await settings.focus();
    await page.keyboard.press("Enter");
    await page.getByTestId("anim-mode-reduced").click();
    await expect(page.getByTestId("anim-mode-reduced")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(settings).toBeFocused();
    await page.reload();
    await settings.tap();
    await expect(page.getByTestId("anim-mode-reduced")).toHaveAttribute("aria-pressed", "true");
  } finally {
    await context.close();
  }
});

test("keeps lobby controls reachable across rotations and guards a solo start", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await page.goto("/");
    await page.getByLabel("Tu nombre en la partida").fill("Nicolás Fernández Montes");
    await page.getByRole("button", { name: "Crear nueva partida" }).tap();
    await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
    const color = page.getByTestId("color-option-terracotta");
    await color.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByTestId("color-option-navy")).toHaveAttribute("aria-checked", "true");
    const start = page.getByTestId("start-game-btn");
    const toggle = page.getByLabel("Ladrón amigable");

    for (const [width, height] of [[320, 568], [390, 844], [568, 320], [800, 260], [844, 390], [768, 1024], [1366, 768]] as const) {
      await page.setViewportSize({ width, height });
      await expect(start).toBeInViewport({ ratio: 1 });
      await toggle.scrollIntoViewIfNeeded();
      await expect(toggle).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => Array.from(document.querySelectorAll(".room-scroll,.crew-list,.rules,.room-foot,.room-invite"))
        .filter((node) => node.scrollWidth > node.clientWidth + 2).map((node) => node.className))).toEqual([]);
      await expect(start).toBeInViewport({ ratio: 1 });
    }
    await start.tap();
    await expect(page.getByRole("dialog")).toContainText("Estás a solas");
    await page.keyboard.press("Escape");
    await expect(start).toBeVisible();
    await start.tap();
    await page.getByTestId("confirm-action").tap();
    await expect(page.getByTestId("board-screen")).toBeVisible();
    const first = page.locator('[data-legal-vertex="true"]').first();
    const initial = await first.getAttribute("data-vertex-id");
    await first.focus();
    await page.keyboard.press("ArrowRight");
    const chosen = page.locator('[data-legal-vertex="true"]:focus');
    await expect(chosen).toHaveCount(1);
    const id = await chosen.getAttribute("data-vertex-id");
    expect(id).not.toBe(initial);
    await page.keyboard.press("Enter");
    await expect(page.locator(`[data-piece-settlement="${id}"]`)).toHaveCount(1);
    await page.locator('[data-legal-edge="true"]').first().focus();
    await page.keyboard.press("Space");
    await expect(page.locator("[data-piece-road]")).toHaveCount(1);
  } finally {
    await context.close();
  }
});
