import { z } from "zod";
import {
  BoardStateSchema,
  EdgeIdSchema,
  HexIdSchema,
  ResourceTypeSchema,
  VertexIdSchema,
} from "./board.js";

export const ResourceHandSchema = z.object({
  lumber: z.number().int().nonnegative(),
  brick: z.number().int().nonnegative(),
  wool: z.number().int().nonnegative(),
  grain: z.number().int().nonnegative(),
  ore: z.number().int().nonnegative(),
});

export type ResourceHandDto = z.infer<typeof ResourceHandSchema>;

export const PieceSupplySchema = z.object({
  roads: z.number().int().nonnegative(),
  settlements: z.number().int().nonnegative(),
  cities: z.number().int().nonnegative(),
});

export const VertexPieceSchema = z.object({
  kind: z.enum(["settlement", "city"]),
  playerId: z.string().min(1),
});

export const EdgePieceSchema = z.object({
  kind: z.literal("road"),
  playerId: z.string().min(1),
});

export const GamePhaseSchema = z.enum([
  "SETUP_FORWARD",
  "SETUP_REVERSE",
  "PRE_ROLL",
  "MAIN",
  "FINISHED",
]);

export const SetupSubStepSchema = z
  .enum(["PLACE_SETTLEMENT", "PLACE_ROAD"])
  .nullable();

export const GameEventTypeSchema = z.enum([
  "GAME_STARTED",
  "SETTLEMENT_PLACED",
  "ROAD_PLACED",
  "CITY_BUILT",
  "INITIAL_RESOURCES_GRANTED",
  "SETUP_COMPLETED",
  "DICE_ROLLED",
  "RESOURCES_PRODUCED",
  "TRADE_PROPOSED",
  "TRADE_COMPLETED",
  "TRADE_CANCELLED",
  "TURN_ENDED",
  "GAME_WON",
]);

export const GameEventSchema = z.object({
  id: z.string().min(1),
  revision: z.number().int().nonnegative(),
  type: GameEventTypeSchema,
  playerId: z.string().min(1).nullable(),
  message: z.string().min(1),
  timestamp: z.string().datetime(),
});

export const DiceRollRecordSchema = z.object({
  die1: z.number().int().min(1).max(6),
  die2: z.number().int().min(1).max(6),
  total: z.number().int().min(2).max(12),
  rolledBy: z.string().min(1),
  turnNumber: z.number().int().nonnegative(),
});

export type DiceRollRecordDto = z.infer<typeof DiceRollRecordSchema>;

export const ProductionRecordSchema = z.object({
  hexId: HexIdSchema,
  resource: ResourceTypeSchema,
  payouts: z.record(z.string().min(1), z.number().int().positive()),
});

export type ProductionRecordDto = z.infer<typeof ProductionRecordSchema>;

export const CanAffordSummarySchema = z.object({
  road: z.boolean(),
  settlement: z.boolean(),
  city: z.boolean(),
});

export type CanAffordSummaryDto = z.infer<typeof CanAffordSummarySchema>;

export const TradeRatesSchema = z.object({
  lumber: z.number().int().min(2).max(4),
  brick: z.number().int().min(2).max(4),
  wool: z.number().int().min(2).max(4),
  grain: z.number().int().min(2).max(4),
  ore: z.number().int().min(2).max(4),
});

export type TradeRatesDto = z.infer<typeof TradeRatesSchema>;

export const TradeOfferSchema = z.object({
  id: z.string().min(1),
  fromPlayerId: z.string().min(1),
  toPlayerId: z.string().min(1).nullable(),
  offering: ResourceHandSchema,
  requesting: ResourceHandSchema,
  declinedBy: z.array(z.string().min(1)),
});

export type TradeOfferDto = z.infer<typeof TradeOfferSchema>;

export const PlayerPublicSummarySchema = z.object({
  playerId: z.string().min(1),
  name: z.string().min(1),
  color: z.string().min(1),
  seatIndex: z.number().int().nonnegative(),
  resourceCount: z.number().int().nonnegative(),
  pieceSupply: PieceSupplySchema,
  victoryPoints: z.number().int().nonnegative(),
});

export const PlayerViewSchema = z.object({
  revision: z.number().int().nonnegative(),
  viewerPlayerId: z.string().min(1),
  board: BoardStateSchema,
  turnOrder: z.array(z.string().min(1)),
  players: z.array(PlayerPublicSummarySchema),
  myResources: ResourceHandSchema,
  bank: ResourceHandSchema,
  vertexPieces: z.record(z.string(), VertexPieceSchema),
  edgePieces: z.record(z.string(), EdgePieceSchema),
  phase: GamePhaseSchema,
  setupSubStep: SetupSubStepSchema,
  activePlayerId: z.string().min(1),
  turnNumber: z.number().int().nonnegative(),
  victoryPointsToWin: z.number().int().positive(),
  lastRoll: DiceRollRecordSchema.nullable(),
  rollHistory: z.array(DiceRollRecordSchema),
  lastProduction: z.array(ProductionRecordSchema),
  activeTradeOffer: TradeOfferSchema.nullable(),
  tradeRates: TradeRatesSchema,
  winnerPlayerId: z.string().min(1).nullable(),
  legalVertices: z.array(VertexIdSchema),
  legalEdges: z.array(EdgeIdSchema),
  legalRoadEdges: z.array(EdgeIdSchema),
  legalSettlementVertices: z.array(VertexIdSchema),
  legalCityVertices: z.array(VertexIdSchema),
  canAfford: CanAffordSummarySchema,
  events: z.array(GameEventSchema),
});

export type PlayerViewDto = z.infer<typeof PlayerViewSchema>;

export const GameActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("PLACE_INITIAL_SETTLEMENT"),
    vertexId: VertexIdSchema,
  }),
  z.object({
    type: z.literal("PLACE_INITIAL_ROAD"),
    edgeId: EdgeIdSchema,
  }),
  z.object({
    type: z.literal("ROLL_DICE"),
  }),
  z.object({
    type: z.literal("END_TURN"),
  }),
  z.object({
    type: z.literal("BUILD_ROAD"),
    edgeId: EdgeIdSchema,
  }),
  z.object({
    type: z.literal("BUILD_SETTLEMENT"),
    vertexId: VertexIdSchema,
  }),
  z.object({
    type: z.literal("BUILD_CITY"),
    vertexId: VertexIdSchema,
  }),
  z.object({
    type: z.literal("TRADE_BANK"),
    give: ResourceTypeSchema,
    receive: ResourceTypeSchema,
  }),
  z.object({
    type: z.literal("PROPOSE_TRADE"),
    toPlayerId: z.string().min(1).nullable(),
    offering: ResourceHandSchema,
    requesting: ResourceHandSchema,
  }),
  z.object({
    type: z.literal("ACCEPT_TRADE"),
    tradeId: z.string().min(1),
  }),
  z.object({
    type: z.literal("DECLINE_TRADE"),
    tradeId: z.string().min(1),
  }),
  z.object({
    type: z.literal("CANCEL_TRADE"),
    tradeId: z.string().min(1),
  }),
]);

export type GameActionDto = z.infer<typeof GameActionSchema>;
