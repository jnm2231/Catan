/**
 * Axial hexagonal coordinate (q, r) in pointy-top orientation.
 * The third cube coordinate satisfies s = -q - r.
 */
export interface AxialCoord {
  readonly q: number;
  readonly r: number;
}

export type CanonicalVertexDirection = "N" | "S";
export type CanonicalEdgeDirection = "NE" | "E" | "SE";

export type HexId = `H:${number},${number}`;
export type VertexId = `V:${number},${number}:${CanonicalVertexDirection}`;
export type EdgeId = `E:${number},${number}:${CanonicalEdgeDirection}`;

const AXIAL_DIRECTIONS: readonly AxialCoord[] = [
  { q: 1, r: 0 },   // E
  { q: 1, r: -1 },  // NE
  { q: 0, r: -1 },  // NW
  { q: -1, r: 0 },  // W
  { q: -1, r: 1 },  // SW
  { q: 0, r: 1 },   // SE
];

/** Builds the canonical HexId for an axial coordinate. */
export function hexId(coord: AxialCoord): HexId {
  return `H:${coord.q},${coord.r}`;
}

/** Builds the canonical VertexId owned by an axial coordinate (N or S). */
export function vertexId(
  coord: AxialCoord,
  dir: CanonicalVertexDirection,
): VertexId {
  return `V:${coord.q},${coord.r}:${dir}`;
}

/** Builds the canonical EdgeId owned by an axial coordinate (NE, E, or SE). */
export function edgeId(
  coord: AxialCoord,
  dir: CanonicalEdgeDirection,
): EdgeId {
  return `E:${coord.q},${coord.r}:${dir}`;
}

/** Parses a canonical HexId back into its axial coordinates. */
export function parseHexId(id: HexId): AxialCoord {
  const match = /^H:(-?\d+),(-?\d+)$/.exec(id);
  if (!match?.[1] || !match[2]) {
    throw new Error(`Invalid HexId: ${id}`);
  }
  return { q: Number(match[1]), r: Number(match[2]) };
}

/** Parses a canonical VertexId back into its owning axial coordinate and direction. */
export function parseVertexId(id: VertexId): {
  q: number;
  r: number;
  dir: CanonicalVertexDirection;
} {
  const match = /^V:(-?\d+),(-?\d+):(N|S)$/.exec(id);
  if (!match?.[1] || !match[2] || !match[3]) {
    throw new Error(`Invalid VertexId: ${id}`);
  }
  return {
    q: Number(match[1]),
    r: Number(match[2]),
    dir: match[3] as CanonicalVertexDirection,
  };
}

/** Parses a canonical EdgeId back into its owning axial coordinate and direction. */
export function parseEdgeId(id: EdgeId): {
  q: number;
  r: number;
  dir: CanonicalEdgeDirection;
} {
  const match = /^E:(-?\d+),(-?\d+):(NE|E|SE)$/.exec(id);
  if (!match?.[1] || !match[2] || !match[3]) {
    throw new Error(`Invalid EdgeId: ${id}`);
  }
  return {
    q: Number(match[1]),
    r: Number(match[2]),
    dir: match[3] as CanonicalEdgeDirection,
  };
}

/** Returns the 6 neighboring axial hex coordinates in clockwise order starting at E. */
export function getHexNeighbors(coord: AxialCoord): readonly AxialCoord[] {
  return AXIAL_DIRECTIONS.map((d) => ({
    q: coord.q + d.q,
    r: coord.r + d.r,
  }));
}

/** Computes cube/axial distance between two hex coordinates. */
export function hexDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2;
}

/**
 * Returns the 6 canonical VertexIds surrounding a pointy-top hex at (q, r)
 * in clockwise order starting from N (top vertex).
 */
export function getHexVertices(coord: AxialCoord): readonly VertexId[] {
  const { q, r } = coord;
  return [
    vertexId({ q, r }, "N"),
    vertexId({ q: q + 1, r: r - 1 }, "S"),
    vertexId({ q, r: r + 1 }, "N"),
    vertexId({ q, r }, "S"),
    vertexId({ q: q - 1, r: r + 1 }, "N"),
    vertexId({ q, r: r - 1 }, "S"),
  ];
}

/**
 * Returns the 6 canonical EdgeIds surrounding a pointy-top hex at (q, r)
 * in clockwise order starting from NE.
 */
export function getHexEdges(coord: AxialCoord): readonly EdgeId[] {
  const { q, r } = coord;
  return [
    edgeId({ q, r }, "NE"),
    edgeId({ q, r }, "E"),
    edgeId({ q, r }, "SE"),
    edgeId({ q: q - 1, r: r + 1 }, "NE"),
    edgeId({ q: q - 1, r }, "E"),
    edgeId({ q, r: r - 1 }, "SE"),
  ];
}
