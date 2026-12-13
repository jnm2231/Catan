import type { PlayerViewDto } from "@catan/protocol";
import { describe, expect, it } from "vitest";
import { getAnimationTimings } from "../lib/animation-prefs.js";
import { makePlayerView } from "../test/player-view.js";
import { diffGameSnapshots } from "./animation-utils.js";
import { currentFrame, planPresentation, type Anchors } from "./presentation.js";
import { awardMotion, cardMotion, resourceMotion } from "./travel.js";

const at: Anchors = {
  hex: () => ({ x: 255, y: 170 }),
  seat: () => ({ x: 60, y: 83 }),
  inventory: () => ({ x: 160, y: 530 }),
  control: () => ({ x: 550, y: 180 }),
  stage: () => ({ x: 280, y: 220 }),
};
const before = makePlayerView();
const event = (type: PlayerViewDto["events"][number]["type"]) => ({
  type, id: type, playerId: "p1", revision: 2, timestamp: "2026-12-13T00:00:00.000Z", message: "",
});
const view = makePlayerView({
  revision: 2, lastRoll: { die1: 2, die2: 3, total: 5, turnNumber: 4, rolledBy: "p1" },
  lastProduction: [
    { hexId: "H:0,1", resource: "wool", payouts: { p1: 2, p2: 1 } },
    { hexId: "H:1,1", resource: "wool", payouts: { p1: 1 } },
    { hexId: "H:1,-1", resource: "ore", payouts: { p1: 2, p2: 2 } },
  ],
  myResources: { ...before.myResources, wool: 3, ore: 2 },
  events: [event("DICE_ROLLED"), event("RESOURCES_PRODUCED")],
});
const diff = diffGameSnapshots(before, view)!;
const full = getAnimationTimings("full");
const tempoFloor = { fast: 435, normal: 820, calm: 1_230 };

describe("a single authoritative revision drives the complete presentation", () => {
  it.each([["fast", 1363], ["normal", 2350], ["calm", 3408]] as const)(
    "delivers every grouped amount before the next %s bot action", (pace, budget) => {
      const plan = planPresentation(view, diff, getAnimationTimings("full", pace), at)!;
      expect(plan.end).toBeLessThan(budget);
      const start = currentFrame(view, plan, 0);
      expect(start.diceAnim?.total).toBe(5);
      expect(start.highlightedNumber).toBeNull();
      expect(start.displayedResources).toEqual(before.myResources);
      expect(start.getDisplayedPlayerCardCount("p1", 5)).toBe(0);
      expect(start.getDisplayedPlayerCardCount("p2", 3)).toBe(0);
      const roll = currentFrame(view, plan, plan.reveal);
      expect(roll.diceAnim).toBeNull();
      expect(roll.highlightedNumber).toBe(5);
      expect(roll.flights).toHaveLength(5);
      for (const flight of roll.flights) {
        const { frames, duration, delay } = resourceMotion(flight);
        expect(delay).toBeGreaterThanOrEqual(plan.reveal);
        expect(flight.recipientColor).toBe(flight.isViewer ? "terracotta" : "navy");
        const visible = frames[1]!;
        const still = frames[2]!;
        expect(visible.opacity).toBe(1);
        expect(visible.transform).toBe(still.transform);
        expect((Number(still.offset) - Number(visible.offset)) * duration)
          .toBeGreaterThanOrEqual(tempoFloor[pace]);
        expect(delay + duration).toBeLessThanOrEqual(plan.delivered);
        expect(frames.at(-1)).toMatchObject({ opacity: 0, offset: 1 });
        expect(frames.map((f) => f.offset)).toEqual([...frames].map((f) => f.offset).sort((a, b) => Number(a) - Number(b)));
      }
      const arrival = currentFrame(view, plan, plan.delivered);
      expect(arrival.displayedResources).toEqual(view.myResources);
      expect(arrival.spendBadges.map((b) => b.delta).sort()).toEqual([2, 3]);
      expect(arrival.getDisplayedPlayerCardCount("p2", 3)).toBe(3);
      expect(arrival.flights).toEqual([]);
      expect(currentFrame(view, plan, plan.end).spendBadges).toEqual([]);
      expect(view.myResources.wool).toBe(3);
    },
  );

  it.each([[36, 55], [311, 54], [38, 245], [317, 244], [140, 123]])(
    "fans out shared rewards near (%i,%i) inside a small zoomed area", (x, y) => {
      const plan = planPresentation(view, diff, full, {
        ...at,
        hex: (id) => id === "H:1,-1" ? { x: 520, y: 170 } : { x, y },
        boardBounds: () => ({ top: 50, left: 30, right: 320, bottom: 250, spacing: 35 }),
      })!;
      const slots = plan.flights.map((f) => ({
        x: f.startPoint.x + f.hoverOffsetX, y: f.startPoint.y + f.hoverOffsetY,
      }));
      expect(slots).toHaveLength(3);
      for (const [i, point] of slots.entries()) {
        expect(point.x).toBeGreaterThanOrEqual(47);
        expect(point.y).toBeGreaterThanOrEqual(67);
        expect(point.x).toBeLessThanOrEqual(303);
        expect(point.y).toBeLessThanOrEqual(233);
        for (const other of slots.slice(i + 1)) {
          expect(Math.hypot(point.x - other.x, point.y - other.y)).toBeGreaterThanOrEqual(34);
        }
      }
      expect(currentFrame(view, plan, 0).displayedResources.ore).toBe(2);
    });

  it("never holds back counters when a token would not fit in the viewport", () => {
    const plan = planPresentation(view, diff, full, {
      ...at,
      boardBounds: () => ({ top: 160, left: 250, right: 270, bottom: 180, spacing: 35 }),
    })!;
    expect(plan.flights).toHaveLength(0);
    expect(currentFrame(view, plan, 0).displayedResources).toEqual(view.myResources);
  });

  it.each([["fast", 928, 725], ["normal", 1_600, 1_250], ["calm", 2_320, 1_813]] as const)(
    "finishes starting and stolen resources inside their own %s windows", (pace, setup, steal) => {
      const timing = getAnimationTimings("full", pace);
      const initial = planPresentation(view, { ...diff, roll: null, rolledNewDice: false }, timing, at)!;
      expect(initial.end).toBeLessThan(setup);
      const theft = planPresentation(view, {
        ...diff, roll: null, rolledNewDice: false, productionRecords: [],
        stolenRecord: { thiefPlayerId: "p2", victimPlayerId: "p1", resource: "grain", revision: 2 },
      }, timing, at)!;
      expect(theft.end).toBeLessThan(steal);
      expect(theft.flights[0]).toMatchObject({ recipientColor: "navy", resource: "grain", isViewer: false });
    },
  );

  it("uses the current hand immediately after a revision change, a missing anchor or a cancellation", () => {
    const plan = planPresentation(view, diff, full, at)!;
    const updated = { ...view, revision: 3, turnNumber: 5, myResources: { ...view.myResources, wool: 1 } };
    expect(currentFrame(updated, plan, 120)).toMatchObject({
      displayedResources: updated.myResources, flights: [], highlightedNumber: null,
    });
    const detached = planPresentation(view, diff, full, { ...at, hex: () => null });
    expect(currentFrame(view, detached, 0).displayedResources).toEqual(view.myResources);
    expect(currentFrame(view, null, 0).displayedResources).toEqual(view.myResources);
    expect(planPresentation({ ...view, phase: "FINISHED" }, diff, full, at)).toBeNull();
  });

  it("honours reduced motion and disabled effects while preserving the number and exact gain", () => {
    const plan = planPresentation(view, diff, getAnimationTimings("reduced"), at);
    expect(currentFrame(view, plan, 0)).toMatchObject({
      diceAnim: null, highlightedNumber: 5, flights: [], displayedResources: view.myResources,
      spendBadges: expect.arrayContaining([expect.objectContaining({ resource: "wool", delta: 3 })]),
    });
    expect(planPresentation(view, diff, getAnimationTimings("off"), at)).toBeNull();
  });

  it("never guesses the kind of a stolen card hidden from an observer", () => {
    const steal = makePlayerView({
      revision: 2, lastSteal: { victimPlayerId: "p2", thiefPlayerId: "p3", resource: null, revision: 2 },
      events: [event("RESOURCE_STOLEN")],
    });
    const plan = planPresentation(steal, diffGameSnapshots(before, steal)!, full, at)!;
    expect(plan.flights).toMatchObject([{ resource: null, isViewer: false, quantity: 1 }]);
    expect(plan.badges).toEqual([]);
    expect(plan.previous).toEqual(before.myResources);
  });

  it("uses the visible build and hand controls for a purchase and a stable target for transferred awards", () => {
    const result = makePlayerView({
      revision: 2, longestRoadHolderId: "p2", longestRoadLength: 7, events: [event("DEV_CARD_BOUGHT")],
      myDevCards: [{ id: "c", kind: "knight", boughtTurn: 4 }],
    });
    const change = diffGameSnapshots({ ...before, longestRoadHolderId: "p1" }, result)!;
    const plan = planPresentation(result, change, full, {
      ...at, control: (id) => ["open-build-btn", "dev-hand"].includes(id) ? at.control(id) : null,
    })!;
    expect(plan.cards).toHaveLength(1);
    expect(cardMotion(plan.cards[0]!).duration).toBe(full.cardDrawMs);
    expect(plan.awards[0]?.originPoint).toEqual(at.seat("p1"));
    expect(awardMotion(plan.awards[0]!).duration).toBe(plan.awarded);
    expect(currentFrame(result, plan, 0).pendingAwardsByPlayer.p2?.has("road")).toBe(true);
    expect(currentFrame(result, plan, plan.awarded).recentlyLandedAwardsByPlayer.p2?.has("road")).toBe(true);
  });
});
