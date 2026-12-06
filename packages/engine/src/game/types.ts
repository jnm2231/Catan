import type { EdgeId, VertexId } from "@catan/geometry";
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

export type GamePhase = "SETUP_FORWARD" | "SETUP_REVERSE" | "PRE_ROLL";

export type SetupSubStep = "PLACE_SETTLEMENT" | "PLACE_ROAD" | null;

export type GameEventType =
  | "GAME_STARTED"
  | "SETTLEMENT_PLACED"
  | "ROAD_PLACED"
  | "INITIAL_RESOURCES_GRANTED"
  | "SETUP_COMPLETED";

export interface GameEvent {
  readonly id: string;
  readonly revision: number;
  readonly type: GameEventType;
  readonly playerId: string | null;
  readonly message: string;
  readonly timestamp: string;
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
  readonly events: readonly GameEvent[];
}

export type GameAction =
  | { readonly type: "PLACE_INITIAL_SETTLEMENT"; readonly vertexId: VertexId }
  | { readonly type: "PLACE_INITIAL_ROAD"; readonly edgeId: EdgeId };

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
  readonly legalVertices: readonly VertexId[];
  readonly legalEdges: readonly EdgeId[];
  readonly events: readonly GameEvent[];
}
