import {
  type BoardTopology,
  type EdgeId,
  type VertexId,
} from "@catan/geometry";
import {
  claimedIslands,
  evaluateActivePlayerVictory,
  recalculateLongestRoad,
} from "./awards.js";
import {
  BUILDING_COSTS,
  addResources,
  hasResources,
  subtractResources,
} from "./costs.js";
import type {
  GameAction,
  GameEvent,
  GamePlayerState,
  GameState,
} from "./types.js";

const MAX_EVENTS_LOG = 80;
const NO_BUILD_COST = { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 };

export interface LegalBuildPositions {
  readonly legalRoadEdges: readonly EdgeId[];
  readonly legalSettlementVertices: readonly VertexId[];
  readonly legalCityVertices: readonly VertexId[];
}

export type BuildAction = Extract<
  GameAction,
  { type: "BUILD_ROAD" | "BUILD_SETTLEMENT" | "BUILD_CITY" }
>;

export type BuildRejectionCode =
  | "INVALID_PHASE"
  | "OUT_OF_PIECES"
  | "INSUFFICIENT_RESOURCES"
  | "ILLEGAL_PLACEMENT";

export type BuildActionResult =
  | {
      readonly ok: true;
      readonly state: GameState;
      readonly newEvents: readonly GameEvent[];
    }
  | {
      readonly ok: false;
      readonly code: BuildRejectionCode;
      readonly message: string;
    };

import { compileRules, SHIP_COST, shipSites } from "./navigation.js";

/**
 * Computes legal road, settlement, and city build positions for `playerId`
 * during the MAIN turn phase (independent of current hand/supply).
 */
export function getLegalBuildPositions(
  state: GameState,
  playerId: string,
  cachedTopology?: BoardTopology,
): LegalBuildPositions {
  if (state.phase !== "MAIN" || state.activePlayerId !== playerId) {
    return {
      legalRoadEdges: [],
      legalSettlementVertices: [],
      legalCityVertices: [],
    };
  }

  const { topology, land } = compileRules(state.board, cachedTopology);

  const legalRoadEdges: EdgeId[] = [];
  for (const eId of topology.edgeIds) {
    if (state.edgePieces[eId] || !topology.edgeToHexes[eId]!.some(h => land.has(h))) {
      continue;
    }
    const endpoints = topology.edgeToVertices[eId];
    if (!endpoints) {
      continue;
    }
    const connects = endpoints.some((vId) => {
      const vPiece = state.vertexPieces[vId];
      if (vPiece) {
        return vPiece.playerId === playerId;
      }
      // Unoccupied vertex allows continuing through own roads
      const incidentEdges = topology.vertexToEdges[vId] ?? [];
      return incidentEdges.some(
        (adjEdgeId) =>
          adjEdgeId !== eId && state.edgePieces[adjEdgeId]?.kind === "road" && state.edgePieces[adjEdgeId]?.playerId === playerId,
      );
    });
    if (connects) {
      legalRoadEdges.push(eId);
    }
  }

  const legalSettlementVertices: VertexId[] = [];
  const legalCityVertices: VertexId[] = [];
  for (const vId of topology.vertexIds) {
    if (!topology.vertexToHexes[vId]!.some(h => land.has(h))) continue;
    const piece = state.vertexPieces[vId];
    if (piece) {
      if (piece.playerId === playerId && piece.kind === "settlement") {
        legalCityVertices.push(vId);
      }
      continue;
    }

    const neighbors = topology.vertexToVertices[vId] ?? [];
    if (neighbors.some((nId) => Boolean(state.vertexPieces[nId]))) {
      continue;
    }

    const incidentEdges = topology.vertexToEdges[vId] ?? [];
    if (incidentEdges.some((eId) => state.edgePieces[eId]?.playerId === playerId)) {
      legalSettlementVertices.push(vId);
    }
  }

  return {
    legalRoadEdges,
    legalSettlementVertices,
    legalCityVertices,
  };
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

/** Applies BUILD_ROAD, BUILD_SETTLEMENT, or BUILD_CITY during MAIN phase. */
export function applyBuildAction(
  state: GameState,
  playerId: string,
  action: BuildAction,
  nowIso: string,
  topology: BoardTopology,
  freeBuild = false,
): BuildActionResult {
  if (state.phase !== "MAIN") {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Solo puedes construir durante la fase principal tras tirar los dados.",
    };
  }

  const actor = state.players[playerId];
  if (!actor) {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Jugador no encontrado en la partida.",
    };
  }

  const nextRevision = state.revision + 1;
  const positions = getLegalBuildPositions(state, playerId, topology);

  if (action.type === "BUILD_ROAD") {
    if (!action.ship && actor.pieceSupply.roads <= 0) {
      return {
        ok: false,
        code: "OUT_OF_PIECES",
        message: "No te quedan caminos disponibles en tu reserva.",
      };
    }
    const cost = freeBuild ? NO_BUILD_COST : action.ship ? SHIP_COST : BUILDING_COSTS.road;
    if (!hasResources(actor.resources, cost)) {
      return {
        ok: false,
        code: "INSUFFICIENT_RESOURCES",
        message: action.ship ? "Necesitas madera y lana." : "Te faltan recursos para construir un camino (1 Madera, 1 Arcilla).",
      };
    }
    if (!(action.ship ? shipSites(state,playerId,topology) : positions.legalRoadEdges).includes(action.edgeId)) {
      return {
        ok: false,
        code: "ILLEGAL_PLACEMENT",
        message: action.ship ? "Elige una arista de mar libre conectada a tu flota o a un edificio propio." :
          "Posición no válida: el camino debe conectarse a tu red sin atravesar poblados rivales.",
      };
    }

    const updatedPlayer: GamePlayerState = {
      ...actor,
      resources: subtractResources(actor.resources, cost),
      pieceSupply: {
        ...actor.pieceSupply,
        roads: actor.pieceSupply.roads - (action.ship ? 0 : 1),
      },
    };
    const keepOffer =
      state.activeTradeOffer !== null &&
      hasResources(updatedPlayer.resources, state.activeTradeOffer.offering);
    const buildEvent: GameEvent = {
      id: `evt-${nextRevision}-road-built`,
      revision: nextRevision,
      type: "ROAD_PLACED",
      playerId,
      message: action.ship ? actor.name + " construyó un barco." : `${actor.name} construyó un camino.`,
      timestamp: nowIso,
    };

    const nextState: GameState = {
      ...state,
      revision: nextRevision,
      bank: addResources(state.bank, cost),
      edgePieces: {
        ...state.edgePieces,
        [action.edgeId]: action.ship ? { kind: "ship", playerId, builtTurn: state.turnNumber } : { kind: "road", playerId },
      },
      players: {
        ...state.players,
        [playerId]: updatedPlayer,
      },
      activeTradeOffer: keepOffer ? state.activeTradeOffer : null,
      events: appendCappedEvents(state.events, [buildEvent]),
    };
    const afterAward = recalculateLongestRoad(
      nextState,
      topology,
      nowIso,
      nextRevision,
    );
    const finalState = evaluateActivePlayerVictory(
      afterAward,
      nowIso,
      nextRevision,
    );
    return { ok: true, state: finalState, newEvents: [buildEvent] };
  }

  if (action.type === "BUILD_SETTLEMENT") {
    if (actor.pieceSupply.settlements <= 0) {
      return {
        ok: false,
        code: "OUT_OF_PIECES",
        message: "No te quedan poblados disponibles en tu reserva.",
      };
    }
    const cost = freeBuild ? NO_BUILD_COST : BUILDING_COSTS.settlement;
    if (!hasResources(actor.resources, cost)) {
      return {
        ok: false,
        code: "INSUFFICIENT_RESOURCES",
        message:
          "Te faltan recursos para construir un poblado (1 Madera, 1 Arcilla, 1 Lana, 1 Trigo).",
      };
    }
    if (!positions.legalSettlementVertices.includes(action.vertexId)) {
      return {
        ok: false,
        code: "ILLEGAL_PLACEMENT",
        message:
          "Posición no válida: el poblado debe conectarse a tu red y respetar la regla de distancia.",
      };
    }

    const updatedPlayer: GamePlayerState = {
      ...actor,
      resources: subtractResources(actor.resources, cost),
      pieceSupply: {
        ...actor.pieceSupply,
        settlements: actor.pieceSupply.settlements - 1,
      },
    };
    const keepOffer =
      state.activeTradeOffer !== null &&
      hasResources(updatedPlayer.resources, state.activeTradeOffer.offering);

    const island = state.board.hexes.find(tile =>
      tile.island && topology.vertexToHexes[action.vertexId]!.includes(tile.id))?.island;
    const firstArrival = island && !claimedIslands(state, playerId).has(island);
    const buildEvent: GameEvent = {
      id: `evt-${nextRevision}-settlement-built`,
      revision: nextRevision,
      type: "SETTLEMENT_PLACED",
      playerId,
      message: firstArrival ? actor.name + " fundó su primer poblado en la isla y ganó 2 PV adicionales."
        : `${actor.name} construyó un poblado.`,
      timestamp: nowIso,
    };

    const nextState: GameState = {
      ...state,
      revision: nextRevision,
      bank: addResources(state.bank, cost),
      vertexPieces: {
        ...state.vertexPieces,
        [action.vertexId]: { kind: "settlement", playerId },
      },
      players: {
        ...state.players,
        [playerId]: updatedPlayer,
      },
      activeTradeOffer: keepOffer ? state.activeTradeOffer : null,
      events: appendCappedEvents(state.events, [buildEvent]),
    };
    const afterAward = recalculateLongestRoad(
      nextState,
      topology,
      nowIso,
      nextRevision,
    );
    const finalState = evaluateActivePlayerVictory(
      afterAward,
      nowIso,
      nextRevision,
    );
    return { ok: true, state: finalState, newEvents: finalState.events.slice(state.events.length) };
  }

  // BUILD_CITY
  if (actor.pieceSupply.cities <= 0) {
    return {
      ok: false,
      code: "OUT_OF_PIECES",
      message: "No te quedan ciudades disponibles en tu reserva.",
    };
  }
  const cost = freeBuild ? NO_BUILD_COST : BUILDING_COSTS.city;
  if (!hasResources(actor.resources, cost)) {
    return {
      ok: false,
      code: "INSUFFICIENT_RESOURCES",
      message:
        "Te faltan recursos para ampliar a ciudad (2 Trigo, 3 Piedra).",
    };
  }
  if (!positions.legalCityVertices.includes(action.vertexId)) {
    return {
      ok: false,
      code: "ILLEGAL_PLACEMENT",
      message: "Solo puedes ampliar a ciudad uno de tus propios poblados.",
    };
  }

  const updatedPlayer: GamePlayerState = {
    ...actor,
    resources: subtractResources(actor.resources, cost),
    pieceSupply: {
      ...actor.pieceSupply,
      settlements: actor.pieceSupply.settlements + 1,
      cities: actor.pieceSupply.cities - 1,
    },
  };
  const keepOffer =
    state.activeTradeOffer !== null &&
    hasResources(updatedPlayer.resources, state.activeTradeOffer.offering);

  const buildEvent: GameEvent = {
    id: `evt-${nextRevision}-city-built`,
    revision: nextRevision,
    type: "CITY_BUILT",
    playerId,
    message: `${actor.name} amplió un poblado a ciudad.`,
    timestamp: nowIso,
  };

  const nextState: GameState = {
    ...state,
    revision: nextRevision,
    bank: addResources(state.bank, cost),
    vertexPieces: {
      ...state.vertexPieces,
      [action.vertexId]: { kind: "city", playerId },
    },
    players: {
      ...state.players,
      [playerId]: updatedPlayer,
    },
    activeTradeOffer: keepOffer ? state.activeTradeOffer : null,
    events: appendCappedEvents(state.events, [buildEvent]),
  };
  const finalState = evaluateActivePlayerVictory(
    nextState,
    nowIso,
    nextRevision,
  );
  return { ok: true, state: finalState, newEvents: finalState.events.slice(state.events.length) };
}
