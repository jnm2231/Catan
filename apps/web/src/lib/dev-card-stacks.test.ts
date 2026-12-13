import { describe, expect, it } from "vitest";
import type { PlayerViewDto } from "@catan/protocol";
import { buildDevCardStacks, DEV_CARD_KIND_ORDER } from "./dev-card-stacks.js";

function makePlayerView(overrides: Partial<PlayerViewDto> = {}): PlayerViewDto {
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
    turnNumber: 4,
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

describe("buildDevCardStacks", () => {
  it("returns an empty list when hand is empty and no knights have been played", () => {
    const view = makePlayerView();
    expect(buildDevCardStacks(view, true)).toEqual([]);
  });

  it("collapses multiple playable cards of the same kind into one stack with count", () => {
    const view = makePlayerView({
      turnNumber: 5,
      myDevCards: [
        { id: "c1", kind: "knight", boughtTurn: 1 },
        { id: "c2", kind: "knight", boughtTurn: 2 },
        { id: "c3", kind: "knight", boughtTurn: 3 },
      ],
    });

    const stacks = buildDevCardStacks(view, true);
    expect(stacks).toHaveLength(1);
    expect(stacks[0]).toMatchObject({
      key: "knight:playable",
      kind: "knight",
      bucket: "playable",
      count: 3,
      status: { playable: true, pillLabel: "Disponible" },
    });
    expect(stacks[0]?.cards.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
  });

  it("separates playable, bought-this-turn locked, and played knights into distinct stacks in order", () => {
    const baseView = makePlayerView();
    const p1 = baseView.players[0]!;
    const p2 = baseView.players[1]!;
    const view = makePlayerView({
      turnNumber: 4,
      players: [{ ...p1, knightsPlayed: 2 }, p2],
      myDevCards: [
        { id: "k-new", kind: "knight", boughtTurn: 4 },
        { id: "k-old-1", kind: "knight", boughtTurn: 1 },
        { id: "k-old-2", kind: "knight", boughtTurn: 2 },
      ],
    });

    const stacks = buildDevCardStacks(view, true);
    expect(stacks.map((s) => s.key)).toEqual([
      "knight:playable",
      "knight:locked",
      "knight:played",
    ]);
    expect(stacks.map((s) => s.count)).toEqual([2, 1, 2]);
    expect(stacks[0]?.status.playable).toBe(true);
    expect(stacks[1]?.status.pillLabel).toBe("Comprada este turno");
    expect(stacks[2]?.status.pillLabel).toBe("Jugada · Ejército");
    expect(stacks[2]?.cards).toEqual([]);
  });

  it("collapses multiple victory_point cards into one passive locked stack", () => {
    const view = makePlayerView({
      turnNumber: 4,
      myDevCards: [
        { id: "vp1", kind: "victory_point", boughtTurn: 1 },
        { id: "vp2", kind: "victory_point", boughtTurn: 4 },
      ],
    });

    const stacks = buildDevCardStacks(view, true);
    expect(stacks).toHaveLength(1);
    expect(stacks[0]).toMatchObject({
      key: "victory_point:locked",
      kind: "victory_point",
      bucket: "locked",
      count: 2,
      status: { playable: false, pillLabel: "+1 PV · Pasiva" },
    });
  });

  it("orders stacks across all 5 card types according to DEV_CARD_KIND_ORDER", () => {
    const view = makePlayerView({
      turnNumber: 6,
      myDevCards: [
        { id: "vp1", kind: "victory_point", boughtTurn: 2 },
        { id: "m1", kind: "monopoly", boughtTurn: 2 },
        { id: "rb1", kind: "road_building", boughtTurn: 2 },
        { id: "yop1", kind: "year_of_plenty", boughtTurn: 2 },
        { id: "k1", kind: "knight", boughtTurn: 2 },
      ],
    });

    const stacks = buildDevCardStacks(view, true);
    expect(stacks.map((s) => s.kind)).toEqual([...DEV_CARD_KIND_ORDER]);
  });
});

it("does not describe someone else's played card as mine and checks remaining supply", () => {
  const view = makePlayerView({
    myDevCards: [
      { id: "c1", kind: "road_building", boughtTurn: 2 },
      { id: "c2", kind: "year_of_plenty", boughtTurn: 1 },
    ],
    bank: { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 1 },
  });
  const own = view.players[0]!;
  own.pieceSupply.roads = 0;
  expect(buildDevCardStacks(view, true).map((stack) => stack.status.pillLabel))
    .toEqual(["Sin caminos", "Banco sin existencias"]);
  expect(buildDevCardStacks({ ...view, playedDevCardThisTurn: true }, false)[0]?.status.pillLabel)
    .toBe("En tu turno");
});
