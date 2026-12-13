import {
  type AxialCoord,
  type EdgeId,
  type HexId,
  type VertexId,
  getHexEdges,
  getHexNeighbors,
  getHexVertices,
  hexId,
} from "./axial.js";

export interface BoardTopology {
  readonly hexIds: readonly HexId[];
  readonly hexCoords: Readonly<Record<HexId, AxialCoord>>;
  readonly vertexIds: readonly VertexId[];
  readonly edgeIds: readonly EdgeId[];
  readonly hexToVertices: Readonly<Record<HexId, readonly VertexId[]>>;
  readonly hexToEdges: Readonly<Record<HexId, readonly EdgeId[]>>;
  readonly hexNeighbors: Readonly<Record<HexId, readonly HexId[]>>;
  readonly vertexToHexes: Readonly<Record<VertexId, readonly HexId[]>>;
  readonly vertexToEdges: Readonly<Record<VertexId, readonly EdgeId[]>>;
  readonly vertexToVertices: Readonly<Record<VertexId, readonly VertexId[]>>;
  readonly edgeToHexes: Readonly<Record<EdgeId, readonly HexId[]>>;
  readonly edgeToVertices: Readonly<Record<EdgeId, readonly [VertexId, VertexId]>>;
  readonly edgeToEdges: Readonly<Record<EdgeId, readonly EdgeId[]>>;
}

function addUnique<T>(list: T[], item: T): void {
  if (!list.includes(item)) {
    list.push(item);
  }
}

/**
 * Builds a pure, screen-independent topological graph for any set of axial hexes
 * (standard, extended 5-6p, irregular coastlines, or multiple islands).
 */
export function buildBoardTopology(
  coords: readonly AxialCoord[],
): BoardTopology {
  const hexIds: HexId[] = [];
  const hexCoords: Record<HexId, AxialCoord> = {};
  const hexSet = new Set<HexId>();

  for (const coord of coords) {
    const id = hexId(coord);
    if (!hexSet.has(id)) {
      hexSet.add(id);
      hexIds.push(id);
      hexCoords[id] = { q: coord.q, r: coord.r };
    }
  }

  const vertexIds: VertexId[] = [];
  const edgeIds: EdgeId[] = [];
  const hexToVertices: Record<HexId, readonly VertexId[]> = {};
  const hexToEdges: Record<HexId, readonly EdgeId[]> = {};
  const hexNeighbors: Record<HexId, readonly HexId[]> = {};
  const vertexToHexes: Record<VertexId, HexId[]> = {};
  const vertexToEdges: Record<VertexId, EdgeId[]> = {};
  const vertexToVertices: Record<VertexId, VertexId[]> = {};
  const edgeToHexes: Record<EdgeId, HexId[]> = {};
  const edgeToVertices: Record<EdgeId, [VertexId, VertexId]> = {};
  const edgeToEdges: Record<EdgeId, EdgeId[]> = {};

  for (const id of hexIds) {
    const coord = hexCoords[id]!;
    const hVerts = getHexVertices(coord);
    const hEdges = getHexEdges(coord);
    hexToVertices[id] = hVerts;
    hexToEdges[id] = hEdges;

    hexNeighbors[id] = getHexNeighbors(coord)
      .map(hexId)
      .filter((neighborId) => hexSet.has(neighborId));

    for (let i = 0; i < 6; i += 1) {
      const vId = hVerts[i]!;
      const nextVId = hVerts[(i + 1) % 6]!;
      const eId = hEdges[i]!;

      if (!vertexToHexes[vId]) {
        vertexIds.push(vId);
        vertexToHexes[vId] = [];
        vertexToEdges[vId] = [];
        vertexToVertices[vId] = [];
      }
      addUnique(vertexToHexes[vId]!, id);

      if (!vertexToHexes[nextVId]) {
        vertexIds.push(nextVId);
        vertexToHexes[nextVId] = [];
        vertexToEdges[nextVId] = [];
        vertexToVertices[nextVId] = [];
      }

      if (!edgeToHexes[eId]) {
        edgeIds.push(eId);
        edgeToHexes[eId] = [];
        const sortedPair: [VertexId, VertexId] =
          vId < nextVId ? [vId, nextVId] : [nextVId, vId];
        edgeToVertices[eId] = sortedPair;
      }
      addUnique(edgeToHexes[eId]!, id);

      addUnique(vertexToEdges[vId]!, eId);
      addUnique(vertexToEdges[nextVId]!, eId);
      addUnique(vertexToVertices[vId]!, nextVId);
      addUnique(vertexToVertices[nextVId]!, vId);
    }
  }

  for (const eId of edgeIds) {
    const [vA, vB] = edgeToVertices[eId]!;
    const adjacent: EdgeId[] = [];
    for (const candidate of vertexToEdges[vA] ?? []) {
      if (candidate !== eId) {
        addUnique(adjacent, candidate);
      }
    }
    for (const candidate of vertexToEdges[vB] ?? []) {
      if (candidate !== eId) {
        addUnique(adjacent, candidate);
      }
    }
    edgeToEdges[eId] = adjacent;
  }

  return {
    hexIds,
    hexCoords,
    vertexIds,
    edgeIds,
    hexToVertices,
    hexToEdges,
    hexNeighbors,
    vertexToHexes,
    vertexToEdges,
    vertexToVertices,
    edgeToHexes,
    edgeToVertices,
    edgeToEdges,
  };
}

/**
 * Returns deduplicated axial coordinates for the sea ring directly surrounding
 * any set of land hexes (including irregular layouts and multiple islands).
 */
export function getPerimeterSeaCoords(
  landCoords: readonly AxialCoord[],
): AxialCoord[] {
  const landSet = new Set(landCoords.map(hexId));
  const seaSet = new Set<HexId>();
  const seaCoords: AxialCoord[] = [];

  for (const land of landCoords) {
    for (const neighbor of getHexNeighbors(land)) {
      const nId = hexId(neighbor);
      if (!landSet.has(nId) && !seaSet.has(nId)) {
        seaSet.add(nId);
        seaCoords.push({ q: neighbor.q, r: neighbor.r });
      }
    }
  }

  return seaCoords;
}

/** Each edge has one incident land cell. Edges[i] runs from vertices[i] to the next vertex.
 * Preserve insertion order: the first edge and its orientation determine seeded port positions.
 */
export function getCoastlines(topology: BoardTopology) {
  const remaining = new Set(topology.edgeIds.filter((edge) => topology.edgeToHexes[edge]?.length === 1));
  const loops: { edges: EdgeId[]; vertices: VertexId[] }[] = [];
  for (const first of remaining) {
    const edges: EdgeId[] = [];
    const vertices: VertexId[] = [];
    let vertex = topology.edgeToVertices[first]![0];
    let edge: EdgeId | undefined = first;
    while (edge) {
      remaining.delete(edge);
      edges.push(edge);
      vertices.push(vertex);
      const ends: readonly [VertexId, VertexId] = topology.edgeToVertices[edge]!;
      vertex = ends[0] === vertex ? ends[1] : ends[0];
      edge = topology.vertexToEdges[vertex]?.find((next) => remaining.has(next));
    }
    loops.push({ edges, vertices });
  }
  return loops;
}
