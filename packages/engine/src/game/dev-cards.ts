import { shipSites, shipStock } from "./navigation.js";
import { RESOURCE_LABELS_ES } from "./resources.js";
import type { BoardTopology } from "@catan/geometry";
import type { DeterministicRng } from "../core/prng.js";
import {
  evaluateActivePlayerVictory,
  recalculateLargestArmy,
  recalculateLongestRoad,
} from "./awards.js";
import { getLegalBuildPositions } from "./building.js";
import {
  DEV_CARD_COST,
  addResources,
  hasResources,
  subtractResources,
} from "./costs.js";
import type {
  DevCardType,
  GameAction,
  GameEvent,
  GamePlayerState,
  GameState,
  PlayerDevCard,
  ResourceHand,
} from "./types.js";

const MAX_EVENTS_LOG = 80;

export type DevCardAction = Extract<
  GameAction,
  {
    type:
      | "BUY_DEV_CARD"
      | "PLAY_KNIGHT"
      | "PLAY_ROAD_BUILDING"
      | "PLACE_FREE_ROAD"
      | "PLAY_YEAR_OF_PLENTY"
      | "PLAY_MONOPOLY";
  }
>;

export type DevCardRejectionCode =
  | "NOT_YOUR_TURN"
  | "INVALID_PHASE"
  | "INSUFFICIENT_RESOURCES"
  | "ILLEGAL_PLACEMENT"
  | "OUT_OF_PIECES"
  | "BANK_EMPTY"
  | "DEV_CARD_RULE";

export type DevCardActionResult =
  | {
      readonly ok: true;
      readonly state: GameState;
      readonly newEvents: readonly GameEvent[];
    }
  | {
      readonly ok: false;
      readonly code: DevCardRejectionCode;
      readonly message: string;
    };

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
 * Shuffles the base deck using a private source supplied by the server.
 * (14 Knight, 5 Victory Point, 2 Road Building, 2 Year of Plenty, 2 Monopoly)
 */
export function createShuffledDevCardDeck(rng: DeterministicRng): readonly DevCardType[] {
  const deck: DevCardType[] = [
    ...Array<DevCardType>(14).fill("knight"),
    ...Array<DevCardType>(5).fill("victory_point"),
    ...Array<DevCardType>(2).fill("road_building"),
    ...Array<DevCardType>(2).fill("year_of_plenty"),
    ...Array<DevCardType>(2).fill("monopoly"),
  ];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(0, i);
    const tmp = deck[i]!;
    deck[i] = deck[j]!;
    deck[j] = tmp;
  }
  return deck;
}

function findPlayableDevCard(
  cards: readonly PlayerDevCard[],
  kind: Exclude<DevCardType, "victory_point">,
  currentTurn: number,
): PlayerDevCard | undefined {
  return cards.find((c) => c.kind === kind && c.boughtTurn < currentTurn);
}

function removeDevCardById(
  cards: readonly PlayerDevCard[],
  id: string,
): readonly PlayerDevCard[] {
  return cards.filter((c) => c.id !== id);
}

export function applyDevCardAction(
  state: GameState,
  playerId: string,
  action: DevCardAction,
  nowIso: string,
  topology: BoardTopology,
): DevCardActionResult {
  if (playerId !== state.activePlayerId) {
    return {
      ok: false,
      code: "NOT_YOUR_TURN",
      message: "Solo el jugador activo puede comprar o jugar cartas de desarrollo.",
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

  const nextRevision = state.revision + 1;

  if (action.type === "BUY_DEV_CARD") {
    if (state.phase !== "MAIN") {
      return {
        ok: false,
        code: "INVALID_PHASE",
        message: "Solo puedes comprar cartas de desarrollo en la fase principal.",
      };
    }
    if (state.devCardDeck.length === 0) {
      return {
        ok: false,
        code: "BANK_EMPTY",
        message: "No quedan cartas de desarrollo en el mazo.",
      };
    }
    if (!hasResources(actor.resources, DEV_CARD_COST)) {
      return {
        ok: false,
        code: "INSUFFICIENT_RESOURCES",
        message:
          "Necesitas 1 Lana, 1 Trigo y 1 Piedra para comprar una carta de desarrollo.",
      };
    }

    const [drawnKind, ...remainingDeck] = state.devCardDeck;
    const newCard: PlayerDevCard = {
      id: `dev-${nextRevision}`,
      kind: drawnKind!,
      boughtTurn: state.turnNumber,
    };
    const nextResources = subtractResources(actor.resources, DEV_CARD_COST);
    const keepOffer =
      state.activeTradeOffer !== null &&
      hasResources(nextResources, state.activeTradeOffer.offering);

    const buyEvent: GameEvent = {
      id: `evt-${nextRevision}-buy-dev`,
      revision: nextRevision,
      type: "DEV_CARD_BOUGHT",
      playerId,
      message: `${actor.name} compró una carta de desarrollo.`,
      timestamp: nowIso,
    };

    const updatedPlayer: GamePlayerState = {
      ...actor,
      resources: nextResources,
      devCards: [...actor.devCards, newCard],
    };

    const intermediate: GameState = {
      ...state,
      revision: nextRevision,
      bank: addResources(state.bank, DEV_CARD_COST),
      devCardDeck: remainingDeck,
      players: {
        ...state.players,
        [playerId]: updatedPlayer,
      },
      activeTradeOffer: keepOffer ? state.activeTradeOffer : null,
      events: appendCappedEvents(state.events, [buyEvent]),
    };

    const finalState = evaluateActivePlayerVictory(
      intermediate,
      nowIso,
      nextRevision,
    );
    return { ok: true, state: finalState, newEvents: [buyEvent] };
  }

  if (action.type === "PLACE_FREE_ROAD") {
    if (state.phase !== "ROAD_BUILDING" || state.freeRoadsRemaining <= 0) {
      return {
        ok: false,
        code: "INVALID_PHASE",
        message: "No tienes carreteras gratuitas pendientes de colocar.",
      };
    }
    if (!action.ship && actor.pieceSupply.roads <= 0) {
      return {
        ok: false,
        code: "OUT_OF_PIECES",
        message: "No te quedan caminos en la reserva.",
      };
    }

    const positions = getLegalBuildPositions(
      { ...state, phase: "MAIN" },
      playerId,
      topology,
    );
    if (!(action.ship ? shipSites(state,playerId,topology) : positions.legalRoadEdges).includes(action.edgeId)) {
      return {
        ok: false,
        code: "ILLEGAL_PLACEMENT",
        message: action.ship ? "Ese barco no tiene una conexión válida." : "El camino debe conectarse a tu red sin atravesar poblados rivales.",
      };
    }

    const remainingFree = state.freeRoadsRemaining - 1;
    const nextSupplyRoads = actor.pieceSupply.roads - (action.ship ? 0 : 1);
    const roadEvent: GameEvent = {
      id: `evt-${nextRevision}-free-road`,
      revision: nextRevision,
      type: "ROAD_PLACED",
      playerId,
      message: action.ship ? actor.name + " colocó un barco gratuito." : `${actor.name} colocó un camino gratuito (Construcción de Carreteras).`,
      timestamp: nowIso,
    };

    const withRoad: GameState = {
      ...state,
      revision: nextRevision,
      edgePieces: {
        ...state.edgePieces,
        [action.edgeId]: action.ship ? { kind: "ship", playerId, builtTurn: state.turnNumber } : { kind: "road", playerId },
      },
      players: {
        ...state.players,
        [playerId]: {
          ...actor,
          pieceSupply: {
            ...actor.pieceSupply,
            roads: nextSupplyRoads,
          },
        },
      },
      freeRoadsRemaining: remainingFree,
      events: appendCappedEvents(state.events, [roadEvent]),
    };

    const afterAward = recalculateLongestRoad(
      withRoad,
      topology,
      nowIso,
      nextRevision,
    );
    const afterVictory = evaluateActivePlayerVictory(
      afterAward,
      nowIso,
      nextRevision,
    );
    if (afterVictory.phase === "FINISHED") {
      return { ok: true, state: afterVictory, newEvents: [roadEvent] };
    }

    const nextPositions = getLegalBuildPositions(
      { ...afterVictory, phase: "MAIN" },
      playerId,
      topology,
    );
    const finishedRoadBuilding =
      remainingFree <= 0 ||
      ((nextSupplyRoads <= 0 || nextPositions.legalRoadEdges.length === 0) && !shipSites(afterVictory,playerId,topology).length);

    const finalState: GameState = {
      ...afterVictory,
      phase: finishedRoadBuilding ? "MAIN" : "ROAD_BUILDING",
      freeRoadsRemaining: finishedRoadBuilding ? 0 : remainingFree,
    };

    return { ok: true, state: finalState, newEvents: [roadEvent] };
  }

  // Playing Knight, Road Building, Year of Plenty, or Monopoly
  const canPlayPhase =
    action.type === "PLAY_KNIGHT"
      ? state.phase === "PRE_ROLL" || state.phase === "MAIN"
      : state.phase === "MAIN";

  if (!canPlayPhase) {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message:
        action.type === "PLAY_KNIGHT"
          ? "Solo puedes jugar un Caballero antes o después de tirar los dados en tu turno."
          : "Solo puedes jugar esta carta de desarrollo durante la fase principal.",
    };
  }

  if (state.playedDevCardThisTurn) {
    return {
      ok: false,
      code: "DEV_CARD_RULE",
      message: "Solo puedes jugar 1 carta de desarrollo por turno.",
    };
  }

  if (action.type === "PLAY_KNIGHT") {
    const card = findPlayableDevCard(actor.devCards, "knight", state.turnNumber);
    if (!card) {
      return {
        ok: false,
        code: "DEV_CARD_RULE",
        message:
          "No tienes ningún Caballero disponible de turnos anteriores.",
      };
    }

    const event: GameEvent = {
      id: `evt-${nextRevision}-knight`,
      revision: nextRevision,
      type: "DEV_CARD_PLAYED",
      playerId,
      message: state.board.pirateHexId !== undefined
        ? actor.name + " jugó un Caballero y elige entre ladrón y pirata."
        : `${actor.name} jugó un Caballero y mueve al ladrón.`,
      timestamp: nowIso,
    };

    const withKnight: GameState = {
      ...state,
      revision: nextRevision,
      players: {
        ...state.players,
        [playerId]: {
          ...actor,
          devCards: removeDevCardById(actor.devCards, card.id),
          knightsPlayed: actor.knightsPlayed + 1,
        },
      },
      playedDevCardThisTurn: true,
      activeTradeOffer: null,
      robberReturnPhase: state.phase === "PRE_ROLL" ? "PRE_ROLL" : "MAIN",
      phase: "MOVE_ROBBER",
      events: appendCappedEvents(state.events, [event]),
    };

    const afterArmy = recalculateLargestArmy(
      withKnight,
      playerId,
      nowIso,
      nextRevision,
    );
    const afterVictory = evaluateActivePlayerVictory(
      afterArmy,
      nowIso,
      nextRevision,
    );
    return { ok: true, state: afterVictory, newEvents: [event] };
  }

  if (action.type === "PLAY_ROAD_BUILDING") {
    const card = findPlayableDevCard(
      actor.devCards,
      "road_building",
      state.turnNumber,
    );
    if (!card) {
      return {
        ok: false,
        code: "DEV_CARD_RULE",
        message:
          "No tienes ninguna carta de Construcción de Carreteras disponible de turnos anteriores.",
      };
    }
    const positions = getLegalBuildPositions(state, playerId, topology);
    if ((actor.pieceSupply.roads <= 0 || positions.legalRoadEdges.length === 0) && !shipSites(state,playerId,topology).length) {
      return {
        ok: false,
        code: "OUT_OF_PIECES",
        message: "No tienes caminos disponibles o posiciones legales donde construir.",
      };
    }

    const freeCount = Math.min(2, actor.pieceSupply.roads + shipStock(state,playerId));
    const event: GameEvent = {
      id: `evt-${nextRevision}-road-building`,
      revision: nextRevision,
      type: "DEV_CARD_PLAYED",
      playerId,
      message: state.board.pirateHexId !== undefined
        ? actor.name + " puede colocar caminos o barcos gratis (hasta " + freeCount + ")."
        : `${actor.name} jugó Construcción de Carreteras (hasta ${freeCount} caminos gratis).`,
      timestamp: nowIso,
    };

    const nextState: GameState = {
      ...state,
      revision: nextRevision,
      players: {
        ...state.players,
        [playerId]: {
          ...actor,
          devCards: removeDevCardById(actor.devCards, card.id),
        },
      },
      playedDevCardThisTurn: true,
      activeTradeOffer: null,
      freeRoadsRemaining: freeCount,
      phase: "ROAD_BUILDING",
      events: appendCappedEvents(state.events, [event]),
    };
    return { ok: true, state: nextState, newEvents: [event] };
  }

  if (action.type === "PLAY_YEAR_OF_PLENTY") {
    const card = findPlayableDevCard(
      actor.devCards,
      "year_of_plenty",
      state.turnNumber,
    );
    if (!card) {
      return {
        ok: false,
        code: "DEV_CARD_RULE",
        message:
          "No tienes ninguna carta de Año de la Abundancia disponible de turnos anteriores.",
      };
    }

    const [r1, r2] = action.resources;
    if (r1 === r2) {
      if (state.bank[r1] < 2) {
        return {
          ok: false,
          code: "BANK_EMPTY",
          message: `No quedan 2 cartas de ${RESOURCE_LABELS_ES[r1]} en el banco.`,
        };
      }
    } else if (state.bank[r1] < 1 || state.bank[r2] < 1) {
      return {
        ok: false,
        code: "BANK_EMPTY",
        message: "El banco no tiene existencias de uno de los recursos elegidos.",
      };
    }

    const nextBank: ResourceHand = {
      ...state.bank,
      [r1]: state.bank[r1] - 1,
    };
    nextBank[r2] -= 1;

    const nextResources: ResourceHand = {
      ...actor.resources,
      [r1]: actor.resources[r1] + 1,
    };
    nextResources[r2] += 1;

    const event: GameEvent = {
      id: `evt-${nextRevision}-yop`,
      revision: nextRevision,
      type: "DEV_CARD_PLAYED",
      playerId,
      message: `${actor.name} jugó Año de la Abundancia y tomó ${RESOURCE_LABELS_ES[r1]} y ${RESOURCE_LABELS_ES[r2]} del banco.`,
      timestamp: nowIso,
    };

    const nextState: GameState = {
      ...state,
      revision: nextRevision,
      bank: nextBank,
      players: {
        ...state.players,
        [playerId]: {
          ...actor,
          resources: nextResources,
          devCards: removeDevCardById(actor.devCards, card.id),
        },
      },
      playedDevCardThisTurn: true,
      events: appendCappedEvents(state.events, [event]),
    };
    return { ok: true, state: nextState, newEvents: [event] };
  }

  // PLAY_MONOPOLY
  const card = findPlayableDevCard(
    actor.devCards,
    "monopoly",
    state.turnNumber,
  );
  if (!card) {
    return {
      ok: false,
      code: "DEV_CARD_RULE",
      message:
        "No tienes ninguna carta de Monopolio disponible de turnos anteriores.",
    };
  }

  const targetRes = action.resource;
  let totalCollected = 0;
  const nextPlayers: Record<string, GamePlayerState> = {};

  for (const [pId, p] of Object.entries(state.players)) {
    if (pId === playerId) {
      continue;
    }
    const qty = p.resources[targetRes];
    totalCollected += qty;
    nextPlayers[pId] = {
      ...p,
      resources: {
        ...p.resources,
        [targetRes]: 0,
      },
    };
  }

  nextPlayers[playerId] = {
    ...actor,
    resources: {
      ...actor.resources,
      [targetRes]: actor.resources[targetRes] + totalCollected,
    },
    devCards: removeDevCardById(actor.devCards, card.id),
  };

  const event: GameEvent = {
    id: `evt-${nextRevision}-monopoly`,
    revision: nextRevision,
    type: "DEV_CARD_PLAYED",
    playerId,
    message: `${actor.name} jugó Monopolio sobre ${RESOURCE_LABELS_ES[targetRes]} y obtuvo ${totalCollected} ${totalCollected === 1 ? "carta" : "cartas"}.`,
    timestamp: nowIso,
  };

  const nextState: GameState = {
    ...state,
    revision: nextRevision,
    players: nextPlayers,
    playedDevCardThisTurn: true,
    activeTradeOffer: null,
    events: appendCappedEvents(state.events, [event]),
  };
  return { ok: true, state: nextState, newEvents: [event] };
}
