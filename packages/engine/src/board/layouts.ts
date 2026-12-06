import type { AxialCoord } from "@catan/geometry";
import type { BoardLayoutId, PortKind, TerrainType } from "./types.js";

export interface BoardLayoutSpec {
  readonly id: BoardLayoutId;
  readonly landCoords: readonly AxialCoord[];
  readonly fixedTerrains: readonly TerrainType[];
  readonly numberTokens: readonly number[];
  readonly ports: readonly PortKind[];
}

export const NUMBER_PIPS: Readonly<Record<number, number>> = {
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  8: 5,
  9: 4,
  10: 3,
  11: 2,
  12: 1,
};

/**
 * 19 land hexes of the standard 3-4 player board in clockwise outer-to-inner
 * spiral order starting at the north-west corner (0, -2).
 */
export const STANDARD_3_4_LAND_COORDS: readonly AxialCoord[] = [
  // Outer ring (12)
  { q: 0, r: -2 },
  { q: 1, r: -2 },
  { q: 2, r: -2 },
  { q: 2, r: -1 },
  { q: 2, r: 0 },
  { q: 1, r: 1 },
  { q: 0, r: 2 },
  { q: -1, r: 2 },
  { q: -2, r: 2 },
  { q: -2, r: 1 },
  { q: -2, r: 0 },
  { q: -1, r: -1 },
  // Middle ring (6)
  { q: 0, r: -1 },
  { q: 1, r: -1 },
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  // Center (1)
  { q: 0, r: 0 },
];

/**
 * 30 land hexes of the extended 5-6 player board (rows 3-4-5-6-5-4-3)
 * ordered from outer ring inward.
 */
export const EXTENDED_5_6_LAND_COORDS: readonly AxialCoord[] = [
  // Outer ring (16)
  { q: 1, r: -3 },
  { q: 2, r: -3 },
  { q: 3, r: -3 },
  { q: 3, r: -2 },
  { q: 3, r: -1 },
  { q: 3, r: 0 },
  { q: 2, r: 1 },
  { q: 1, r: 2 },
  { q: 0, r: 3 },
  { q: -1, r: 3 },
  { q: -2, r: 3 },
  { q: -2, r: 2 },
  { q: -2, r: 1 },
  { q: -2, r: 0 },
  { q: -1, r: -1 },
  { q: 0, r: -2 },
  // Middle ring (10)
  { q: 1, r: -2 },
  { q: 2, r: -2 },
  { q: 2, r: -1 },
  { q: 2, r: 0 },
  { q: 1, r: 1 },
  { q: 0, r: 2 },
  { q: -1, r: 2 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  // Inner core (4)
  { q: 1, r: -1 },
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: 0, r: 0 },
];

export const BOARD_LAYOUTS: Readonly<Record<BoardLayoutId, BoardLayoutSpec>> = {
  standard_3_4: {
    id: "standard_3_4",
    landCoords: STANDARD_3_4_LAND_COORDS,
    // 4 forest, 3 hills, 4 pasture, 4 fields, 3 mountains, 1 desert (center)
    fixedTerrains: [
      "mountains",
      "pasture",
      "forest",
      "fields",
      "hills",
      "pasture",
      "hills",
      "fields",
      "forest",
      "mountains",
      "forest",
      "pasture",
      "fields",
      "mountains",
      "pasture",
      "hills",
      "fields",
      "forest",
      "desert",
    ],
    numberTokens: [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11],
    ports: [
      "generic",
      "grain",
      "ore",
      "generic",
      "wool",
      "generic",
      "generic",
      "brick",
      "lumber",
    ],
  },
  extended_5_6: {
    id: "extended_5_6",
    landCoords: EXTENDED_5_6_LAND_COORDS,
    // 6 forest, 5 hills, 6 pasture, 6 fields, 5 mountains, 2 desert
    fixedTerrains: [
      "forest",
      "pasture",
      "mountains",
      "fields",
      "hills",
      "pasture",
      "forest",
      "hills",
      "mountains",
      "fields",
      "pasture",
      "forest",
      "fields",
      "hills",
      "mountains",
      "pasture",
      "desert",
      "fields",
      "forest",
      "mountains",
      "hills",
      "pasture",
      "fields",
      "forest",
      "hills",
      "mountains",
      "pasture",
      "desert",
      "fields",
      "forest",
    ],
    numberTokens: [
      2, 5, 4, 6, 3, 9, 8, 11, 11, 10, 6, 3, 8, 4, 8, 10, 11, 12, 10, 5, 4, 9,
      5, 9, 12, 3, 2, 6,
    ],
    ports: [
      "generic",
      "wool",
      "generic",
      "ore",
      "generic",
      "grain",
      "wool",
      "generic",
      "brick",
      "lumber",
      "generic",
    ],
  },
};
