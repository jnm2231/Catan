import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const PREVIEW = process.env.HEXIA_E2E_PREVIEW === "1";
const ALIAS = "TrazaLocalPrueba";

async function openPreviewTools(page: Page) {
  await page.goto("/");
  await page.getByLabel("Tu nombre en la partida").fill(ALIAS);
  await page.getByLabel("Capacidad de la sala").selectOption("4");
  await page.getByRole("button", { name: "Crear nueva partida" }).click();
  await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
  await page.getByLabel("Cantidad de bots").selectOption("3");
  await page.getByLabel("Orden inicial aleatorio").uncheck();
  await page.getByTestId("start-game-btn").click();
  await page.getByTestId("devtools-toggle-btn").click();
  return page.getByTestId("preview-tools");
}

async function download(page: Page) {
  const finished = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar JSON" }).click();
  const file = await finished;
  expect(file.suggestedFilename()).toMatch(/^hexia-trace-.*\.json$/);
  const path = await file.path();
  const raw = await readFile(path, "utf8");
  expect(raw).not.toContain(ALIAS);
  expect(raw).not.toMatch(/"(?:roomCode|token|playerId|viewerPlayerId|myResources|myDevCards|message|url|seed)":/);
  const trace = JSON.parse(raw);
  expect(trace.schemaVersion).toBe(1);
  expect(trace.hexia.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(trace.hexia.commit).toMatch(/^[a-f0-9]{40}$/);
  expect(trace.capture.droppedEvents).toBe(0);
  expect(Date.parse(trace.capture.endedAt) - Date.parse(trace.capture.startedAt))
    .toBeCloseTo(trace.capture.durationMs, -1);
  expect(trace.environment.viewport).toMatchObject({ status: "measured", devicePixelRatio: expect.any(Number) });
  expect(trace.raf.frames.length).toBeGreaterThan(10);
  let previousTime = trace.raf.firstTimestampMs as number;
  for (const frame of trace.raf.frames as { timeMs: number; intervalMs: number }[]) {
    expect(frame.timeMs - previousTime).toBeCloseTo(frame.intervalMs, 8);
    previousTime = frame.timeMs;
  }
  const timeline = (trace.timeline as { timeMs: number }[]).map((event) => event.timeMs);
  expect(timeline).toEqual([...timeline].sort((a, b) => a - b));
  return trace;
}

test.describe("performance trace in preview", () => {
  test.skip(!PREVIEW, "Run with the preview Worker");

  test("downloads a manual capture with camera, gameplay and jank after hiding the panel", async ({ page }) => {
    const panel = await openPreviewTools(page);
    await expect(panel.getByLabel("Duración").locator("option")).toHaveText([
      "30 segundos", "60 segundos", "120 segundos", "Manual",
    ]);
    await panel.getByLabel("Duración").selectOption("manual");
    await panel.getByLabel("Instrumentación avanzada").check();
    await panel.getByRole("button", { name: "Iniciar grabación" }).click();
    await panel.getByRole("button", { name: "Cerrar", exact: true }).click();
    await expect(panel).toBeHidden();

    await page.locator('[data-legal-vertex="true"]').first().click();
    await expect(page.locator('[data-legal-edge="true"]').first()).toBeAttached();
    const svg = page.getByTestId("hex-board-stage").locator("svg").first();
    const box = (await svg.boundingBox())!;
    const x = box.x + box.width * .55;
    const y = box.y + box.height * .45;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y + 30, { steps: 5 });
    await page.mouse.up();
    await page.mouse.wheel(0, -120);
    await expect(page.getByTestId("hex-board-stage")).not.toHaveAttribute("data-zoom-percent", "100");

    await page.evaluate(async () => {
      for (let frame = 0; frame < 15; frame++) {
        await new Promise<number>((resolve) => requestAnimationFrame(resolve));
      }
      const start = performance.now();
      while (performance.now() - start < 110) {
        // One deliberately long main-thread task in this local test.
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 200));
    });
    await page.getByTestId("devtools-toggle-btn").click();
    await expect(panel.getByText("Grabando. Puedes cerrar este panel.")).toBeVisible();
    await panel.getByRole("button", { name: "Detener grabación" }).click();
    const trace = await download(page);

    expect(trace.capture).toMatchObject({ endReason: "manual", requestedDurationMs: null });
    expect(trace.raf.statistics).toMatchObject({ status: "measured", p95Ms: expect.any(Number) });
    expect(trace.effectiveRefresh).toMatchObject({ status: "estimated", hz: expect.any(Number) });
    expect(trace.jank.status).toBe("estimated");
    expect(trace.jank.missedFrames).toBeGreaterThan(0);
    expect(trace.longTasks.status).toBe("measured");
    expect(trace.advanced).toMatchObject({ status: "measured", componentCommits: { HexBoard: expect.any(Number) } });
    expect(trace.advanced.componentCommits.HexBoard).toBeGreaterThan(0);

    expect(trace.timeline).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "visibility", state: "visible" }),
      expect.objectContaining({ type: "panel", visible: false }),
      expect.objectContaining({ type: "game-action", actionType: "PLACE_INITIAL_SETTLEMENT" }),
      expect.objectContaining({ type: "game", eventTypes: expect.arrayContaining([expect.any(String)]) }),
      expect.objectContaining({ type: "motion", motion: "pan", source: "drag", phase: "start" }),
      expect.objectContaining({ type: "motion", motion: "pan", source: "drag", phase: "end" }),
      expect.objectContaining({ type: "motion", motion: "zoom", source: "wheel", phase: "start" }),
      expect.objectContaining({ type: "motion", motion: "zoom", source: "wheel", phase: "end" }),
      expect.objectContaining({ type: "camera", position: { x: expect.any(Number), y: expect.any(Number), scale: expect.any(Number) } }),
      expect.objectContaining({ type: "long-task", durationMs: expect.any(Number) }),
      expect.objectContaining({ type: "jank", missedFrames: expect.any(Number) }),
      expect.objectContaining({ type: "operation", operation: "camera-transform" }),
    ]));
  });

  test("finishes a 30-second capture when Long Tasks is unavailable", async ({ page }) => {
    test.setTimeout(50_000);
    await page.addInitScript(() => {
      Object.defineProperty(PerformanceObserver, "supportedEntryTypes", {
        value: PerformanceObserver.supportedEntryTypes.filter((type) => type !== "longtask"),
      });
    });
    const panel = await openPreviewTools(page);
    await panel.getByRole("button", { name: "Iniciar grabación" }).click();
    await expect(panel.getByRole("button", { name: "Descargar JSON" })).toBeVisible({ timeout: 36_000 });
    const trace = await download(page);

    expect(trace.capture).toMatchObject({ endReason: "duration", requestedDurationMs: 30_000 });
    expect(trace.capture.durationMs).toBeGreaterThanOrEqual(29_999);
    expect(trace.longTasks.status).toBe("unavailable");
    expect(trace.advanced).toEqual({ status: "unavailable", reason: "disabled", componentCommits: null });
    expect(trace.timeline).not.toContainEqual(expect.objectContaining({ type: "long-task" }));
  });
});
