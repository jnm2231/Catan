import { describe, expect, it } from "vitest";
import {
  DiceRollRecordSchema,
  GameActionSchema,
  PlayerViewSchema,
} from "./game.js";
import { ClientWsMessageSchema, ServerWsMessageSchema } from "./lobby.js";

describe("@catan/protocol game schemas", () => {
  it("validates initial setup GameAction messages", () => {
    const settlementMsg = ClientWsMessageSchema.parse({
      type: "GAME_ACTION",
      actionId: "act-12345678",
      expectedRevision: 3,
      action: {
        type: "PLACE_INITIAL_SETTLEMENT",
        vertexId: "V:0,0:N",
      },
    });
    expect(settlementMsg.type).toBe("GAME_ACTION");

    expect(
      GameActionSchema.safeParse({
        type: "PLACE_INITIAL_ROAD",
        edgeId: "INVALID",
      }).success,
    ).toBe(false);
  });

  it("validates turn, dice, and building actions while rejecting malformed payloads", () => {
    expect(GameActionSchema.safeParse({ type: "ROLL_DICE" }).success).toBe(
      true,
    );
    expect(GameActionSchema.safeParse({ type: "END_TURN" }).success).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "BUILD_ROAD",
        edgeId: "E:0,0:E",
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "BUILD_SETTLEMENT",
        vertexId: "V:0,0:N",
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "BUILD_CITY",
        vertexId: "V:0,0:N",
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "TRADE_BANK",
        give: "lumber",
        receive: "ore",
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "PROPOSE_TRADE",
        toPlayerId: null,
        offering: { lumber: 2, brick: 0, wool: 0, grain: 0, ore: 0 },
        requesting: { lumber: 0, brick: 1, wool: 0, grain: 0, ore: 0 },
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "ACCEPT_TRADE",
        tradeId: "trade-12",
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "DECLINE_TRADE",
        tradeId: "trade-12",
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "CANCEL_TRADE",
        tradeId: "trade-12",
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "DISCARD_RESOURCES",
        resources: { lumber: 2, brick: 1, wool: 1, grain: 0, ore: 0 },
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "MOVE_ROBBER",
        hexId: "H:0,0",
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "STEAL_RESOURCE",
        targetPlayerId: "p2",
      }).success,
    ).toBe(true);
    expect(GameActionSchema.safeParse({ type: "BUY_DEV_CARD" }).success).toBe(
      true,
    );
    expect(GameActionSchema.safeParse({ type: "PLAY_KNIGHT" }).success).toBe(
      true,
    );
    expect(
      GameActionSchema.safeParse({ type: "PLAY_ROAD_BUILDING" }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "PLACE_FREE_ROAD",
        edgeId: "E:0,0:E",
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "PLAY_YEAR_OF_PLENTY",
        resources: ["ore", "grain"],
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "PLAY_MONOPOLY",
        resource: "wool",
      }).success,
    ).toBe(true);
    expect(
      GameActionSchema.safeParse({
        type: "BUILD_ROAD",
        edgeId: "bad-edge",
      }).success,
    ).toBe(false);

    expect(
      DiceRollRecordSchema.safeParse({
        die1: 4,
        die2: 5,
        total: 9,
        rolledBy: "p1",
        turnNumber: 3,
      }).success,
    ).toBe(true);
    expect(
      DiceRollRecordSchema.safeParse({
        die1: 7,
        die2: 1,
        total: 8,
        rolledBy: "p1",
        turnNumber: 3,
      }).success,
    ).toBe(false);
  });

  it("validates PlayerView and ACTION_REJECTED server messages", () => {
    const view = PlayerViewSchema.parse({
      revision: 1,
      viewerPlayerId: "p1",
      board: {
        layoutId: "standard_3_4",
        seed: "s1",
        generationMode: "fixed",
        hexes: [
          {
            id: "H:0,0",
            coord: { q: 0, r: 0 },
            terrain: "desert",
            numberToken: null,
            visibility: "public",
          },
        ],
        ports: [],
        robberHexId: "H:0,0",
      },
      turnOrder: ["p1"],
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
          roadLength: 1,
          settlementCount: 1,
          cityCount: 0,
          hasLongestRoad: false,
          hasLargestArmy: false,
          revealedVpCards: 0,
          victoryPoints: 0,
        },
      ],
      myResources: { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 },
      bank: { lumber: 19, brick: 19, wool: 19, grain: 19, ore: 19 },
      vertexPieces: {},
      edgePieces: {},
      phase: "SETUP_FORWARD",
      setupSubStep: "PLACE_SETTLEMENT",
      activePlayerId: "p1",
      turnNumber: 0,
      victoryPointsToWin: 10,
      friendlyRobber: false,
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
      myTotalVictoryPoints: 0,
      canBuyDevCard: false,
      activeTradeOffer: null,
      tradeRates: { lumber: 4, brick: 4, wool: 4, grain: 4, ore: 4 },
      winnerPlayerId: null,
      legalVertices: ["V:0,0:N"],
      legalEdges: [],
      legalRoadEdges: [],
      legalSettlementVertices: [],
      legalCityVertices: [],
      canAfford: { road: false, settlement: false, city: false },
      events: [],
    });
    expect(view.phase).toBe("SETUP_FORWARD");

    const rejected = ServerWsMessageSchema.parse({
      type: "ACTION_REJECTED",
      actionId: "act-12345678",
      code: "ILLEGAL_ACTION",
      message: "No es tu turno.",
      currentRevision: 2,
    });
    expect(rejected.type).toBe("ACTION_REJECTED");
  });
});
