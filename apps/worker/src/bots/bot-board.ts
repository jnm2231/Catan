import {
  NUMBER_PIPS,
  RESOURCE_TYPES,
  TERRAIN_TO_RESOURCE,
  createEmptyResourceHand,
  type BoardHex,
  type PlayerView,
  type ResourceHand,
  type ResourceType,
} from "@catan/engine";
import { buildBoardTopology, type EdgeId, type VertexId } from "@catan/geometry";

export type BotObservation = Omit<PlayerView, "board" | "events"> & {
  readonly board: Pick<PlayerView["board"], "hexes" | "ports" | "robberHexId" | "pirateHexId">;
  readonly actionsSinceRoll: number;
  readonly madeOffer: boolean;
};

/** Copy the player projection without the board seed or event payloads. */
export function observeBot(view: PlayerView): BotObservation {
  const { board, events, ...visible } = view;
  const rolled = events.map((event) => event.type).lastIndexOf("DICE_ROLLED");
  const ownEvents = events.slice(rolled + 1).filter(
    (event) => event.playerId === view.viewerPlayerId,
  );
  return {
    ...visible,
    board: {
      hexes: board.hexes.filter((hex) => hex.visibility === "public"),
      ports: board.ports,
      robberHexId: board.robberHexId,
      ...(board.pirateHexId !== undefined ? { pirateHexId:board.pirateHexId } : {}),
    },
    actionsSinceRoll: ownEvents.length,
    madeOffer: ownEvents.some((event) => event.type === "TRADE_PROPOSED"),
  };
}

export function pips(hex: BoardHex): number {
  return hex.numberToken === null ? 0 : NUMBER_PIPS[hex.numberToken] ?? 0;
}

export interface ExpansionRoute {
  readonly vertex: VertexId;
  readonly edges: readonly EdgeId[];
}

/** Public board analysis. It does not authorize a build. */
export function analyzeBoard(view: BotObservation) {
  const land = view.board.hexes.filter((hex) => hex.terrain !== "sea");
  const topology = buildBoardTopology(land.map((hex) => hex.coord));
  const hexes = new Map(land.map((hex) => [hex.id, hex]));

  const adjacentHexes = (vertex: VertexId) =>
    (topology.vertexToHexes[vertex] ?? []).flatMap((id) => {
      const hex = hexes.get(id);
      return hex ? [hex] : [];
    });

  const unblockedByVertex = new Map<VertexId, ResourceHand>();
  const fullByVertex = new Map<VertexId, ResourceHand>();
  const vertexProduction = (vertex: VertexId, includeBlocked = false) => {
    const cache = includeBlocked ? fullByVertex : unblockedByVertex;
    const previous = cache.get(vertex);
    if (previous) return previous;
    const hand = createEmptyResourceHand();
    for (const hex of adjacentHexes(vertex)) {
      const resource = TERRAIN_TO_RESOURCE[hex.terrain];
      if (resource && (includeBlocked || hex.id !== view.board.robberHexId)) {
        hand[resource] += pips(hex);
      }
    }
    cache.set(vertex, hand);
    return hand;
  };

  const cachedProduction = new Map<string, ResourceHand>();
  const production = (playerId: string) => {
    const previous = cachedProduction.get(playerId);
    if (previous) return previous;
    const hand = createEmptyResourceHand();
    for (const vertex of topology.vertexIds) {
      const piece = view.vertexPieces[vertex];
      if (piece?.playerId !== playerId) continue;
      const local = vertexProduction(vertex);
      for (const resource of RESOURCE_TYPES) {
        hand[resource] += local[resource] * (piece.kind === "city" ? 2 : 1);
      }
    }
    cachedProduction.set(playerId, hand);
    return hand;
  };

  const openSite = (vertex: VertexId) =>
    !view.vertexPieces[vertex] &&
    (topology.vertexToVertices[vertex] ?? []).every((neighbor) => !view.vertexPieces[neighbor]);

  const connectedVertex = (playerId: string, vertex: VertexId): boolean => {
    const piece = view.vertexPieces[vertex];
    return piece
      ? piece.playerId === playerId
      : (topology.vertexToEdges[vertex] ?? []).some(
          (edge) => view.edgePieces[edge]?.playerId === playerId,
        );
  };

  const roadOptions = (playerId: string) => topology.edgeIds.filter((edge) =>
    !view.edgePieces[edge] && topology.edgeToVertices[edge]?.some(
      (vertex) => connectedVertex(playerId, vertex),
    ),
  );

  const routeOptions = (playerId: string, depth = 3): ExpansionRoute[] => {
    // Multi-source search visits each vertex once. Its first route is shortest.
    const queue: ExpansionRoute[] = [];
    const visited = new Set<VertexId>();
    const routes: ExpansionRoute[] = [];
    for (const vertex of topology.vertexIds) {
      if (connectedVertex(playerId, vertex)) {
        visited.add(vertex);
        queue.push({ vertex, edges: [] });
      }
    }
    for (let index = 0; index < queue.length; index += 1) {
      const current = queue[index]!;
      if (openSite(current.vertex)) routes.push(current);
      if (current.edges.length >= depth) continue;
      for (const edge of topology.vertexToEdges[current.vertex] ?? []) {
        if (view.edgePieces[edge]) continue;
        const other = topology.edgeToVertices[edge]?.find((vertex) => vertex !== current.vertex);
        if (!other || visited.has(other) || view.vertexPieces[other]) continue;
        visited.add(other);
        queue.push({ vertex: other, edges: [...current.edges, edge] });
      }
    }
    return routes;
  };

  const siteValue = (vertex: VertexId, supply: ResourceHand, existingNumbers: ReadonlySet<number>) => {
    const expected = vertexProduction(vertex, true);
    let score = 0;
    for (const resource of RESOURCE_TYPES) {
      score += expected[resource] * (1 + 3 / (3 + supply[resource]));
    }
    const numbers = new Set(adjacentHexes(vertex).flatMap((hex) =>
      hex.numberToken === null ? [] : [hex.numberToken],
    ));
    for (const number of numbers) {
      if (!existingNumbers.has(number)) score += 1.25;
    }
    for (const port of view.board.ports) {
      if (!port.vertices.includes(vertex)) continue;
      score += port.kind === "generic"
        ? 2
        : Math.min(4, (supply[port.kind] + expected[port.kind]) * 0.44);
    }
    return score;
  };

  const productiveNumbers = (playerId: string) => new Set(topology.vertexIds
    .filter((vertex) => view.vertexPieces[vertex]?.playerId === playerId)
    .flatMap((vertex) => adjacentHexes(vertex).flatMap((hex) =>
      hex.numberToken === null ? [] : [hex.numberToken],
    )));

  const expectedCards = (playerId: string, resource: ResourceType, supply: ResourceHand) => {
    const player = view.players.find((candidate) => candidate.playerId === playerId);
    if (!player) return 0;
    const total = RESOURCE_TYPES.reduce((sum, key) => sum + supply[key] + 2, 0);
    const recent = view.lastProduction.reduce(
      (sum, item) => sum + (item.resource === resource ? item.payouts[playerId] ?? 0 : 0),
      0,
    );
    return Math.min(player.resourceCount, player.resourceCount * (supply[resource] + 2) / total + recent * 0.6);
  };

  return {
    topology, hexes, adjacentHexes, openSite, production, productiveNumbers, roadOptions, routeOptions,
    siteValue, vertexProduction, expectedCards,
  };
}

export type BotBoard = ReturnType<typeof analyzeBoard>;
