import { getHexVertices } from "@catan/geometry";
import type { BoardTopology, EdgeId, VertexId } from "@catan/geometry";
import type { GameEvent, GamePlayerState, GameState } from "./types.js";

const MAX_EVENTS_LOG = 80;

export interface PlayerVictoryBreakdown {
  readonly islandPoints: number;
  readonly settlements: number;
  readonly cities: number;
  readonly longestRoad: number;
  readonly largestArmy: number;
  readonly secretVpCards: number;
  readonly publicVictoryPoints: number;
  readonly totalVictoryPoints: number;
}

function appendCappedEvents(
  existing: readonly GameEvent[],
  added: readonly GameEvent[],
): readonly GameEvent[] {
  const merged = [...existing, ...added];
  if (merged.length <= MAX_EVENTS_LOG) {
    return merged;
  }
  return merged.slice(merged.length - MAX_EVENTS_LOG);
}

/**
 * Exact longest continuous road length for `playerId`, respecting cycles,
 * branches, and interruption by opponent settlements or cities.
 */
export function computeLongestRoadLength(
  state: Pick<GameState, "edgePieces" | "vertexPieces">,
  playerId: string,
  topology: BoardTopology,
): number {
  const playerEdges: EdgeId[] = [];
  const adj = new Map<VertexId, { edgeId: EdgeId; nextVertex: VertexId }[]>();

  for (const [eIdRaw, piece] of Object.entries(state.edgePieces)) {
    if (piece.playerId !== playerId) {
      continue;
    }
    const eId = eIdRaw as EdgeId;
    const verts = topology.edgeToVertices[eId];
    if (!verts) {
      continue;
    }
    playerEdges.push(eId);
    const [vA, vB] = verts;
    const listA = adj.get(vA) ?? [];
    listA.push({ edgeId: eId, nextVertex: vB });
    adj.set(vA, listA);

    const listB = adj.get(vB) ?? [];
    listB.push({ edgeId: eId, nextVertex: vA });
    adj.set(vB, listB);
  }

  if (playerEdges.length === 0) {
    return 0;
  }

  const visited = new Set<EdgeId>();

  const dfsFrom = (vId: VertexId, previous: EdgeId): number => {
    const blocker = state.vertexPieces[vId];
    if (blocker && blocker.playerId !== playerId) {
      return 0;
    }
    let best = 0;
    for (const step of adj.get(vId) ?? []) {
      if (!blocker && state.edgePieces[previous]!.kind !== state.edgePieces[step.edgeId]!.kind) continue;
      if (visited.has(step.edgeId)) {
        continue;
      }
      visited.add(step.edgeId);
      const len = 1 + dfsFrom(step.nextVertex, step.edgeId);
      if (len > best) {
        best = len;
      }
      visited.delete(step.edgeId);
    }
    return best;
  };

  let longest = 0;
  for (const [startVertex, steps] of adj.entries()) {
    for (const step of steps) {
      visited.add(step.edgeId);
      const len = 1 + dfsFrom(step.nextVertex, step.edgeId);
      if (len > longest) {
        longest = len;
      }
      visited.delete(step.edgeId);
    }
    void startVertex;
  }

  return longest;
}

export function claimedIslands(state: GameState, playerId: string): Set<number> {
  const claimed = new Set<number>();
  for (const tile of state.board.hexes) {
    if (tile.island && getHexVertices(tile.coord).some(v => state.vertexPieces[v]?.playerId === playerId)) {
      claimed.add(tile.island);
    }
  }
  return claimed;
}

/**
 * Counts settlement, city, award, and secret VP card points for a player.
 */
export function computePlayerVictoryBreakdown(
  state: GameState,
  playerId: string,
): PlayerVictoryBreakdown {
  let settlements = 0;
  let cities = 0;
  for (const piece of Object.values(state.vertexPieces)) {
    if (piece.playerId !== playerId) {
      continue;
    }
    if (piece.kind === "city") {
      cities += 1;
    } else {
      settlements += 1;
    }
  }

  const longestRoad = state.longestRoadHolderId === playerId ? 2 : 0;
  const largestArmy = state.largestArmyHolderId === playerId ? 2 : 0;
  const player = state.players[playerId];
  const secretVpCards = player
    ? player.devCards.filter((c) => c.kind === "victory_point").length
    : 0;

  const islandPoints = 2 * claimedIslands(state, playerId).size;
  const publicVictoryPoints =
    islandPoints + settlements + cities * 2 + longestRoad + largestArmy;
  const totalVictoryPoints = publicVictoryPoints + secretVpCards;

  return {
    islandPoints,
    settlements,
    cities,
    longestRoad,
    largestArmy,
    secretVpCards,
    publicVictoryPoints,
    totalVictoryPoints,
  };
}

/**
 * Keeps `player.victoryPoints` aligned with public VP while playing.
 */
export function syncPublicVictoryPoints(state: GameState): GameState {
  const updatedPlayers: Record<string, GamePlayerState> = {};
  for (const [pId, player] of Object.entries(state.players)) {
    const { publicVictoryPoints } = computePlayerVictoryBreakdown(state, pId);
    updatedPlayers[pId] = {
      ...player,
      victoryPoints: publicVictoryPoints,
    };
  }
  return {
    ...state,
    players: updatedPlayers,
  };
}

/**
 * Recomputes Longest Road holder across all players (min length 5, strict overtake,
 * tie-preserving unless current holder was cut below top length).
 */
export function recalculateLongestRoad(
  state: GameState,
  topology: BoardTopology,
  nowIso: string,
  revisionForEvent: number,
): GameState {
  const lengths: Record<string, number> = {};
  let maxLen = 0;
  for (const pId of state.turnOrder) {
    const len = computeLongestRoadLength(state, pId, topology);
    lengths[pId] = len;
    if (len > maxLen) {
      maxLen = len;
    }
  }

  let nextHolderId: string | null = null;
  let nextLength = 0;

  if (maxLen >= 5) {
    const leaders = state.turnOrder.filter((pId) => lengths[pId] === maxLen);
    if (
      state.longestRoadHolderId &&
      leaders.includes(state.longestRoadHolderId)
    ) {
      nextHolderId = state.longestRoadHolderId;
      nextLength = maxLen;
    } else if (leaders.length === 1) {
      nextHolderId = leaders[0]!;
      nextLength = maxLen;
    }
  }

  const eventsToAdd: GameEvent[] = [];
  if (nextHolderId !== state.longestRoadHolderId) {
    if (nextHolderId) {
      const holderName = state.players[nextHolderId]?.name ?? "Jugador";
      eventsToAdd.push({
        id: `evt-${revisionForEvent}-longest-road`,
        revision: revisionForEvent,
        type: "LONGEST_ROAD_CHANGED",
        playerId: nextHolderId,
        message: `${holderName} obtiene la Gran Ruta Comercial (+2 PV, longitud ${nextLength}).`,
        timestamp: nowIso,
      });
    } else if (state.longestRoadHolderId) {
      eventsToAdd.push({
        id: `evt-${revisionForEvent}-longest-road-lost`,
        revision: revisionForEvent,
        type: "LONGEST_ROAD_CHANGED",
        playerId: null,
        message: "La Gran Ruta Comercial queda vacante tras un corte o empate.",
        timestamp: nowIso,
      });
    }
  }

  const nextState: GameState = {
    ...state,
    longestRoadHolderId: nextHolderId,
    longestRoadLength: nextLength,
    events:
      eventsToAdd.length > 0
        ? appendCappedEvents(state.events, eventsToAdd)
        : state.events,
  };
  return syncPublicVictoryPoints(nextState);
}

/**
 * Recomputes Largest Army holder when `actorPlayerId` plays a knight
 * (minimum 3 knights, strict overtake required to steal the card).
 */
export function recalculateLargestArmy(
  state: GameState,
  actorPlayerId: string,
  nowIso: string,
  revisionForEvent: number,
): GameState {
  const actor = state.players[actorPlayerId];
  if (!actor || actor.knightsPlayed < 3) {
    return syncPublicVictoryPoints(state);
  }

  let nextHolderId = state.largestArmyHolderId;
  let nextSize = state.largestArmySize;
  const eventsToAdd: GameEvent[] = [];

  if (nextHolderId === actorPlayerId) {
    nextSize = actor.knightsPlayed;
  } else if (nextHolderId === null || actor.knightsPlayed > nextSize) {
    nextHolderId = actorPlayerId;
    nextSize = actor.knightsPlayed;
    eventsToAdd.push({
      id: `evt-${revisionForEvent}-largest-army`,
      revision: revisionForEvent,
      type: "LARGEST_ARMY_CHANGED",
      playerId: actorPlayerId,
      message: `${actor.name} obtiene el Gran Ejército (+2 PV, ${nextSize} caballeros).`,
      timestamp: nowIso,
    });
  }

  const nextState: GameState = {
    ...state,
    largestArmyHolderId: nextHolderId,
    largestArmySize: nextSize,
    events:
      eventsToAdd.length > 0
        ? appendCappedEvents(state.events, eventsToAdd)
        : state.events,
  };
  return syncPublicVictoryPoints(nextState);
}

/**
 * Official Catan rule: only the active player can win, counting public VP + secret VP cards.
 */
export function evaluateActivePlayerVictory(
  state: GameState,
  nowIso: string,
  revisionForEvent: number,
): GameState {
  const synced = syncPublicVictoryPoints(state);
  const activePlayer = synced.players[synced.activePlayerId];
  if (!activePlayer) {
    return synced;
  }

  const breakdown = computePlayerVictoryBreakdown(synced, synced.activePlayerId);
  if (breakdown.totalVictoryPoints < synced.victoryPointsToWin) {
    return synced;
  }

  const wonEvent: GameEvent = {
    id: `evt-${revisionForEvent}-won`,
    revision: revisionForEvent,
    type: "GAME_WON",
    playerId: synced.activePlayerId,
    message: `¡${activePlayer.name} alcanza ${breakdown.totalVictoryPoints} PV y gana la partida!`,
    timestamp: nowIso,
  };

  return {
    ...synced,
    phase: "FINISHED",
    winnerPlayerId: synced.activePlayerId,
    activeTradeOffer: null,
    pendingDiscards: {},
    robberVictimIds: [],
    robberReturnPhase: null,
    freeRoadsRemaining: 0,
    events: appendCappedEvents(synced.events, [wonEvent]),
  };
}
