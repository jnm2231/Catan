import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { analyzeFrames } from "../../apps/web/src/diagnostics/trace-statistics.js";
import { watchRoom } from "./watch-room.js";

const enabled = process.env.HEXIA_E2E_PREVIEW === "1" && process.env.HEXIA_MOTION_BENCHMARK === "1";
const rate = Number(process.env.HEXIA_MOTION_CPU ?? 1);
const cycles = Number(process.env.HEXIA_MOTION_CYCLES ?? 4);
const seed = "hexia-motion-01";

async function prepare(page: Page, seats: number) {
  page.setDefaultTimeout(12_000);
  const seen = await watchRoom(page);
  await page.goto("/");
  await page.getByLabel("Tu nombre en la partida").fill("Movimiento");
  await page.getByLabel("Capacidad de la sala").selectOption(String(seats));
  await page.getByRole("button", { name: "Crear nueva partida" }).click();
  await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
  await page.getByLabel("Cantidad de bots").selectOption(String(seats - 1));
  await expect.poll(() => seen.room.players.length).toBe(seats);
  await page.getByLabel("Orden inicial aleatorio").uncheck();
  await expect.poll(() => seen.room.config.randomTurnOrder).toBe(false);
  const field = page.getByLabel("Semilla opcional");
  await field.fill(seed);
  await field.press("Enter");
  await expect.poll(() => seen.room.config.seed).toBe(seed);
  await page.getByTestId("start-game-btn").click();
  await expect(page.locator("[data-legal-vertex]").first()).toBeVisible();
  expect(seen.view.board.seed).toBe(seed);
  expect(seen.view.players).toHaveLength(seats);
  return seen;
}

function touch(session: CDPSession, type: "touchStart" | "touchMove" | "touchEnd", ...xs: number[]) {
  return session.send("Input.dispatchTouchEvent", {
    type, touchPoints: xs.map((x, id) => ({ id, x, y: 370 })),
  });
}

async function zoomTo(page: Page, session: CDPSession, scale: number) {
  const stage = page.getByTestId("hex-board-stage");
  await page.getByTestId("recenter-board-btn").tap();
  await expect(stage).toHaveAttribute("data-zoom-percent", "100");
  if (scale === 1) return;
  await touch(session, "touchStart", 177, 237);
  await touch(session, "touchMove", 207 - 30 * scale, 207 + 30 * scale);
  await touch(session, "touchEnd");
  await expect(stage).toHaveAttribute("data-zoom-percent", String(100 * scale));
}

type Motion = "drag1" | "drag3" | "pinch";
async function gesture(session: CDPSession, motion: Motion, count: number) {
  if (motion === "pinch") await touch(session, "touchStart", 157, 257);
  else await touch(session, "touchStart", 207);
  for (let i = 1; i <= 60 * count; i++) {
    const angle = i * Math.PI / 30;
    if (motion === "pinch") {
      const radius = 50 + 20 * (1 - Math.cos(angle));
      await touch(session, "touchMove", 207 - radius, 207 + radius);
    } else {
      await touch(session, "touchMove", 207 + 76 * Math.sin(angle));
    }
  }
  await touch(session, "touchEnd");
}

async function sample(page: Page, session: CDPSession, motion: Motion) {
  const scale = motion === "pinch" ? 2 : motion === "drag3" ? 3 : 1;
  await zoomTo(page, session, scale);
  const world = page.locator("[data-island]");
  const projection = () => world.evaluate((node) => {
    const m = (node as SVGGraphicsElement).getScreenCTM()!;
    return { zoom: m.a, x: m.e, y: m.f };
  });
  const before = await projection();
  if (motion === "pinch") {
    await touch(session, "touchStart", 157, 257);
    await touch(session, "touchMove", 117, 297);
    await expect.poll(async () => (await projection()).zoom / before.zoom).toBeCloseTo(1.8, 2);
    const after = await projection();
    // The same world point should remain under the midpoint of both fingers.
    expect(Math.abs(after.x - (207 + 1.8 * (before.x - 207)))).toBeLessThan(1);
    expect(Math.abs(after.y - (370 + 1.8 * (before.y - 370)))).toBeLessThan(1);
    await touch(session, "touchMove", 157, 257);
  } else {
    await touch(session, "touchStart", 207);
    await touch(session, "touchMove", 283);
    await expect.poll(async () => (await projection()).x - before.x).toBeCloseTo(76, 0);
    await touch(session, "touchMove", 207);
  }
  await touch(session, "touchEnd");
  await expect.poll(async () => (await projection()).x - before.x).toBeCloseTo(0, 0);
  await gesture(session, motion, 1);
  await page.waitForTimeout(350);
  const stop = await page.evaluateHandle(async () => {
    const times: number[] = [];
    let hidden = document.hidden;
    let raf = 0;
    let release = 0;
    window.addEventListener("touchend", () => { release = performance.now(); }, {
      once: true, capture: true, passive: true,
    });
    function frame(time: number) {
      hidden ||= document.hidden;
      times.push(time);
      raf = requestAnimationFrame(frame);
    }
    await new Promise<void>((resolve) => {
      raf = requestAnimationFrame((time) => { frame(time); resolve(); });
    });
    return async () => {
      if (release) {
        while (!hidden && times.at(-1)! < release + 1_000) {
          await new Promise(requestAnimationFrame);
        }
      }
      cancelAnimationFrame(raf);
      return { times, hidden, release };
    };
  });
  await gesture(session, motion, cycles);
  // Keep a separate one-second check so a deferred redraw cannot hide a pause.
  const { times, hidden, release } = await stop.evaluate((finish) => finish());
  await stop.dispose();
  expect(hidden).toBe(false);
  await expect(page.getByTestId("hex-board-stage")).toHaveAttribute("data-zoom-percent", String(scale * 100));
  await expect(page.getByTestId("confirm-placement")).toHaveCount(0);
  expect(release).toBeGreaterThan(times[0]!);
  expect(times.at(-1)!).toBeGreaterThanOrEqual(release + 1_000);
  const all = times.slice(1).map((timeMs, i) => ({ timeMs, intervalMs: timeMs - times[i]!, foreground: true }));
  // Include an interval that straddles the end of the window, even if it is very long.
  const frames = all.filter((_, i) => times[i]! < release + 250);
  const tail = all.filter(({ timeMs }, i) => timeMs >= release && times[i]! < release + 1_000);
  const { statistics, jank } = analyzeFrames(frames);
  expect(statistics.count).toBeGreaterThan(30);
  const long = frames.filter((f) => f.intervalMs >= 25);
  let run = 0;
  let longestMs = 0;
  for (const { intervalMs } of frames) {
    run = intervalMs >= 25 ? run + intervalMs : 0;
    longestMs = Math.max(run, longestMs);
  }
  return {
    motion, ...statistics, relativeJank: jank.count, baselineMs: jank.baselineMs,
    over25: long.length, percent25: 100 * long.length / statistics.count,
    over50: long.filter((f) => f.intervalMs >= 50).length, longestMs,
    durationMs: frames.at(-1)!.timeMs - times[0]!,
    releaseMaxMs: Math.max(...tail.map((f) => f.intervalMs)),
    releaseOver50: tail.filter((f) => f.intervalMs >= 50).length,
  };
}

test.describe("Board motion benchmark", () => {
  test.skip(!enabled, "Opt-in, local preview only");
  test.use({ viewport: { width: 414, height: 780 }, deviceScaleFactor: 60 / 23, hasTouch: true, isMobile: true });
  for (const seats of [4, 6]) {
    test(`touch at 1×, 3× and continuous pinch with ${seats} seats`, async ({ page, browserName, browser }, info) => {
      test.skip(browserName !== "chromium", "Uses Chromium touch input via CDP");
      test.setTimeout(900_000);
      expect(Number.isInteger(cycles) && cycles > 0 && cycles <= 100).toBe(true);
      expect(rate >= 1 && rate <= 20).toBe(true);
      const seen = await prepare(page, seats);
      const revision = seen.view.revision;
      const session = await page.context().newCDPSession(page);
      await session.send("Emulation.setCPUThrottlingRate", { rate });
      const results: Awaited<ReturnType<typeof sample>>[] = [];
      for (const motion of ["drag1", "drag3", "pinch"] as const) {
        await test.step(motion, async () => {
          results.push(await sample(page, session, motion));
        });
        expect(seen.view.revision).toBe(revision);
      }
      await session.detach();
      const body = JSON.stringify({ seats, rate, cycles, browser: browser.version(), results });
      console.log("HEXIA_MOTION", body);
      await info.attach("board-motion", { body, contentType: "application/json" });
    });
  }
});
