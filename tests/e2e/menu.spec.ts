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
