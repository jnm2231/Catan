import type { ResourceType } from "../board/types.js";
import type { BuildingType, CanAffordSummary, ResourceHand } from "./types.js";

export const RESOURCE_TYPES: readonly ResourceType[] = [
  "lumber",
  "brick",
  "wool",
  "grain",
  "ore",
];

/**
 * Official base building resource costs.
 */
export const BUILDING_COSTS: Readonly<Record<BuildingType, ResourceHand>> = {
  road: { lumber: 1, brick: 1, wool: 0, grain: 0, ore: 0 },
  settlement: { lumber: 1, brick: 1, wool: 1, grain: 1, ore: 0 },
  city: { lumber: 0, brick: 0, wool: 0, grain: 2, ore: 3 },
};

/**
 * Official cost of purchasing 1 development card.
 */
export const DEV_CARD_COST: ResourceHand = {
  lumber: 0,
  brick: 0,
  wool: 1,
  grain: 1,
  ore: 1,
};

/** Returns true when `hand` contains at least every resource in `cost`. */
export function hasResources(hand: ResourceHand, cost: ResourceHand): boolean {
  return RESOURCE_TYPES.every((res) => hand[res] >= cost[res]);
}

/** Returns a new hand with `cost` deducted from `hand`. Assumes `hasResources`. */
export function subtractResources(
  hand: ResourceHand,
  cost: ResourceHand,
): ResourceHand {
  return {
    lumber: hand.lumber - cost.lumber,
    brick: hand.brick - cost.brick,
    wool: hand.wool - cost.wool,
    grain: hand.grain - cost.grain,
    ore: hand.ore - cost.ore,
  };
}

/** Returns a new hand adding `delta` to `hand`. */
export function addResources(
  hand: ResourceHand,
  delta: ResourceHand,
): ResourceHand {
  return {
    lumber: hand.lumber + delta.lumber,
    brick: hand.brick + delta.brick,
    wool: hand.wool + delta.wool,
    grain: hand.grain + delta.grain,
    ore: hand.ore + delta.ore,
  };
}

/** Checks whether `hand` can afford `building`. */
export function canAffordBuilding(
  hand: ResourceHand,
  building: BuildingType,
): boolean {
  return hasResources(hand, BUILDING_COSTS[building]);
}

/** Computes affordability flags for all base building types. */
export function computeCanAfford(hand: ResourceHand): CanAffordSummary {
  return {
    road: canAffordBuilding(hand, "road"),
    settlement: canAffordBuilding(hand, "settlement"),
    city: canAffordBuilding(hand, "city"),
  };
}
