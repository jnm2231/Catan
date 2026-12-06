import type { EdgeId, HexId, VertexId } from "@catan/geometry";
import type { BoardState, ResourceType } from "../board/types.js";

export type ResourceHand = Record<ResourceType, number>;

export interface PieceSupply {
  readonly roads: number;
  readonly settlements: number;
  readonly cities: number;
}

export interface VertexPiece {
  readonly kind: "settlement" | "city";
  readonly playerId: string;
}

export interface EdgePiece {
  readonly kind: "road";
  readonly playerId: string;
}

export type GamePhase =
  | "SETUP_FORWARD"
  | "SETUP_REVERSE"
  | "PRE_ROLL"
  | "MAIN"
  | "FINISHED";

export type SetupSubStep = "PLACE_SETTLEMENT" | "PLACE_ROAD" | null;

export type BuildingType = "road" | "settlement" | "city";

export type CanAffordSummary = Record<BuildingType, boolean>;

export type TradeRates = Record<ResourceType, number>;

export interface TradeOffer {
  readonly id: string;
  readonly fromPlayerId: string;
  readonly toPlayerId: string | null;
  readonly offering: ResourceHand;
  readonly requesting: ResourceHand;
  readonly declinedBy: readonly string[];
}

export type GameEventType =
  | "GAME_STARTED"
  | "SETTLEMENT_PLACED"
  | "ROAD_PLACED"
  | "CITY_BUILT"
  | "INITIAL_RESOURCES_GRANTED"
  | "SETUP_COMPLETED"
  | "DICE_ROLLED"
  | "RESOURCES_PRODUCED"
  | "TRADE_PROPOSED"
  | "TRADE_COMPLETED"
  | "TRADE_CANCELLED"
  | "TURN_ENDED"
  | "GAME_WON";

export interface GameEvent {
  readonly id: string;
  readonly revision: number;
  readonly type: GameEventType;
  readonly playerId: string | null;
  readonly message: string;
  readonly timestamp: string;
}

export interface DiceRollRecord {
  readonly die1: number;
  readonly die2: number;
  readonly total: number;
  readonly rolledBy: string;
  readonly turnNumber: number;
}

export interface ProductionRecord {
  readonly hexId: HexId;
  readonly resource: ResourceType;
  readonly payouts: Readonly<Record<string, number>>;
}

export interface GamePlayerState {
  readonly playerId: string;
  readonly name: string;
  readonly color: string;
  readonly seatIndex: number;
  readonly resources: ResourceHand;
  readonly pieceSupply: PieceSupply;
  readonly victoryPoints: number;
}

export interface GameState {
  readonly version: 1;
  readonly revision: number;
  readonly board: BoardState;
  readonly turnOrder: readonly string[];
  readonly players: Readonly<Record<string, GamePlayerState>>;
  readonly bank: ResourceHand;
  readonly vertexPieces: Readonly<Record<VertexId, VertexPiece>>;
  readonly edgePieces: Readonly<Record<EdgeId, EdgePiece>>;
  readonly phase: GamePhase;
  readonly setupSubStep: SetupSubStep;
  readonly setupTurnIndex: number;
  readonly lastPlacedSettlementVertexId: VertexId | null;
  readonly activePlayerId: string;
  readonly turnNumber: number;
  readonly victoryPointsToWin: number;
  readonly lastRoll: DiceRollRecord | null;
  readonly rollHistory: readonly DiceRollRecord[];
  readonly lastProduction: readonly ProductionRecord[];
  readonly activeTradeOffer: TradeOffer | null;
  readonly winnerPlayerId: string | null;
  readonly events: readonly GameEvent[];
}

export type GameAction =
  | { readonly type: "PLACE_INITIAL_SETTLEMENT"; readonly vertexId: VertexId }
  | { readonly type: "PLACE_INITIAL_ROAD"; readonly edgeId: EdgeId }
  | { readonly type: "ROLL_DICE" }
  | { readonly type: "END_TURN" }
  | { readonly type: "BUILD_ROAD"; readonly edgeId: EdgeId }
  | { readonly type: "BUILD_SETTLEMENT"; readonly vertexId: VertexId }
  | { readonly type: "BUILD_CITY"; readonly vertexId: VertexId }
  | {
      readonly type: "TRADE_BANK";
      readonly give: ResourceType;
      readonly receive: ResourceType;
    }
  | {
      readonly type: "PROPOSE_TRADE";
      readonly toPlayerId: string | null;
      readonly offering: ResourceHand;
      readonly requesting: ResourceHand;
    }
  | { readonly type: "ACCEPT_TRADE"; readonly tradeId: string }
  | { readonly type: "DECLINE_TRADE"; readonly tradeId: string }
  | { readonly type: "CANCEL_TRADE"; readonly tradeId: string };

export interface PlayerPublicSummary {
  readonly playerId: string;
  readonly name: string;
  readonly color: string;
  readonly seatIndex: number;
  readonly resourceCount: number;
  readonly pieceSupply: PieceSupply;
  readonly victoryPoints: number;
}

export interface PlayerView {
  readonly revision: number;
  readonly viewerPlayerId: string;
  readonly board: BoardState;
  readonly turnOrder: readonly string[];
  readonly players: readonly PlayerPublicSummary[];
  readonly myResources: ResourceHand;
  readonly bank: ResourceHand;
  readonly vertexPieces: Readonly<Record<VertexId, VertexPiece>>;
  readonly edgePieces: Readonly<Record<EdgeId, EdgePiece>>;
  readonly phase: GamePhase;
  readonly setupSubStep: SetupSubStep;
  readonly activePlayerId: string;
  readonly turnNumber: number;
  readonly victoryPointsToWin: number;
  readonly lastRoll: DiceRollRecord | null;
  readonly rollHistory: readonly DiceRollRecord[];
  readonly lastProduction: readonly ProductionRecord[];
  readonly activeTradeOffer: TradeOffer | null;
  readonly tradeRates: TradeRates;
  readonly winnerPlayerId: string | null;
  readonly legalVertices: readonly VertexId[];
  readonly legalEdges: readonly EdgeId[];
  readonly legalRoadEdges: readonly EdgeId[];
  readonly legalSettlementVertices: readonly VertexId[];
  readonly legalCityVertices: readonly VertexId[];
  readonly canAfford: CanAffordSummary;
  readonly events: readonly GameEvent[];
}
