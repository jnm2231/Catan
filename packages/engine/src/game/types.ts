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
  readonly kind: "road" | "ship";
  readonly builtTurn?: number | undefined;
  readonly playerId: string;
}

export type GamePhase =
  | "SETUP_FORWARD"
  | "SETUP_REVERSE"
  | "PRE_ROLL"
  | "GOLD"
  | "DISCARD"
  | "MOVE_ROBBER"
  | "STEAL_ROBBER"
  | "ROAD_BUILDING"
  | "MAIN"
  | "FINISHED";

export type SetupSubStep = "PLACE_SETTLEMENT" | "PLACE_ROAD" | null;

export type BuildingType = "road" | "settlement" | "city";

export type CanAffordSummary = Record<BuildingType, boolean>;

export type TradeRates = Record<ResourceType, number>;

export type DevCardType =
  | "knight"
  | "victory_point"
  | "road_building"
  | "year_of_plenty"
  | "monopoly";

export interface PlayerDevCard {
  readonly id: string;
  readonly kind: DevCardType;
  readonly boughtTurn: number;
}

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
  | "SHIP_MOVED"
  | "ROAD_PLACED"
  | "CITY_BUILT"
  | "INITIAL_RESOURCES_GRANTED"
  | "SETUP_COMPLETED"
  | "DICE_ROLLED"
  | "RESOURCES_PRODUCED"
  | "RESOURCES_DISCARDED"
  | "ROBBER_MOVED"
  | "RESOURCE_STOLEN"
  | "DEV_CARD_BOUGHT"
  | "DEV_CARD_PLAYED"
  | "LONGEST_ROAD_CHANGED"
  | "LARGEST_ARMY_CHANGED"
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

export interface LastStealRecord {
  readonly revision: number;
  readonly thiefPlayerId: string;
  readonly victimPlayerId: string;
  readonly resource: ResourceType;
}

export interface LastStealView {
  readonly revision: number;
  readonly thiefPlayerId: string;
  readonly victimPlayerId: string;
  readonly resource: ResourceType | null;
}

export interface GamePlayerState {
  readonly playerId: string;
  readonly name: string;
  readonly color: string;
  readonly seatIndex: number;
  readonly resources: ResourceHand;
  readonly pieceSupply: PieceSupply;
  readonly devCards: readonly PlayerDevCard[];
  readonly knightsPlayed: number;
  readonly victoryPoints: number;
}

export interface GameState {
  readonly goldQueue?: readonly {playerId:string; hexId:HexId}[];
  readonly movedShip?: boolean;
  readonly previewFreeBuildPlayerId?: string | null;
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
  readonly friendlyRobber: boolean;
  readonly lastRoll: DiceRollRecord | null;
  readonly rollHistory: readonly DiceRollRecord[];
  readonly lastProduction: readonly ProductionRecord[];
  readonly lastSteal: LastStealRecord | null;
  readonly pendingDiscards: Readonly<Record<string, number>>;
  readonly robberReturnPhase: "PRE_ROLL" | "MAIN" | null;
  readonly robberVictimIds: readonly string[];
  readonly devCardDeck: readonly DevCardType[];
  readonly playedDevCardThisTurn: boolean;
  readonly freeRoadsRemaining: number;
  readonly longestRoadHolderId: string | null;
  readonly longestRoadLength: number;
  readonly largestArmyHolderId: string | null;
  readonly largestArmySize: number;
  readonly activeTradeOffer: TradeOffer | null;
  readonly winnerPlayerId: string | null;
  readonly events: readonly GameEvent[];
}

export type GameAction =
  | { readonly type: "TAKE_GOLD"; readonly resource: ResourceType }
  | { readonly type: "RETIRE_PIRATE" }
  | { readonly type: "MOVE_SHIP"; readonly from: EdgeId; readonly edgeId: EdgeId }
  | { readonly type: "PREVIEW_GRANT_RESOURCE"; readonly resource: ResourceType; readonly amount: number }
  | { readonly type: "PREVIEW_FREE_BUILD"; readonly enabled: boolean }
  | { readonly type: "PLACE_INITIAL_SETTLEMENT"; readonly vertexId: VertexId }
  | { readonly type: "PLACE_INITIAL_ROAD"; readonly edgeId: EdgeId; readonly ship?: true | undefined }
  | { readonly type: "ROLL_DICE" }
  | { readonly type: "END_TURN" }
  | { readonly type: "BUILD_ROAD"; readonly edgeId: EdgeId; readonly ship?: true | undefined }
  | { readonly type: "BUILD_SETTLEMENT"; readonly vertexId: VertexId }
  | { readonly type: "BUILD_CITY"; readonly vertexId: VertexId }
  | { readonly type: "DISCARD_RESOURCES"; readonly resources: ResourceHand }
  | { readonly type: "MOVE_ROBBER"; readonly hexId: HexId }
  | { readonly type: "STEAL_RESOURCE"; readonly targetPlayerId: string }
  | { readonly type: "BUY_DEV_CARD" }
  | { readonly type: "PLAY_KNIGHT" }
  | { readonly type: "PLAY_ROAD_BUILDING" }
  | { readonly type: "PLACE_FREE_ROAD"; readonly edgeId: EdgeId; readonly ship?: true | undefined }
  | {
      readonly type: "PLAY_YEAR_OF_PLENTY";
      readonly resources: readonly [ResourceType, ResourceType];
    }
  | { readonly type: "PLAY_MONOPOLY"; readonly resource: ResourceType }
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
  readonly islandPoints?: number | undefined;
  readonly playerId: string;
  readonly name: string;
  readonly color: string;
  readonly seatIndex: number;
  readonly resourceCount: number;
  readonly pieceSupply: PieceSupply;
  readonly devCardCount: number;
  readonly knightsPlayed: number;
  readonly roadLength: number;
  readonly settlementCount: number;
  readonly cityCount: number;
  readonly hasLongestRoad: boolean;
  readonly hasLargestArmy: boolean;
  readonly revealedVpCards: number;
  readonly victoryPoints: number;
}

export interface PlayerView {
  readonly navigation?: undefined | {
    readonly goldPlayer: string | null;
    readonly goldRemaining: number;
    readonly pirateSites: readonly HexId[];
    readonly stock: number;
    readonly sites: readonly EdgeId[];
    readonly moves: readonly { from: EdgeId; destinations: readonly EdgeId[] }[];
  };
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
  readonly friendlyRobber: boolean;
  readonly lastRoll: DiceRollRecord | null;
  readonly rollHistory: readonly DiceRollRecord[];
  readonly lastProduction: readonly ProductionRecord[];
  readonly lastSteal: LastStealView | null;
  readonly pendingDiscards: Readonly<Record<string, number>>;
  readonly robberVictimIds: readonly string[];
  readonly legalRobberHexes: readonly HexId[];
  readonly myDevCards: readonly PlayerDevCard[];
  readonly devCardDeckCount: number;
  readonly playedDevCardThisTurn: boolean;
  readonly freeRoadsRemaining: number;
  readonly longestRoadHolderId: string | null;
  readonly longestRoadLength: number;
  readonly largestArmyHolderId: string | null;
  readonly largestArmySize: number;
  readonly myTotalVictoryPoints: number;
  readonly canBuyDevCard: boolean;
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
