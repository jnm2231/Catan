import { expect, test, type Page } from "@playwright/test";

const SCREENSHOT_DIR =
  "C:/Users/Juan Nicolás/.gemini/antigravity/brain/b0648ad4-6860-472d-8bdb-9e607b7a07cf/scratch";

const VIEWPORTS = [
  { name: "1366x768", width: 1366, height: 768 },
  { name: "1920x1080", width: 1920, height: 1080 },
  { name: "2560x1440", width: 2560, height: 1440 },
] as const;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

function rectsOverlap(a: Rect, b: Rect, tolerance = 2): boolean {
  return !(
    a.right <= b.x + tolerance ||
    b.right <= a.x + tolerance ||
    a.bottom <= b.y + tolerance ||
    b.bottom <= a.y + tolerance
  );
}

async function placeNextSetupTurn(page: Page) {
  await page.locator('[data-legal-vertex="true"]').first().click({ force: true });
  await expect(page.locator('[data-legal-edge="true"]').first()).toBeAttached();
  await page.locator('[data-legal-edge="true"]').first().click({ force: true });
}

async function assertHudLayoutAtViewport(
  page: Page,
  viewport: (typeof VIEWPORTS)[number],
  expectedPlayers: number,
) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.waitForTimeout(120);

  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const readRect = (selector: string) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: r.left,
        y: r.top,
        width: r.width,
        height: r.height,
        right: r.right,
        bottom: r.bottom,
      };
    };

    const playerRects = Array.from(
      document.querySelectorAll('[data-testid^="game-player-"]'),
    ).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        x: r.left,
        y: r.top,
        width: r.width,
        height: r.height,
        right: r.right,
        bottom: r.bottom,
      };
    });

    const bottomRows = [
      readRect('[data-testid="my-hand-panel"]'),
      readRect('[data-testid="build-panel"]'),
    ];

    const actionLogEl = document.querySelector('[data-testid="action-log"]');
    const actionLogRect = actionLogEl?.getBoundingClientRect() ?? null;

    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: doc.scrollWidth,
      scrollHeight: doc.scrollHeight,
      topbar: readRect('[data-testid="game-topbar"]'),
      playersBar: readRect('[data-testid="game-players-panel"]'),
      awardRack: readRect(".board-award-rack"),
      boardStage: readRect('[data-testid="hex-board-stage"]'),
      turnBanner: readRect('[data-testid="turn-banner"]'),
      sidebar: readRect('[data-testid="board-sidebar"]'),
      devCardsPanel: readRect('[data-testid="dev-cards-panel"]'),
      bottomBar: readRect('[data-testid="bottom-hud-bar"]'),
      tradeDrawer: readRect('[data-testid="trade-panel"]'),
      bankBtn: readRect('[data-testid="open-bank-trade-btn"]'),
      generalTradeBtn: readRect('[data-testid="open-general-trade-btn"]'),
      opponentTradeBtns: document.querySelectorAll('[data-testid^="trade-player-"]')
        .length,
      playerRects,
      bottomRows,
      actionLogHeight: actionLogRect?.height ?? 0,
      zoomControlsCount: document.querySelectorAll(
        '[data-testid="board-zoom-label"], .board-controls',
      ).length,
    };
  });

  // Zero general scroll or horizontal overflow
  expect(
    metrics.scrollHeight,
    `Vertical overflow at ${viewport.name} (${expectedPlayers}p)`,
  ).toBeLessThanOrEqual(metrics.innerHeight + 1);
  expect(
    metrics.scrollWidth,
    `Horizontal overflow at ${viewport.name} (${expectedPlayers}p)`,
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);

  expect(metrics.topbar).not.toBeNull();
  expect(metrics.playersBar).not.toBeNull();
  expect(metrics.boardStage).not.toBeNull();
  expect(metrics.turnBanner).not.toBeNull();
  expect(metrics.sidebar).not.toBeNull();
  expect(metrics.devCardsPanel).not.toBeNull();
  expect(metrics.bottomBar).not.toBeNull();
  expect(metrics.bankBtn).not.toBeNull();
  expect(metrics.generalTradeBtn).not.toBeNull();
  expect(metrics.opponentTradeBtns).toBe(expectedPlayers - 1);
  expect(metrics.actionLogHeight).toBe(0);
  expect(metrics.zoomControlsCount).toBe(0);

  // Full-bleed background board spans the viewport
  expect(metrics.boardStage!.width).toBeGreaterThanOrEqual(
    metrics.innerWidth - 2,
  );
  expect(metrics.boardStage!.height).toBeGreaterThanOrEqual(
    metrics.innerHeight - 2,
  );

  // Turn status lives cleanly inside right dock; dev cards live inside right dock
  expect(metrics.turnBanner!.x).toBeGreaterThanOrEqual(metrics.sidebar!.x - 1);
  expect(metrics.turnBanner!.right).toBeLessThanOrEqual(
    metrics.sidebar!.right + 1,
  );
  expect(metrics.devCardsPanel!.x).toBeGreaterThanOrEqual(
    metrics.sidebar!.x - 1,
  );

  // Floating HUD regions stay within viewport bounds and never overlap each other
  const floatingRegions: Rect[] = [
    metrics.topbar!,
    metrics.playersBar!,
    metrics.sidebar!,
    metrics.bottomBar!,
    ...(metrics.awardRack ? [metrics.awardRack] : []),
  ];

  for (const r of floatingRegions) {
    expect(r.x).toBeGreaterThanOrEqual(-1);
    expect(r.y).toBeGreaterThanOrEqual(-1);
    expect(r.right).toBeLessThanOrEqual(metrics.innerWidth + 2);
    expect(r.bottom).toBeLessThanOrEqual(metrics.innerHeight + 2);
  }
  for (let i = 0; i < floatingRegions.length; i += 1) {
    for (let j = i + 1; j < floatingRegions.length; j += 1) {
      expect(
        rectsOverlap(floatingRegions[i]!, floatingRegions[j]!),
        `Floating HUD overlap ${i} vs ${j} at ${viewport.name}`,
      ).toBe(false);
    }
  }

  // Player list forms 1 vertical left column without card overlap
  expect(metrics.playerRects).toHaveLength(expectedPlayers);
  const firstLeft = metrics.playerRects[0]!.x;
  for (let i = 0; i < metrics.playerRects.length; i += 1) {
    expect(Math.abs(metrics.playerRects[i]!.x - firstLeft)).toBeLessThanOrEqual(
      3,
    );
    for (let j = i + 1; j < metrics.playerRects.length; j += 1) {
      expect(
        rectsOverlap(metrics.playerRects[i]!, metrics.playerRects[j]!),
      ).toBe(false);
    }
  }

  // Bottom HUD dock is centered and keeps resources/bank stacked above build costs
  const bottomCenter = (metrics.bottomBar!.x + metrics.bottomBar!.right) / 2;
  expect(Math.abs(bottomCenter - metrics.innerWidth / 2)).toBeLessThanOrEqual(
    24,
  );
  expect(metrics.bottomBar!.width / metrics.innerWidth).toBeGreaterThanOrEqual(
    0.42,
  );
  expect(metrics.bottomBar!.width / metrics.innerWidth).toBeLessThanOrEqual(
    0.62,
  );
  for (const row of metrics.bottomRows) {
    expect(row).not.toBeNull();
  }
  expect(
    rectsOverlap(metrics.bottomRows[0]!, metrics.bottomRows[1]!),
  ).toBe(false);

  // Right sidebar cards keep stable fixed dimensions between Setup and Main phases
  const turnControlsHeight = await page
    .getByTestId("turn-controls")
    .evaluate((el) => el.getBoundingClientRect().height);
  expect(Math.abs(turnControlsHeight - 198)).toBeLessThanOrEqual(4);
  expect(Math.abs(metrics.devCardsPanel!.height - 224)).toBeLessThanOrEqual(4);
}

test.describe("HUD estratégico en partida — Validación multi-resolución", () => {
  test("mantiene diseño sin scroll ni solapamientos en 1366x768, 1920x1080 y 2560x1440 (3 y 6 jugadores)", async ({
    browser,
  }) => {
    const captureScreenshots = process.env.CAPTURE_HUD_SCREENSHOTS === "1";

    // --- 1. Partida de 3 jugadores hasta fase MAIN ---
    const ctx3 = await Promise.all([
      browser.newContext(),
      browser.newContext(),
      browser.newContext(),
    ]);

    try {
      const [p1, p2, p3] = await Promise.all(ctx3.map((c) => c.newPage()));

      await p1!.goto("/");
      await p1!.getByLabel("Tu nombre en la partida").fill("Alicia");
      await p1!.getByLabel("Capacidad de la sala").selectOption("3");
      await p1!.getByRole("button", { name: "Crear nueva partida" }).click();
      await p1!.waitForURL(/\/room\/[A-Z0-9]{6}$/);
      const roomCode3 = (await p1!.getByTestId("room-code").innerText()).trim();

      for (const [page, name] of [
        [p2!, "Bruno"],
        [p3!, "Clara"],
      ] as const) {
        await page.goto(`/room/${roomCode3}`);
        await page.getByLabel("Elige tu nombre para entrar").fill(name);
        await page.getByRole("button", { name: "Unirse a la sala" }).click();
        await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
      }

      await p1!.getByLabel("Generación del tablero").selectOption("fixed");
      await p1!.getByLabel("Orden inicial aleatorio").uncheck();
      await p1!.getByTestId("start-game-btn").click();
      for (const page of [p1!, p2!, p3!]) {
        await expect(page.getByTestId("board-screen")).toBeVisible();
      }

      await p1!.locator('[data-legal-vertex="true"]').first().click({ force: true });
      await expect(p1!.locator('[data-legal-edge="true"]').first()).toBeAttached();
      if (captureScreenshots) {
        await p1!.setViewportSize({ width: 1366, height: 768 });
        await p1!.waitForTimeout(100);
        await p1!.screenshot({
          path: `${SCREENSHOT_DIR}/hud-legal-roads-1366x768.png`,
        });
      }
      await p1!.locator('[data-legal-edge="true"]').first().click({ force: true });
      await placeNextSetupTurn(p2!);
      await placeNextSetupTurn(p3!);
      await placeNextSetupTurn(p3!);
      await placeNextSetupTurn(p2!);
      await placeNextSetupTurn(p1!);

      await expect(p1!.getByTestId("roll-dice-btn")).toBeEnabled();
      await p1!.getByTestId("roll-dice-btn").click();
      await expect(p1!.getByTestId("roll-dice-btn")).toBeHidden();
      await expect(p1!.getByTestId("dice-readout")).toContainText("=");

      // Si sale 7, avanzar cualquier descarte/ladrón rápido para capturar vista MAIN
      if (
        await p1!
          .getByTestId("robber-panel")
          .isVisible()
          .catch(() => false)
      ) {
        for (const p of [p1!, p2!, p3!]) {
          const btn = p.getByTestId("confirm-discard-btn");
          if (await btn.isVisible().catch(() => false)) {
            const keys = ["lumber", "brick", "wool", "grain", "ore"] as const;
            for (let step = 0; step < 12; step += 1) {
              if (await btn.isEnabled().catch(() => false)) break;
              for (const k of keys) {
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
        if ((await p1!.locator("[data-legal-robber-hex]").count()) > 0) {
          await p1!
            .locator("[data-legal-robber-hex]")
            .first()
            .click({ force: true });
          await expect(
            p1!.locator("[data-legal-robber-hex]"),
          ).toHaveCount(0);
        }
        const stealBtn = p1!.locator('[data-testid^="steal-victim-"]').first();
        if (await stealBtn.isVisible().catch(() => false)) {
          await stealBtn.click();
        }
      }

      await expect(p1!.getByTestId("end-turn-btn")).toBeEnabled();
      await expect(p1!.getByTestId("selection-inspector")).toBeHidden();

      // Abrir Info popover temporalmente y verificar que tampoco genera scroll
      await p1!.getByTestId("info-toggle-btn").click();
      await expect(p1!.getByTestId("selection-inspector")).toBeVisible();
      await p1!.getByTestId("info-toggle-btn").click();
      await expect(p1!.getByTestId("selection-inspector")).toBeHidden();

      for (const vp of VIEWPORTS) {
        await assertHudLayoutAtViewport(p1!, vp, 3);
        if (captureScreenshots) {
          await p1!.screenshot({
            path: `${SCREENSHOT_DIR}/hud-3p-${vp.name}.png`,
          });
        }
        // Verificar apertura del cajón de comercio (Banco y Oferta general) sin scroll ni solapamientos
        await p1!.getByTestId("open-bank-trade-btn").click();
        await expect(p1!.getByTestId("trade-panel")).toBeVisible();
        await assertHudLayoutAtViewport(p1!, vp, 3);
        if (captureScreenshots && vp.name === "1366x768") {
          await p1!.screenshot({
            path: `${SCREENSHOT_DIR}/hud-3p-bank-${vp.name}.png`,
          });
        }
        await p1!.getByTestId("open-general-trade-btn").click();
        await expect(p1!.getByTestId("trade-panel")).toBeVisible();
        await assertHudLayoutAtViewport(p1!, vp, 3);
        if (captureScreenshots && vp.name === "1366x768") {
          await p1!.screenshot({
            path: `${SCREENSHOT_DIR}/hud-3p-offer-${vp.name}.png`,
          });
        }
        await p1!.getByTestId("open-general-trade-btn").click();
        await expect(p1!.getByTestId("trade-panel")).toBeHidden();
      }
    } finally {
      await Promise.all(ctx3.map((c) => c.close()));
    }

    // --- 2. Partida de 6 jugadores (barra superior de 6 jugadores + tablero ampliado) ---
    const ctx6 = await Promise.all(
      Array.from({ length: 6 }, () => browser.newContext()),
    );
    try {
      const pages = await Promise.all(ctx6.map((c) => c.newPage()));
      const host = pages[0]!;
      await host.goto("/");
      await host.getByLabel("Tu nombre en la partida").fill("Jug1");
      await host.getByLabel("Capacidad de la sala").selectOption("6");
      await host.getByRole("button", { name: "Crear nueva partida" }).click();
      await host.waitForURL(/\/room\/[A-Z0-9]{6}$/);
      const roomCode6 = (await host.getByTestId("room-code").innerText()).trim();

      for (let i = 1; i < 6; i += 1) {
        const guest = pages[i]!;
        await guest.goto(`/room/${roomCode6}`);
        await guest.getByLabel("Elige tu nombre para entrar").fill(`Jug${i + 1}`);
        await guest.getByRole("button", { name: "Unirse a la sala" }).click();
        await expect(guest.getByTestId("ws-status")).toHaveText("En vivo");
      }

      await host.getByTestId("start-game-btn").click();
      await expect(host.getByTestId("board-screen")).toBeVisible();

      for (const vp of VIEWPORTS) {
        await assertHudLayoutAtViewport(host, vp, 6);
        if (captureScreenshots && vp.name === "1366x768") {
          await host.screenshot({
            path: `${SCREENSHOT_DIR}/hud-6p-${vp.name}.png`,
          });
        }
      }
    } finally {
      await Promise.all(ctx6.map((c) => c.close()));
    }
  });
});
