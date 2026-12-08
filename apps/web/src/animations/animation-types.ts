import type { ResourceType } from "@catan/engine";
import type {
  DiceRollRecordDto,
  LastStealViewDto,
  ProductionRecordDto,
} from "@catan/protocol";

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface HexScreenBridge {
  hexToScreen: (hexId: string) => ScreenPoint | null;
}

export interface DiceAnimationState {
  readonly key: number;
  readonly die1: number;
  readonly die2: number;
  readonly total: number;
  readonly durationMs: number;
}

export interface PlannedFlightUnit {
  readonly id: string;
  readonly hexId: string;
  readonly resource: ResourceType | null;
  readonly playerId: string;
  readonly isViewer: boolean;
  readonly delayMs: number;
  readonly holdMs: number;
  readonly durationMs: number;
  readonly hoverOffsetX: number;
  readonly hoverOffsetY: number;
  readonly curveOffsetPx: number;
  readonly arcDownward?: boolean;
}

export interface ActiveResourceFlight extends PlannedFlightUnit {
  readonly startPoint: ScreenPoint;
  readonly endPoint: ScreenPoint;
  readonly startedAt: number;
}

export interface CardDrawAnimationItem {
  readonly id: string;
  readonly startPoint: ScreenPoint;
  readonly endPoint: ScreenPoint;
  readonly durationMs: number;
}

export interface RobberGlideState {
  readonly key: number;
  readonly fromHexId: string;
  readonly toHexId: string;
  readonly durationMs: number;
}

export interface PlacedPiecesAnimState {
  readonly key: number;
  readonly roadEdgeIds: readonly string[];
  readonly settlementVertexIds: readonly string[];
  readonly cityVertexIds: readonly string[];
  readonly durationMs: number;
}

export interface SpendBadgeItem {
  readonly id: string;
  readonly resource: ResourceType;
  readonly delta: number;
}

export interface VpPopupItem {
  readonly id: string;
  readonly playerId: string;
  readonly isLocalHidden: boolean;
  readonly delta: number;
}

export interface SnapshotDiffResult {
  readonly revision: number;
  readonly roll: DiceRollRecordDto | null;
  readonly rolledNewDice: boolean;
  readonly productionRecords: readonly ProductionRecordDto[];
  readonly stolenRecord: LastStealViewDto | null;
  readonly spentResources: Partial<Record<ResourceType, number>>;
  readonly gainedResourcesWithoutProduction: Partial<Record<ResourceType, number>>;
  readonly addedRoadEdgeIds: readonly string[];
  readonly addedSettlementVertexIds: readonly string[];
  readonly upgradedCityVertexIds: readonly string[];
  readonly robberMoved: { readonly fromHexId: string; readonly toHexId: string } | null;
  readonly viewerBoughtDevCard: boolean;
  readonly devCardBuyerPlayerIds: readonly string[];
  readonly publicVpGains: Readonly<Record<string, number>>;
  readonly localHiddenVpGain: number;
}
