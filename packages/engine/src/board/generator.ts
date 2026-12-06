import {
  type BoardTopology,
  type EdgeId,
  type HexId,
  type VertexId,
  buildBoardTopology,
  getHexEdges,
  getPerimeterSeaCoords,
  hexId,
} from "@catan/geometry";
import { createSeededRng, type DeterministicRng } from "../core/prng.js";
import { BOARD_LAYOUTS, NUMBER_PIPS } from "./layouts.js";
import type {
  BoardGenerationMode,
  BoardHex,
  BoardLayoutId,
  BoardPort,
  BoardState,
  PortKind,
  TerrainType,
} from "./types.js";

export interface GenerateBoardOptions {
  readonly layoutId: BoardLayoutId;
  readonly mode: BoardGenerationMode;
  readonly seed: string;
}

function shuffleWithRng<T>(items: readonly T[], rng: DeterministicRng): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(0, i);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

function assignSpiralTokens(
  terrains: readonly TerrainType[],
  tokens: readonly number[],
): (number | null)[] {
  const result: (number | null)[] = [];
  let tokenIdx = 0;
  for (const terrain of terrains) {
    if (terrain === "desert") {
      result.push(null);
    } else {
      result.push(tokens[tokenIdx] ?? null);
      tokenIdx += 1;
    }
  }
  return result;
}

function hasAdjacentRedNumbers(
  landHexIds: readonly HexId[],
  assignedTokens: readonly (number | null)[],
  topology: BoardTopology,
): boolean {
  const tokenByHex = new Map<HexId, number | null>();
  for (let i = 0; i < landHexIds.length; i += 1) {
    tokenByHex.set(landHexIds[i]!, assignedTokens[i] ?? null);
  }

  for (const hId of landHexIds) {
    const token = tokenByHex.get(hId);
    if (token !== 6 && token !== 8) {
      continue;
    }
    for (const neighbor of topology.hexNeighbors[hId] ?? []) {
      const nToken = tokenByHex.get(neighbor);
      if (nToken === 6 || nToken === 8) {
        return true;
      }
    }
  }
  return false;
}

function hasAdjacentSameNumber(
  landHexIds: readonly HexId[],
  assignedTokens: readonly (number | null)[],
  topology: BoardTopology,
): boolean {
  const tokenByHex = new Map<HexId, number | null>();
  for (let i = 0; i < landHexIds.length; i += 1) {
    tokenByHex.set(landHexIds[i]!, assignedTokens[i] ?? null);
  }

  for (const hId of landHexIds) {
    const token = tokenByHex.get(hId);
    if (token === null || token === undefined) {
      continue;
    }
    for (const neighbor of topology.hexNeighbors[hId] ?? []) {
      if (tokenByHex.get(neighbor) === token) {
        return true;
      }
    }
  }
  return false;
}

function maxVertexPips(
  landHexIds: readonly HexId[],
  assignedTokens: readonly (number | null)[],
  topology: BoardTopology,
): number {
  const tokenByHex = new Map<HexId, number | null>();
  for (let i = 0; i < landHexIds.length; i += 1) {
    tokenByHex.set(landHexIds[i]!, assignedTokens[i] ?? null);
  }

  let maxPips = 0;
  for (const vId of topology.vertexIds) {
    let sum = 0;
    for (const hId of topology.vertexToHexes[vId] ?? []) {
      const token = tokenByHex.get(hId);
      if (token !== null && token !== undefined) {
        sum += NUMBER_PIPS[token] ?? 0;
      }
    }
    if (sum > maxPips) {
      maxPips = sum;
    }
  }
  return maxPips;
}

/**
 * Walks the outer boundary loop of a connected land patch so ports are placed
 * evenly spaced around the perimeter coastline.
 */
function getOrderedCoastalEdges(topology: BoardTopology): EdgeId[] {
  const coastalSet = new Set<EdgeId>();
  for (const eId of topology.edgeIds) {
    if ((topology.edgeToHexes[eId]?.length ?? 0) === 1) {
      coastalSet.add(eId);
    }
  }

  const coastalEdges = [...coastalSet];
  if (coastalEdges.length === 0) {
    return [];
  }

  const adjByVertex = new Map<VertexId, EdgeId[]>();
  for (const eId of coastalEdges) {
    const [vA, vB] = topology.edgeToVertices[eId]!;
    if (!adjByVertex.has(vA)) {
      adjByVertex.set(vA, []);
    }
    if (!adjByVertex.has(vB)) {
      adjByVertex.set(vB, []);
    }
    adjByVertex.get(vA)!.push(eId);
    adjByVertex.get(vB)!.push(eId);
  }

  const ordered: EdgeId[] = [];
  const visited = new Set<EdgeId>();
  let currentEdge: EdgeId = coastalEdges[0]!;
  let currentVertex: VertexId = topology.edgeToVertices[currentEdge]![1];

  while (!visited.has(currentEdge)) {
    visited.add(currentEdge);
    ordered.push(currentEdge);
    const candidates = adjByVertex.get(currentVertex) ?? [];
    const nextEdge = candidates.find((e) => !visited.has(e));
    if (!nextEdge) {
      break;
    }
    const [vA, vB] = topology.edgeToVertices[nextEdge]!;
    currentVertex = vA === currentVertex ? vB : vA;
    currentEdge = nextEdge;
  }

  return ordered;
}

function buildPorts(
  landTopology: BoardTopology,
  seaCoords: readonly { q: number; r: number }[],
  portKinds: readonly PortKind[],
): BoardPort[] {
  const seaEdgeToHexId = new Map<EdgeId, HexId>();
  for (const sCoord of seaCoords) {
    const sId = hexId(sCoord);
    for (const eId of getHexEdges(sCoord)) {
      seaEdgeToHexId.set(eId, sId);
    }
  }

  const orderedCoast = getOrderedCoastalEdges(landTopology);
  if (orderedCoast.length === 0) {
    return [];
  }

  const ports: BoardPort[] = [];
  for (let i = 0; i < portKinds.length; i += 1) {
    const edgeIdx = Math.floor((i * orderedCoast.length) / portKinds.length);
    const edgeId = orderedCoast[edgeIdx]!;
    const landHexId = landTopology.edgeToHexes[edgeId]![0]!;
    const seaHexId = seaEdgeToHexId.get(edgeId)!;
    const vertices = landTopology.edgeToVertices[edgeId]!;

    ports.push({
      id: `port-${i}`,
      edgeId,
      seaHexId,
      landHexId,
      vertices,
      kind: portKinds[i]!,
    });
  }
  return ports;
}

/**
 * Deterministically generates a complete board (land hexes, perimeter sea hexes,
 * number tokens, coastal ports, and initial robber position) for 3-4p or 5-6p.
 */
export function generateBoard(options: GenerateBoardOptions): BoardState {
  const spec = BOARD_LAYOUTS[options.layoutId];
  const landTopology = buildBoardTopology(spec.landCoords);
  const seaCoords = getPerimeterSeaCoords(spec.landCoords);
  const rng = createSeededRng(options.seed);

  let chosenTerrains: TerrainType[] = [...spec.fixedTerrains];
  let chosenTokens: (number | null)[] = assignSpiralTokens(
    chosenTerrains,
    spec.numberTokens,
  );
  let chosenPorts: PortKind[] = [...spec.ports];

  if (options.mode === "classic_random") {
    chosenPorts = shuffleWithRng(spec.ports, rng);
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const candidateTerrains = shuffleWithRng(spec.fixedTerrains, rng);
      const candidateTokens = assignSpiralTokens(
        candidateTerrains,
        spec.numberTokens,
      );
      chosenTerrains = candidateTerrains;
      chosenTokens = candidateTokens;
      if (
        !hasAdjacentRedNumbers(
          landTopology.hexIds,
          candidateTokens,
          landTopology,
        )
      ) {
        break;
      }
    }
  } else if (options.mode === "balanced_random") {
    chosenPorts = shuffleWithRng(spec.ports, rng);
    let fallbackTerrains: TerrainType[] | null = null;
    let fallbackTokens: (number | null)[] | null = null;

    for (let attempt = 0; attempt < 400; attempt += 1) {
      const candidateTerrains = shuffleWithRng(spec.fixedTerrains, rng);
      const shuffledNumbers = shuffleWithRng(spec.numberTokens, rng);
      const candidateTokens = assignSpiralTokens(
        candidateTerrains,
        shuffledNumbers,
      );

      if (
        hasAdjacentRedNumbers(
          landTopology.hexIds,
          candidateTokens,
          landTopology,
        )
      ) {
        continue;
      }

      if (!fallbackTerrains) {
        fallbackTerrains = candidateTerrains;
        fallbackTokens = candidateTokens;
      }

      const sameNumAdjacent = hasAdjacentSameNumber(
        landTopology.hexIds,
        candidateTokens,
        landTopology,
      );
      const pips = maxVertexPips(
        landTopology.hexIds,
        candidateTokens,
        landTopology,
      );

      const pipTarget = attempt < 220 ? 13 : 14;
      const allowSameNum = attempt >= 220;
      if (pips <= pipTarget && (allowSameNum || !sameNumAdjacent)) {
        chosenTerrains = candidateTerrains;
        chosenTokens = candidateTokens;
        fallbackTerrains = candidateTerrains;
        fallbackTokens = candidateTokens;
        break;
      }
    }

    if (fallbackTerrains && fallbackTokens) {
      chosenTerrains = fallbackTerrains;
      chosenTokens = fallbackTokens;
    }
  }

  const landHexes: BoardHex[] = spec.landCoords.map((coord, idx) => ({
    id: hexId(coord),
    coord: { q: coord.q, r: coord.r },
    terrain: chosenTerrains[idx]!,
    numberToken: chosenTokens[idx] ?? null,
    visibility: "public",
  }));

  const seaHexes: BoardHex[] = seaCoords.map((coord) => ({
    id: hexId(coord),
    coord: { q: coord.q, r: coord.r },
    terrain: "sea",
    numberToken: null,
    visibility: "public",
  }));

  const robberHex = landHexes.find((h) => h.terrain === "desert") ?? null;
  const ports = buildPorts(landTopology, seaCoords, chosenPorts);

  return {
    layoutId: options.layoutId,
    seed: options.seed,
    generationMode: options.mode,
    hexes: [...landHexes, ...seaHexes],
    ports,
    robberHexId: robberHex?.id ?? null,
  };
}
