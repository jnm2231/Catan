import type { PlayerViewDto } from "@catan/protocol";
import { expect, it } from "vitest";
import { historyByTurn, productionByPlayer, recentEvent, turnInstruction } from "./turn-presentation.js";

it("keeps every public payout and every recipient separate from a hand", () => {
  const sums = productionByPlayer([
    { hexId: "H:0,0", resource: "grain", payouts: { a: 1, b: 2 } },
    { hexId: "H:0,1", resource: "grain", payouts: { a: 2, c: 0 } },
    { hexId: "H:0,2", resource: "ore", payouts: { b: 1 } },
  ]);
  expect(sums.get("a")).toMatchObject({ grain: 3, ore: 0 });
  expect(sums.get("b")).toMatchObject({ grain: 2, ore: 1 });
  expect(sums.has("c")).toBe(false);
});

it("prioritizes an award only in its own revision", () => {
  const first: PlayerViewDto["events"][number] = {
    type: "LONGEST_ROAD_CHANGED", revision: 3, id: "1", playerId: "p", message: "Ruta",
    timestamp: "2026-12-12T00:00:00.000Z",
  };
  const last = { ...first, type: "ROAD_PLACED" as const, id: "2" };
  const turns = historyByTurn([first, { ...last, type: "TURN_ENDED" }, { ...last, revision: 4 }], 72);
  expect([...turns.keys()]).toEqual([72, 71]);
  expect(turns.get(71)).toEqual([first]);
  expect(recentEvent([])).toBeUndefined();
  expect(recentEvent([first, last])).toBe(first);
  expect(recentEvent([first, { ...last, revision: 4 }])?.id).toBe("2");
});

it("prompts the player through snake setup, free roads and paid upgrades", () => {
  const base = { viewerPlayerId: "p", activePlayerId: "p", pendingDiscards: {}, freeRoadsRemaining: 1, setupSubStep: null };
  expect(turnInstruction({ ...base, phase: "SETUP_REVERSE" }, "none")).toContain("2.º poblado");
  expect(turnInstruction({ ...base, phase: "ROAD_BUILDING" }, "none")).toBe("Un camino gratis");
  expect(turnInstruction({ ...base, phase: "MAIN" }, "city")).toBe("Mejora un poblado");
  expect(turnInstruction({ ...base, phase: "MOVE_ROBBER" }, "none")).toBe("Mueve el ladrón");
  expect(turnInstruction({ ...base, phase: "MOVE_ROBBER", activePlayerId: "q" }, "none")).toBe("Moviendo el ladrón");
});
