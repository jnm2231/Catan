import { expect, it } from "vitest";
import { repeatsRoll, ROLL_GUARD_MS } from "./roll-guard.js";

it("catches a second roll tap on a new control but allows keyboard and deliberate choices", () => {
  const tap = { clientX: 518, clientY: 176, timeStamp: 200, detail: 1 };
  expect(repeatsRoll(tap, { ...tap, clientX: 513, timeStamp: 353 })).toBe(true);
  expect(repeatsRoll(tap, { ...tap, timeStamp: tap.timeStamp + ROLL_GUARD_MS })).toBe(false);
  expect(repeatsRoll(tap, { ...tap, clientY: 145 })).toBe(false);
  expect(repeatsRoll(tap, { ...tap, detail: 0 })).toBe(false);
  expect(repeatsRoll(null, tap)).toBe(false);
});
