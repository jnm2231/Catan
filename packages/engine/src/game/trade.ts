import type { ResourceType } from "../board/types.js";
import {
  RESOURCE_TYPES,
  addResources,
  hasResources,
  subtractResources,
} from "./costs.js";
import type {
  GameAction,
  GameEvent,
  GamePlayerState,
  GameState,
  ResourceHand,
  TradeOffer,
  TradeRates,
} from "./types.js";

const MAX_EVENTS_LOG = 80;

const RESOURCE_LABELS_ES: Readonly<Record<ResourceType, string>> = {
  lumber: "Madera",
  brick: "Arcilla",
  wool: "Lana",
  grain: "Trigo",
  ore: "Mineral",
};

export type TradeAction = Extract<
  GameAction,
  {
    type:
      | "TRADE_BANK"
      | "PROPOSE_TRADE"
      | "ACCEPT_TRADE"
      | "DECLINE_TRADE"
      | "CANCEL_TRADE";
  }
>;

export type TradeRejectionCode =
  | "NOT_YOUR_TURN"
  | "INVALID_PHASE"
  | "INSUFFICIENT_RESOURCES"
  | "INVALID_TRADE"
  | "BANK_EMPTY";

export type TradeActionResult =
  | {
      readonly ok: true;
      readonly state: GameState;
      readonly newEvents: readonly GameEvent[];
    }
  | {
      readonly ok: false;
      readonly code: TradeRejectionCode;
      readonly message: string;
    };

function countHand(hand: ResourceHand): number {
  return hand.lumber + hand.brick + hand.wool + hand.grain + hand.ore;
}

function isValidNonNegativeHand(hand: ResourceHand): boolean {
  return RESOURCE_TYPES.every(
    (r) => Number.isInteger(hand[r]) && hand[r] >= 0,
  );
}

function formatHandSummary(hand: ResourceHand): string {
  return RESOURCE_TYPES.filter((r) => hand[r] > 0)
    .map((r) => `${hand[r]} ${RESOURCE_LABELS_ES[r]}`)
    .join(", ");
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
 * Computes effective bank/maritime exchange rates for `playerId`:
 * default 4:1, 3:1 with any generic port, 2:1 for matching specialized ports.
 */
export function getPlayerTradeRates(
  state: GameState,
  playerId: string,
): TradeRates {
  const rates: TradeRates = {
    lumber: 4,
    brick: 4,
    wool: 4,
    grain: 4,
    ore: 4,
  };

  for (const port of state.board.ports) {
    const vA = state.vertexPieces[port.vertices[0]];
    const vB = state.vertexPieces[port.vertices[1]];
    const hasAccess = vA?.playerId === playerId || vB?.playerId === playerId;
    if (!hasAccess) {
      continue;
    }
    if (port.kind === "generic") {
      for (const r of RESOURCE_TYPES) {
        rates[r] = Math.min(rates[r], 3);
      }
    } else {
      rates[port.kind] = Math.min(rates[port.kind], 2);
    }
  }

  return rates;
}

/**
 * Applies bank/port trades and atomic player-to-player trade offers.
 */
export function applyTradeAction(
  state: GameState,
  playerId: string,
  action: TradeAction,
  nowIso: string,
): TradeActionResult {
  if (state.phase !== "MAIN") {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Solo puedes comerciar durante la fase principal de un turno.",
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

  if (action.type === "TRADE_BANK") {
    if (playerId !== state.activePlayerId) {
      return {
        ok: false,
        code: "NOT_YOUR_TURN",
        message: "Solo el jugador en turno puede comerciar con el banco o puertos.",
      };
    }
    if (action.give === action.receive) {
      return {
        ok: false,
        code: "INVALID_TRADE",
        message: "Debes elegir dos recursos distintos para el intercambio.",
      };
    }

    const rates = getPlayerTradeRates(state, playerId);
    const rate = rates[action.give];
    if (actor.resources[action.give] < rate) {
      return {
        ok: false,
        code: "INSUFFICIENT_RESOURCES",
        message: `Necesitas ${rate} de ${RESOURCE_LABELS_ES[action.give]} para comerciar (${rate}:1).`,
      };
    }
    if (state.bank[action.receive] < 1) {
      return {
        ok: false,
        code: "BANK_EMPTY",
        message: `No queda ${RESOURCE_LABELS_ES[action.receive]} disponible en el banco.`,
      };
    }

    const nextResources: ResourceHand = {
      ...actor.resources,
      [action.give]: actor.resources[action.give] - rate,
      [action.receive]: actor.resources[action.receive] + 1,
    };
    const nextBank: ResourceHand = {
      ...state.bank,
      [action.give]: state.bank[action.give] + rate,
      [action.receive]: state.bank[action.receive] - 1,
    };

    const updatedPlayer: GamePlayerState = {
      ...actor,
      resources: nextResources,
    };

    const keepOffer =
      state.activeTradeOffer !== null &&
      hasResources(nextResources, state.activeTradeOffer.offering);

    const event: GameEvent = {
      id: `evt-${nextRevision}-trade-bank`,
      revision: nextRevision,
      type: "TRADE_COMPLETED",
      playerId,
      message: `${actor.name} intercambió ${rate} ${RESOURCE_LABELS_ES[action.give]} por 1 ${RESOURCE_LABELS_ES[action.receive]} (${rate}:1).`,
      timestamp: nowIso,
    };

    const nextState: GameState = {
      ...state,
      revision: nextRevision,
      bank: nextBank,
      players: {
        ...state.players,
        [playerId]: updatedPlayer,
      },
      activeTradeOffer: keepOffer ? state.activeTradeOffer : null,
      events: appendCappedEvents(state.events, [event]),
    };
    return { ok: true, state: nextState, newEvents: [event] };
  }

  if (action.type === "PROPOSE_TRADE") {
    if (playerId !== state.activePlayerId) {
      return {
        ok: false,
        code: "NOT_YOUR_TURN",
        message: "Solo el jugador en turno puede proponer un intercambio.",
      };
    }
    if (state.activeTradeOffer !== null) {
      return {
        ok: false,
        code: "INVALID_TRADE",
        message: "Ya existe una oferta de comercio abierta. Cancélala antes de crear otra.",
      };
    }
    if (
      action.toPlayerId !== null &&
      (action.toPlayerId === playerId || !state.players[action.toPlayerId])
    ) {
      return {
        ok: false,
        code: "INVALID_TRADE",
        message: "El destinatario de la oferta no es válido.",
      };
    }
    if (
      !isValidNonNegativeHand(action.offering) ||
      !isValidNonNegativeHand(action.requesting) ||
      countHand(action.offering) <= 0 ||
      countHand(action.requesting) <= 0
    ) {
      return {
        ok: false,
        code: "INVALID_TRADE",
        message: "Debes ofrecer al menos 1 recurso y pedir al menos 1 recurso.",
      };
    }
    if (
      RESOURCE_TYPES.some(
        (r) => action.offering[r] > 0 && action.requesting[r] > 0,
      )
    ) {
      return {
        ok: false,
        code: "INVALID_TRADE",
        message: "No puedes ofrecer y pedir el mismo recurso en una misma oferta.",
      };
    }
    if (!hasResources(actor.resources, action.offering)) {
      return {
        ok: false,
        code: "INSUFFICIENT_RESOURCES",
        message: "No tienes suficientes cartas para cubrir tu oferta.",
      };
    }

    const offer: TradeOffer = {
      id: `trade-${nextRevision}`,
      fromPlayerId: playerId,
      toPlayerId: action.toPlayerId,
      offering: { ...action.offering },
      requesting: { ...action.requesting },
      declinedBy: [],
    };
    const targetLabel = action.toPlayerId
      ? (state.players[action.toPlayerId]?.name ?? "otro jugador")
      : "todos";
    const event: GameEvent = {
      id: `evt-${nextRevision}-trade-prop`,
      revision: nextRevision,
      type: "TRADE_PROPOSED",
      playerId,
      message: `${actor.name} propuso a ${targetLabel}: ofrece ${formatHandSummary(offer.offering)} por ${formatHandSummary(offer.requesting)}.`,
      timestamp: nowIso,
    };

    const nextState: GameState = {
      ...state,
      revision: nextRevision,
      activeTradeOffer: offer,
      events: appendCappedEvents(state.events, [event]),
    };
    return { ok: true, state: nextState, newEvents: [event] };
  }

  const offer = state.activeTradeOffer;
  if (!offer || offer.id !== action.tradeId) {
    return {
      ok: false,
      code: "INVALID_TRADE",
      message: "La oferta de comercio ya no está disponible.",
    };
  }

  if (action.type === "CANCEL_TRADE") {
    if (playerId !== offer.fromPlayerId) {
      return {
        ok: false,
        code: "NOT_YOUR_TURN",
        message: "Solo quien propuso la oferta puede cancelarla.",
      };
    }
    const event: GameEvent = {
      id: `evt-${nextRevision}-trade-cancel`,
      revision: nextRevision,
      type: "TRADE_CANCELLED",
      playerId,
      message: `${actor.name} canceló su oferta de comercio.`,
      timestamp: nowIso,
    };
    const nextState: GameState = {
      ...state,
      revision: nextRevision,
      activeTradeOffer: null,
      events: appendCappedEvents(state.events, [event]),
    };
    return { ok: true, state: nextState, newEvents: [event] };
  }

  // ACCEPT_TRADE or DECLINE_TRADE (performed by an opponent recipient)
  if (playerId === offer.fromPlayerId) {
    return {
      ok: false,
      code: "INVALID_TRADE",
      message: "No puedes aceptar ni rechazar tu propia oferta.",
    };
  }
  if (offer.toPlayerId !== null && offer.toPlayerId !== playerId) {
    return {
      ok: false,
      code: "INVALID_TRADE",
      message: "Esta oferta está dirigida a otro jugador.",
    };
  }

  if (action.type === "DECLINE_TRADE") {
    if (offer.declinedBy.includes(playerId)) {
      return {
        ok: false,
        code: "INVALID_TRADE",
        message: "Ya rechazaste esta oferta.",
      };
    }

    const nextDeclined = [...offer.declinedBy, playerId];
    const eligibleRecipients =
      offer.toPlayerId !== null
        ? [offer.toPlayerId]
        : state.turnOrder.filter((id) => id !== offer.fromPlayerId);
    const allDeclined = eligibleRecipients.every((id) =>
      nextDeclined.includes(id),
    );

    const newEvents: GameEvent[] = [];
    if (allDeclined) {
      newEvents.push({
        id: `evt-${nextRevision}-trade-declined-all`,
        revision: nextRevision,
        type: "TRADE_CANCELLED",
        playerId,
        message: `${actor.name} rechazó la oferta; ningún jugador aceptó el intercambio.`,
        timestamp: nowIso,
      });
    }

    const nextState: GameState = {
      ...state,
      revision: nextRevision,
      activeTradeOffer: allDeclined
        ? null
        : {
            ...offer,
            declinedBy: nextDeclined,
          },
      events:
        newEvents.length > 0
          ? appendCappedEvents(state.events, newEvents)
          : state.events,
    };
    return { ok: true, state: nextState, newEvents };
  }

  // ACCEPT_TRADE: atomic resource swap verification
  const proposer = state.players[offer.fromPlayerId];
  if (!proposer) {
    return {
      ok: false,
      code: "INVALID_TRADE",
      message: "El jugador que propuso la oferta ya no está en la partida.",
    };
  }
  if (!hasResources(proposer.resources, offer.offering)) {
    return {
      ok: false,
      code: "INSUFFICIENT_RESOURCES",
      message: "El ofertante ya no dispone de los recursos ofrecidos.",
    };
  }
  if (!hasResources(actor.resources, offer.requesting)) {
    return {
      ok: false,
      code: "INSUFFICIENT_RESOURCES",
      message: "No tienes suficientes recursos para aceptar este intercambio.",
    };
  }

  const nextProposerResources = addResources(
    subtractResources(proposer.resources, offer.offering),
    offer.requesting,
  );
  const nextAccepterResources = addResources(
    subtractResources(actor.resources, offer.requesting),
    offer.offering,
  );

  const completedEvent: GameEvent = {
    id: `evt-${nextRevision}-trade-done`,
    revision: nextRevision,
    type: "TRADE_COMPLETED",
    playerId,
    message: `${actor.name} aceptó el intercambio de ${proposer.name} (${formatHandSummary(offer.offering)} ↔ ${formatHandSummary(offer.requesting)}).`,
    timestamp: nowIso,
  };

  const nextState: GameState = {
    ...state,
    revision: nextRevision,
    players: {
      ...state.players,
      [proposer.playerId]: {
        ...proposer,
        resources: nextProposerResources,
      },
      [actor.playerId]: {
        ...actor,
        resources: nextAccepterResources,
      },
    },
    activeTradeOffer: null,
    events: appendCappedEvents(state.events, [completedEvent]),
  };
  return { ok: true, state: nextState, newEvents: [completedEvent] };
}
