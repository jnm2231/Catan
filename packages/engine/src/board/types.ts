import type { AxialCoord, EdgeId, HexId, VertexId } from "@catan/geometry";

export type ResourceType = "lumber" | "brick" | "wool" | "grain" | "ore";

export type TerrainType =
  | "forest"
  | "hills"
  | "pasture"
  | "fields"
  | "mountains"
  | "desert"
  | "gold"
  | "sea";

export type PortKind = "generic" | ResourceType;

export type BoardLayoutId = "standard_3_4" | "extended_5_6";

export type BoardGenerationMode =
  | "fixed"
  | "classic_random"
  | "balanced_random";

export interface BoardHex {
  readonly island?: number | undefined;
  readonly id: HexId;
  readonly coord: AxialCoord;
  readonly terrain: TerrainType;
  readonly numberToken: number | null;
  readonly visibility: "public" | "hidden";
}

export interface BoardPort {
  readonly id: string;
  readonly edgeId: EdgeId;
  readonly seaHexId: HexId;
  readonly landHexId: HexId;
  readonly vertices: readonly [VertexId, VertexId];
  readonly kind: PortKind;
}

export interface BoardState {
  readonly pirateHexId?: HexId | null | undefined;
  readonly layoutId: BoardLayoutId;
  readonly seed: string;
  readonly generationMode: BoardGenerationMode;
  readonly hexes: readonly BoardHex[];
  readonly ports: readonly BoardPort[];
  readonly robberHexId: HexId | null;
}
