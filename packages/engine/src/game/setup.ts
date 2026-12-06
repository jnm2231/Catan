import {
  type BoardTopology,
  type EdgeId,
  type VertexId,
  buildBoardTopology,
} from "@catan/geometry";
import type { BoardState, ResourceType, TerrainType } from "../board/types.js";
import { createSeededRng } from "../core/prng.js";
import type {
  GameAction,
  GameEvent,
  GamePhase,
  GamePlayerState,
  GameState,
  PieceSupply,
  PlayerPublicSummary,
  PlayerView,
  ResourceHand,
} from "./types.js";

export const TERRAIN_TO_RESOURCE: Readonly<
  Partial<Record<TerrainType, ResourceType>>
> = {
  forest: "lumber",
  hills: "brick",
  pasture: "wool",
  fields: "grain",
  mountains: "ore",
};

const RESOURCE_LABELS_ES: Readonly<Record<ResourceType, string>> = {
  lumber: "Madera",
  brick: "Arcilla",
  wool: "Lana",
  grain: "Trigo",
  ore: "Mineral",
};

const INITIAL_SUPPLY: PieceSupply = {
  roads: 15,
  settlements: 5,
  cities: 4,
};

export function createEmptyResourceHand(): ResourceHand {
  return {
    lumber: 0,
    brick: 0,
    wool: 0,
    grain: 0,
    ore: 0,
  };
}

export function createInitialBank(layoutId: BoardState["layoutId"]): ResourceHand {
  const count = layoutId === "extended_5_6" ? 24 : 19;
  return {
    lumber: count,
    brick: count,
    wool: count,
    grain: count,
    ore: count,
  };
}

export function countResources(hand: ResourceHand): number {
  return (
    hand.lumber + hand.brick + hand.wool + hand.grain + hand.ore
  );
}

export interface InitialPlayerInput {
  readonly playerId: string;
  readonly name: string;
  readonly color: string;
  readonly seatIndex: number;
}

export interface CreateInitialGameStateOptions {
  readonly board: BoardState;
  readonly players: readonly InitialPlayerInput[];
  readonly randomTurnOrder: boolean;
  readonly seed: string;
  readonly nowIso: string;
}

function getLandTopology(board: BoardState): BoardTopology {
  const landCoords = board.hexes
    .filter((h) => h.terrain !== "sea")
    .map((h) => h.coord);
  return buildBoardTopology(landCoords);
}

/** Creates the initial authoritative GameState at the start of SETUP_FORWARD. */
export function createInitialGameState(
  options: CreateInitialGameStateOptions,
): GameState {
  const sortedBySeat = [...options.players].sort(
    (a, b) => a.seatIndex - b.seatIndex,
  );
  const turnOrder = sortedBySeat.map((p) => p.playerId);

  if (options.randomTurnOrder && turnOrder.length > 1) {
    const rng = createSeededRng(`${options.seed}:turn-order`);
    for (let i = turnOrder.length - 1; i > 0; i -= 1) {
      const j = rng.nextInt(0, i);
      const tmp = turnOrder[i]!;
      turnOrder[i] = turnOrder[j]!;
      turnOrder[j] = tmp;
    }
  }

  const playersMap: Record<string, GamePlayerState> = {};
  for (const p of sortedBySeat) {
    playersMap[p.playerId] = {
      playerId: p.playerId,
      name: p.name,
      color: p.color,
      seatIndex: p.seatIndex,
      resources: createEmptyResourceHand(),
      pieceSupply: { ...INITIAL_SUPPLY },
      victoryPoints: 0,
    };
  }

  const firstPlayerId = turnOrder[0];
  if (!firstPlayerId) {
    throw new Error("Cannot initialize a game without players.");
  }
  const firstPlayer = playersMap[firstPlayerId]!;

  const initialEvent: GameEvent = {
    id: "evt-1-start",
    revision: 1,
    type: "GAME_STARTED",
    playerId: firstPlayerId,
    message: `Partida iniciada. Comienza la colocación inicial con ${firstPlayer.name}.`,
    timestamp: options.nowIso,
  };

  return {
    version: 1,
    revision: 1,
    board: options.board,
    turnOrder,
    players: playersMap,
    bank: createInitialBank(options.board.layoutId),
    vertexPieces: {},
    edgePieces: {},
    phase: "SETUP_FORWARD",
    setupSubStep: "PLACE_SETTLEMENT",
    setupTurnIndex: 0,
    lastPlacedSettlementVertexId: null,
    activePlayerId: firstPlayerId,
    turnNumber: 0,
    events: [initialEvent],
  };
}

/** Computes legal vertex and edge targets for `playerId` during initial setup. */
export function getLegalSetupPositions(
  state: GameState,
  playerId: string,
  cachedTopology?: BoardTopology,
): { readonly legalVertices: readonly VertexId[]; readonly legalEdges: readonly EdgeId[] } {
  if (
    playerId !== state.activePlayerId ||
    (state.phase !== "SETUP_FORWARD" && state.phase !== "SETUP_REVERSE")
  ) {
    return { legalVertices: [], legalEdges: [] };
  }

  const topology = cachedTopology ?? getLandTopology(state.board);

  if (state.setupSubStep === "PLACE_SETTLEMENT") {
    const legalVertices = topology.vertexIds.filter((vId) => {
      if (state.vertexPieces[vId]) {
        return false;
      }
      const neighbors = topology.vertexToVertices[vId] ?? [];
      return neighbors.every((nId) => !state.vertexPieces[nId]);
    });
    return { legalVertices, legalEdges: [] };
  }

  if (
    state.setupSubStep === "PLACE_ROAD" &&
    state.lastPlacedSettlementVertexId
  ) {
    const incident =
      topology.vertexToEdges[state.lastPlacedSettlementVertexId] ?? [];
    const legalEdges = incident.filter((eId) => !state.edgePieces[eId]);
    return { legalVertices: [], legalEdges };
  }

  return { legalVertices: [], legalEdges: [] };
}

export type ActionRejectionCode =
  | "NOT_YOUR_TURN"
  | "INVALID_PHASE"
  | "ILLEGAL_PLACEMENT"
  | "OUT_OF_PIECES";

export type ApplyActionResult =
  | {
      readonly ok: true;
      readonly state: GameState;
      readonly newEvents: readonly GameEvent[];
    }
  | {
      readonly ok: false;
      readonly code: ActionRejectionCode;
      readonly message: string;
    };

/**
 * Pure, immutable state transition for setup actions.
 */
export function applyGameAction(
  state: GameState,
  playerId: string,
  action: GameAction,
  nowIso: string,
): ApplyActionResult {
  if (playerId !== state.activePlayerId) {
    return {
      ok: false,
      code: "NOT_YOUR_TURN",
      message: "No es tu turno.",
    };
  }

  if (state.phase !== "SETUP_FORWARD" && state.phase !== "SETUP_REVERSE") {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "La colocación inicial ya ha finalizado.",
    };
  }

  const actor = state.players[playerId];
  if (!actor) {
    return {
      ok: false,
      code: "NOT_YOUR_TURN",
      message: "Jugador no encontrado en la partida.",
    };
  }

  const topology = getLandTopology(state.board);
  const { legalVertices, legalEdges } = getLegalSetupPositions(
    state,
    playerId,
    topology,
  );
  const nextRevision = state.revision + 1;

  if (action.type === "PLACE_INITIAL_SETTLEMENT") {
    if (state.setupSubStep !== "PLACE_SETTLEMENT") {
      return {
        ok: false,
        code: "INVALID_PHASE",
        message: "Ahora debes colocar un camino junto a tu poblado.",
      };
    }
    if (actor.pieceSupply.settlements <= 0) {
      return {
        ok: false,
        code: "OUT_OF_PIECES",
        message: "No te quedan poblados disponibles.",
      };
    }
    if (!legalVertices.includes(action.vertexId)) {
      return {
        ok: false,
        code: "ILLEGAL_PLACEMENT",
        message:
          "Posición no válida: respeta la regla de distancia y elige un vértice libre.",
      };
    }

    const nextResources: ResourceHand = { ...actor.resources };
    const nextBank: ResourceHand = { ...state.bank };
    const gainedCounts: Partial<Record<ResourceType, number>> = {};

    if (state.phase === "SETUP_REVERSE") {
      const hexById = new Map(state.board.hexes.map((h) => [h.id, h]));
      for (const hId of topology.vertexToHexes[action.vertexId] ?? []) {
        const hex = hexById.get(hId);
        if (!hex) {
          continue;
        }
        const res = TERRAIN_TO_RESOURCE[hex.terrain];
        if (!res || nextBank[res] <= 0) {
          continue;
        }
        nextBank[res] -= 1;
        nextResources[res] += 1;
        gainedCounts[res] = (gainedCounts[res] ?? 0) + 1;
      }
    }

    const nextEvents: GameEvent[] = [
      {
        id: `evt-${nextRevision}-settlement`,
        revision: nextRevision,
        type: "SETTLEMENT_PLACED",
        playerId,
        message: `${actor.name} colocó un poblado inicial.`,
        timestamp: nowIso,
      },
    ];

    const gainedParts = (
      Object.entries(gainedCounts) as [ResourceType, number][]
    ).map(([res, qty]) => `${qty} ${RESOURCE_LABELS_ES[res]}`);
    if (gainedParts.length > 0) {
      nextEvents.push({
        id: `evt-${nextRevision}-resources`,
        revision: nextRevision,
        type: "INITIAL_RESOURCES_GRANTED",
        playerId,
        message: `${actor.name} recibió recursos iniciales: ${gainedParts.join(", ")}.`,
        timestamp: nowIso,
      });
    }

    const nextState: GameState = {
      ...state,
      revision: nextRevision,
      bank: nextBank,
      vertexPieces: {
        ...state.vertexPieces,
        [action.vertexId]: { kind: "settlement", playerId },
      },
      players: {
        ...state.players,
        [playerId]: {
          ...actor,
          resources: nextResources,
          pieceSupply: {
            ...actor.pieceSupply,
            settlements: actor.pieceSupply.settlements - 1,
          },
          victoryPoints: actor.victoryPoints + 1,
        },
      },
      setupSubStep: "PLACE_ROAD",
      lastPlacedSettlementVertexId: action.vertexId,
      events: [...state.events, ...nextEvents],
    };

    return { ok: true, state: nextState, newEvents: nextEvents };
  }

  // action.type === "PLACE_INITIAL_ROAD"
  if (state.setupSubStep !== "PLACE_ROAD") {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Primero debes colocar un poblado.",
    };
  }
  if (actor.pieceSupply.roads <= 0) {
    return {
      ok: false,
      code: "OUT_OF_PIECES",
      message: "No te quedan caminos disponibles.",
    };
  }
  if (!legalEdges.includes(action.edgeId)) {
    return {
      ok: false,
      code: "ILLEGAL_PLACEMENT",
      message: "El camino debe conectarse al poblado que acabas de colocar.",
    };
  }

  let nextPhase: GamePhase = state.phase;
  let nextSubStep: GameState["setupSubStep"] = "PLACE_SETTLEMENT";
  let nextTurnIndex = state.setupTurnIndex;
  let nextActivePlayerId = state.activePlayerId;
  let nextTurnNumber = state.turnNumber;

  const newEvents: GameEvent[] = [
    {
      id: `evt-${nextRevision}-road`,
      revision: nextRevision,
      type: "ROAD_PLACED",
      playerId,
      message: `${actor.name} colocó un camino inicial.`,
      timestamp: nowIso,
    },
  ];

  if (state.phase === "SETUP_FORWARD") {
    if (state.setupTurnIndex < state.turnOrder.length - 1) {
      nextTurnIndex = state.setupTurnIndex + 1;
      nextActivePlayerId = state.turnOrder[nextTurnIndex]!;
    } else {
      nextPhase = "SETUP_REVERSE";
      nextTurnIndex = state.turnOrder.length - 1;
      nextActivePlayerId = state.turnOrder[nextTurnIndex]!;
    }
  } else {
    // SETUP_REVERSE
    if (state.setupTurnIndex > 0) {
      nextTurnIndex = state.setupTurnIndex - 1;
      nextActivePlayerId = state.turnOrder[nextTurnIndex]!;
    } else {
      nextPhase = "PRE_ROLL";
      nextSubStep = null;
      nextTurnIndex = 0;
      nextActivePlayerId = state.turnOrder[0]!;
      nextTurnNumber = 1;
      const firstPlayerName = state.players[nextActivePlayerId]?.name ?? "";
      newEvents.push({
        id: `evt-${nextRevision}-setup-done`,
        revision: nextRevision,
        type: "SETUP_COMPLETED",
        playerId: nextActivePlayerId,
        message: `Colocación inicial completada. Comienza el turno 1 (${firstPlayerName}).`,
        timestamp: nowIso,
      });
    }
  }

  const nextState: GameState = {
    ...state,
    revision: nextRevision,
    edgePieces: {
      ...state.edgePieces,
      [action.edgeId]: { kind: "road", playerId },
    },
    players: {
      ...state.players,
      [playerId]: {
        ...actor,
        pieceSupply: {
          ...actor.pieceSupply,
          roads: actor.pieceSupply.roads - 1,
        },
      },
    },
    phase: nextPhase,
    setupSubStep: nextSubStep,
    setupTurnIndex: nextTurnIndex,
    lastPlacedSettlementVertexId: null,
    activePlayerId: nextActivePlayerId,
    turnNumber: nextTurnNumber,
    events: [...state.events, ...newEvents],
  };

  return { ok: true, state: nextState, newEvents };
}

/**
 * Projects authoritative GameState into a player-safe PlayerView that hides
 * other players' individual resource cards.
 */
export function projectStateForPlayer(
  state: GameState,
  viewerPlayerId: string,
): PlayerView {
  const orderedPlayers: PlayerPublicSummary[] = state.turnOrder
    .map((id) => state.players[id])
    .filter((p): p is GamePlayerState => p !== undefined)
    .map((p) => ({
      playerId: p.playerId,
      name: p.name,
      color: p.color,
      seatIndex: p.seatIndex,
      resourceCount: countResources(p.resources),
      pieceSupply: { ...p.pieceSupply },
      victoryPoints: p.victoryPoints,
    }));

  const viewer = state.players[viewerPlayerId];
  const myResources: ResourceHand = viewer
    ? { ...viewer.resources }
    : createEmptyResourceHand();

  const { legalVertices, legalEdges } = getLegalSetupPositions(
    state,
    viewerPlayerId,
  );

  return {
    revision: state.revision,
    viewerPlayerId,
    board: state.board,
    turnOrder: state.turnOrder,
    players: orderedPlayers,
    myResources,
    bank: { ...state.bank },
    vertexPieces: { ...state.vertexPieces },
    edgePieces: { ...state.edgePieces },
    phase: state.phase,
    setupSubStep: state.setupSubStep,
    activePlayerId: state.activePlayerId,
    turnNumber: state.turnNumber,
    legalVertices,
    legalEdges,
    events: [...state.events],
  };
}
