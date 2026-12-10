import { describe, expect, it } from "vitest";
import type { PlayerViewDto } from "@catan/protocol";
import { getAnimationTimings } from "../lib/animation-prefs.js";
import {
  buildResourceFlightPlans,
  diffGameSnapshots,
  easeInOutCubic,
  evalQuadraticBezier,
} from "./animation-utils.js";

function makeMinimalPlayerView(
  overrides: Partial<PlayerViewDto> = {},
): PlayerViewDto {
  return {
    revision: 1,
    viewerPlayerId: "p1",
    board: {
      layoutId: "standard_3_4",
      generationMode: "fixed",
      seed: "TEST",
      hexes: [],
      ports: [],
      robberHexId: "H:0,0",
    },
    turnOrder: ["p1", "p2"],
    players: [
      {
        playerId: "p1",
        name: "Alicia",
        color: "terracotta",
        seatIndex: 0,
        resourceCount: 0,
        pieceSupply: { roads: 15, settlements: 5, cities: 4 },
        devCardCount: 0,
        knightsPlayed: 0,
        roadLength: 0,
        settlementCount: 0,
        cityCount: 0,
        hasLongestRoad: false,
        hasLargestArmy: false,
        revealedVpCards: 0,
        victoryPoints: 2,
      },
      {
        playerId: "p2",
        name: "Bruno",
        color: "navy",
        seatIndex: 1,
        resourceCount: 0,
        pieceSupply: { roads: 15, settlements: 5, cities: 4 },
        devCardCount: 0,
        knightsPlayed: 0,
        roadLength: 0,
        settlementCount: 0,
        cityCount: 0,
        hasLongestRoad: false,
        hasLargestArmy: false,
        revealedVpCards: 0,
        victoryPoints: 2,
      },
    ],
    myResources: { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 },
    bank: { lumber: 19, brick: 19, wool: 19, grain: 19, ore: 19 },
    vertexPieces: {},
    edgePieces: {},
    phase: "MAIN",
    setupSubStep: null,
    activePlayerId: "p1",
    turnNumber: 1,
    victoryPointsToWin: 10,
    friendlyRobber: true,
    lastRoll: null,
    rollHistory: [],
    lastProduction: [],
    lastSteal: null,
    pendingDiscards: {},
    robberVictimIds: [],
    legalRobberHexes: [],
    myDevCards: [],
    devCardDeckCount: 25,
    playedDevCardThisTurn: false,
    freeRoadsRemaining: 0,
    longestRoadHolderId: null,
    longestRoadLength: 0,
    largestArmyHolderId: null,
    largestArmySize: 0,
    myTotalVictoryPoints: 2,
    canBuyDevCard: false,
    activeTradeOffer: null,
    tradeRates: { lumber: 4, brick: 4, wool: 4, grain: 4, ore: 4 },
    winnerPlayerId: null,
    legalVertices: [],
    legalEdges: [],
    legalRoadEdges: [],
    legalSettlementVertices: [],
    legalCityVertices: [],
    canAfford: { road: false, settlement: false, city: false },
    events: [],
    ...overrides,
  };
}

describe("animation-prefs timings", () => {
  it("returns zero durations when animations are off and shorter durations when reduced", () => {
    const off = getAnimationTimings("off");
    const reduced = getAnimationTimings("reduced");
    const full = getAnimationTimings("full");

    expect(off.diceMs).toBe(0);
    expect(off.flightMs).toBe(0);
    expect(off.awardFlightMs).toBe(0);
    expect(reduced.diceMs).toBeGreaterThan(0);
    expect(reduced.diceMs).toBeLessThan(full.diceMs);
    expect(reduced.flightMs).toBeLessThan(full.flightMs);
    expect(reduced.awardFlightMs).toBeGreaterThan(0);
    expect(reduced.awardFlightMs).toBeLessThan(full.awardFlightMs);
  });
});

describe("evalQuadraticBezier & easeInOutCubic", () => {
  it("evaluates Bezier endpoints and lifted midpoint accurately", () => {
    const p0 = { x: 100, y: 200 };
    const p1 = { x: 200, y: 50 };
    const p2 = { x: 300, y: 400 };

    expect(evalQuadraticBezier(p0, p1, p2, 0)).toEqual(p0);
    expect(evalQuadraticBezier(p0, p1, p2, 1)).toEqual(p2);
    expect(evalQuadraticBezier(p0, p1, p2, 0.5)).toEqual({ x: 200, y: 175 });
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
  });
});

describe("buildResourceFlightPlans", () => {
  it("creates 1 flight for settlement payout, 2 staggered flights for city payout, and ignores empty hexes", () => {
    const timings = getAnimationTimings("full");
    const plans = buildResourceFlightPlans(
      5,
      [
        { hexId: "H:0,0", resource: "lumber", payouts: {} },
        { hexId: "H:1,0", resource: "brick", payouts: { p2: 1, p1: 2 } },
      ],
      "p1",
      timings,
      100,
    );

    expect(plans).toHaveLength(3);
    // p1 sorted first (city -> 2 units staggered) with hold duration and horizontal fan offsets
    expect(plans[0]?.playerId).toBe("p1");
    expect(plans[0]?.delayMs).toBe(100);
    expect(plans[0]?.holdMs).toBe(timings.resourceHoldMs);
    expect(plans[1]?.playerId).toBe("p1");
    expect(plans[1]?.delayMs).toBe(100 + timings.staggerUnitMs);
    expect(plans[0]?.hoverOffsetX).not.toBe(plans[1]?.hoverOffsetX);
    expect(plans[2]?.playerId).toBe("p2");
    expect(plans[2]?.isViewer).toBe(false);
  });
});

describe("diffGameSnapshots", () => {
  it("suppresses animations on reconnect/initial load and duplicate revisions", () => {
    const view = makeMinimalPlayerView({ revision: 4 });
    expect(diffGameSnapshots(null, view)).toBeNull();
    expect(diffGameSnapshots(view, view)).toBeNull();
    expect(
      diffGameSnapshots(view, makeMinimalPlayerView({ revision: 3 })),
    ).toBeNull();
  });

  it("detects dice rolls, production, spent resources, placed pieces, robber glide, dev cards, and VP", () => {
    const prev = makeMinimalPlayerView({
      revision: 10,
      myResources: { lumber: 2, brick: 2, wool: 0, grain: 1, ore: 0 },
      vertexPieces: { "V:0,0:0": { kind: "settlement", playerId: "p1" } },
      events: [],
    });

    const next = makeMinimalPlayerView({
      revision: 11,
      board: {
        ...prev.board,
        robberHexId: "H:1,-1",
      },
      myResources: { lumber: 1, brick: 1, wool: 1, grain: 1, ore: 0 },
      vertexPieces: { "V:0,0:0": { kind: "city", playerId: "p1" } },
      edgePieces: { "E:0,0:0": { kind: "road", playerId: "p1" } },
      lastRoll: { die1: 3, die2: 5, total: 8, rolledBy: "p1", turnNumber: 2 },
      lastProduction: [
        { hexId: "H:0,1", resource: "wool", payouts: { p1: 1 } },
      ],
      myDevCards: [{ id: "dc1", kind: "victory_point", boughtTurn: 2 }],
      myTotalVictoryPoints: 4,
      players: [
        { ...prev.players[0]!, victoryPoints: 3 },
        prev.players[1]!,
      ],
      events: [
        {
          id: "ev-1",
          revision: 11,
          type: "DICE_ROLLED",
          playerId: "p1",
          message: "Roll 8",
          timestamp: new Date().toISOString(),
        },
        {
          id: "ev-2",
          revision: 11,
          type: "RESOURCES_PRODUCED",
          playerId: "p1",
          message: "Produced",
          timestamp: new Date().toISOString(),
        },
        {
          id: "ev-3",
          revision: 11,
          type: "DEV_CARD_BOUGHT",
          playerId: "p1",
          message: "Bought",
          timestamp: new Date().toISOString(),
        },
      ],
    });

    const diff = diffGameSnapshots(prev, next);
    expect(diff).not.toBeNull();
    expect(diff?.rolledNewDice).toBe(true);
    expect(diff?.roll?.total).toBe(8);
    expect(diff?.productionRecords).toHaveLength(1);
    expect(diff?.spentResources).toEqual({ lumber: 1, brick: 1 });
    expect(diff?.addedRoadEdgeIds).toEqual(["E:0,0:0"]);
    expect(diff?.upgradedCityVertexIds).toEqual(["V:0,0:0"]);
    expect(diff?.robberMoved).toEqual({
      fromHexId: "H:0,0",
      toHexId: "H:1,-1",
    });
    expect(diff?.viewerBoughtDevCard).toBe(true);
    expect(diff?.publicVpGains).toEqual({ p1: 1 });
    expect(diff?.localHiddenVpGain).toBe(1);
  });

  it("extracts lastProduction on INITIAL_RESOURCES_GRANTED during 2nd setup settlement", () => {
    const prev = makeMinimalPlayerView({
      revision: 12,
      phase: "SETUP_REVERSE",
      setupSubStep: "PLACE_SETTLEMENT",
    });
    const next = makeMinimalPlayerView({
      revision: 13,
      phase: "SETUP_REVERSE",
      setupSubStep: "PLACE_ROAD",
      myResources: { lumber: 1, brick: 0, wool: 1, grain: 0, ore: 0 },
      lastProduction: [
        { hexId: "H:0,0", resource: "lumber", payouts: { p1: 1 } },
        { hexId: "H:1,0", resource: "wool", payouts: { p1: 1 } },
      ],
      events: [
        {
          id: "evt-13-resources",
          revision: 13,
          type: "INITIAL_RESOURCES_GRANTED",
          playerId: "p1",
          message: "Alicia recibió recursos iniciales.",
          timestamp: new Date().toISOString(),
        },
      ],
    });

    const diff = diffGameSnapshots(prev, next);
    expect(diff).not.toBeNull();
    expect(diff?.rolledNewDice).toBe(false);
    expect(diff?.productionRecords).toHaveLength(2);
    expect(diff?.gainedResourcesWithoutProduction).toEqual({});
  });

  it("detects robber steal record and isolates thief arrival from direct gain badge", () => {
    const prev = makeMinimalPlayerView({
      revision: 20,
      phase: "STEAL_ROBBER",
      myResources: { lumber: 1, brick: 0, wool: 0, grain: 0, ore: 0 },
    });
    const next = makeMinimalPlayerView({
      revision: 21,
      phase: "MAIN",
      myResources: { lumber: 1, brick: 0, wool: 1, grain: 0, ore: 0 },
      lastSteal: {
        revision: 21,
        thiefPlayerId: "p1",
        victimPlayerId: "p2",
        resource: "wool",
      },
      events: [
        {
          id: "evt-21-steal",
          revision: 21,
          type: "RESOURCE_STOLEN",
          playerId: "p1",
          message: "Alicia robó 1 carta al azar a Bruno.",
          timestamp: new Date().toISOString(),
        },
      ],
    });

    const diff = diffGameSnapshots(prev, next);
    expect(diff?.stolenRecord).toEqual({
      revision: 21,
      thiefPlayerId: "p1",
      victimPlayerId: "p2",
      resource: "wool",
    });
    expect(diff?.gainedResourcesWithoutProduction).toEqual({});
  });

  it("detects new and stolen Longest Road / Largest Army award grants, while ignoring unchanged or vacated awards", () => {
    const prev = makeMinimalPlayerView({
      revision: 30,
      longestRoadHolderId: null,
      longestRoadLength: 0,
      largestArmyHolderId: "p1",
      largestArmySize: 3,
    });
    const nextClaim = makeMinimalPlayerView({
      revision: 31,
      longestRoadHolderId: "p1",
      longestRoadLength: 5,
      largestArmyHolderId: "p2",
      largestArmySize: 4,
    });

    const diffClaim = diffGameSnapshots(prev, nextClaim);
    expect(diffClaim?.awardGrants).toEqual([
      {
        kind: "road",
        recipientPlayerId: "p1",
        previousHolderId: null,
        recipientName: "Alicia",
        recipientColor: "terracotta",
        count: 5,
        isViewer: true,
      },
      {
        kind: "army",
        recipientPlayerId: "p2",
        previousHolderId: "p1",
        recipientName: "Bruno",
        recipientColor: "navy",
        count: 4,
        isViewer: false,
      },
    ]);

    // Extending same holder or losing Longest Road without a new holder does not trigger a grant animation
    const nextSameAndVacated = makeMinimalPlayerView({
      revision: 32,
      longestRoadHolderId: null,
      longestRoadLength: 0,
      largestArmyHolderId: "p2",
      largestArmySize: 5,
    });
    const diffNone = diffGameSnapshots(nextClaim, nextSameAndVacated);
    expect(diffNone?.awardGrants).toEqual([]);
  });
});
