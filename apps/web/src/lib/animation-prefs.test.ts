import { afterEach, expect, it, vi } from "vitest";
import { getAnimationMode } from "./animation-prefs.js";

afterEach(() => vi.unstubAllGlobals());

it("respects the OS even when full effects were stored or storage is inaccessible", () => {
  const matchMedia = () => ({ matches: true });
  vi.stubGlobal("window", { matchMedia, localStorage: { getItem: () => "full" } });
  expect(getAnimationMode()).toBe("reduced");
  vi.stubGlobal("window", { matchMedia, get localStorage() { throw new Error("blocked"); } });
  expect(getAnimationMode()).toBe("reduced");
  vi.stubGlobal("window", { matchMedia, localStorage: { getItem: () => "off" } });
  expect(getAnimationMode()).toBe("off");
});

it("keeps a personal reduced setting even without a system preference", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }), localStorage: { getItem: () => "reduced" } });
  expect(getAnimationMode()).toBe("reduced");
});
