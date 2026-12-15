import type { BoardTopology, HexId } from "@catan/geometry";
import type { ResourceType } from "../board/types.js";
import type { DeterministicRng } from "../core/prng.js";
import { computePlayerVictoryBreakdown } from "./awards.js";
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
} from "./types.js";

const MAX_EVENTS_LOG = 80;

export type RobberAction = Extract<
  GameAction,
  { type: "DISCARD_RESOURCES" | "MOVE_ROBBER" | "STEAL_RESOURCE" }
>;

export type RobberRejectionCode =
  | "NOT_YOUR_TURN"
  | "INVALID_PHASE"
  | "INSUFFICIENT_RESOURCES"
  | "ILLEGAL_PLACEMENT"
  | "MISSING_RNG";

export type RobberActionResult =
  | {
      readonly ok: true;
      readonly state: GameState;
      readonly newEvents: readonly GameEvent[];
    }
  | {
      readonly ok: false;
      readonly code: RobberRejectionCode;
      readonly message: string;
    };

function countHand(hand: ResourceHand): number {
  return hand.lumber + hand.brick + hand.wool + hand.grain + hand.ore;
}

function isValidHand(hand: ResourceHand): boolean {
  return RESOURCE_TYPES.every(
    (r) => Number.isInteger(hand[r]) && hand[r] >= 0,
  );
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
 * Computes legal land hex targets for placing the robber.
 * Honors `friendlyRobber` (avoids opponents at <= 2 public VP), falling back
 * to all other land hexes if every candidate touches a <= 2 VP opponent.
 */
export function getLegalRobberHexes(
  state: GameState,
  topology: BoardTopology,
): readonly HexId[] {
  const otherLandHexes = state.board.hexes
    .filter((h) => h.terrain !== "sea" && h.id !== state.board.robberHexId)
    .map((h) => h.id);

  if (!state.friendlyRobber) {
    return otherLandHexes;
  }

  const protectedOpponents = new Set<string>();
  for (const pId of state.turnOrder) {
    if (pId === state.activePlayerId) {
      continue;
    }
    const { publicVictoryPoints } = computePlayerVictoryBreakdown(state, pId);
    if (publicVictoryPoints <= 2) {
      protectedOpponents.add(pId);
    }
  }

  if (protectedOpponents.size === 0) {
    return otherLandHexes;
  }

  const friendlyCandidates = otherLandHexes.filter((hexId) => {
    const verts = topology.hexToVertices[hexId] ?? [];
    for (const vId of verts) {
      const piece = state.vertexPieces[vId];
      if (piece && protectedOpponents.has(piece.playerId)) {
        return false;
      }
    }
    return true;
  });

  return friendlyCandidates.length > 0 ? friendlyCandidates : otherLandHexes;
}

export function applyDiscardAction(
  state: GameState,
  playerId: string,
  resources: ResourceHand,
  nowIso: string,
): RobberActionResult {
  if (state.phase !== "DISCARD") {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "No hay descartes pendientes en este momento.",
    };
  }

  const required = state.pendingDiscards[playerId];
  if (required === undefined) {
    return {
      ok: false,
      code: "NOT_YOUR_TURN",
      message: "No tienes que descartar cartas.",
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

  if (!isValidHand(resources) || countHand(resources) !== required) {
    return {
      ok: false,
      code: "INSUFFICIENT_RESOURCES",
      message: `Debes descartar exactamente ${required} cartas.`,
    };
  }
  if (!hasResources(actor.resources, resources)) {
    return {
      ok: false,
      code: "INSUFFICIENT_RESOURCES",
      message: "No tienes esas cartas para descartar.",
    };
  }

  const nextRevision = state.revision + 1;
  const nextPending: Record<string, number> = { ...state.pendingDiscards };
  delete nextPending[playerId];
  const remainingCount = Object.keys(nextPending).length;

  const updatedPlayer: GamePlayerState = {
    ...actor,
    resources: subtractResources(actor.resources, resources),
  };

  const event: GameEvent = {
    id: `evt-${nextRevision}-discard`,
    revision: nextRevision,
    type: "RESOURCES_DISCARDED",
    playerId,
    message: `${actor.name} descartó ${required} cartas.`,
    timestamp: nowIso,
  };

  const nextState: GameState = {
    ...state,
    revision: nextRevision,
    bank: addResources(state.bank, resources),
    players: {
      ...state.players,
      [playerId]: updatedPlayer,
    },
    pendingDiscards: nextPending,
    phase: remainingCount === 0 ? "MOVE_ROBBER" : "DISCARD",
    events: appendCappedEvents(state.events, [event]),
  };

  return { ok: true, state: nextState, newEvents: [event] };
}

export function applyMoveRobberAction(
  state: GameState,
  playerId: string,
  hexId: HexId | null,
  nowIso: string,
  topology: BoardTopology,
): RobberActionResult {
  if (state.phase !== "MOVE_ROBBER") {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Ahora no toca mover al ladrón.",
    };
  }
  if (playerId !== state.activePlayerId) {
    return {
      ok: false,
      code: "NOT_YOUR_TURN",
      message: "Solo el jugador activo puede mover al ladrón.",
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

  const legalHexes = getLegalRobberHexes(state, topology);
  const pirate = state.board.pirateHexId !== undefined && hexId !== state.board.pirateHexId &&
    (hexId === null || state.board.hexes.some(h=>h.id===hexId && h.terrain==="sea"));
  if (!pirate && (!hexId || !legalHexes.includes(hexId))) {
    return {
      ok: false,
      code: "ILLEGAL_PLACEMENT",
      message:
        "Debes mover al ladrón a otra loseta terrestre válida" +
        (state.friendlyRobber ? " (respetando el ladrón amigable)." : "."),
    };
  }

  const victimsSet = new Set<string>();
  if (pirate && hexId) {
    for (const e of topology.hexToEdges[hexId] ?? []) {
      const ship = state.edgePieces[e];
      if (ship?.kind === "ship" && ship.playerId !== playerId && countHand(state.players[ship.playerId]!.resources))
        victimsSet.add(ship.playerId);
    }
  }
  if (!pirate && hexId) for (const vId of topology.hexToVertices[hexId] ?? []) {
    const piece = state.vertexPieces[vId];
    if (!piece || piece.playerId === playerId) {
      continue;
    }
    const target = state.players[piece.playerId];
    if (target && countHand(target.resources) > 0) {
      victimsSet.add(piece.playerId);
    }
  }
  const victimIds = state.turnOrder.filter((id) => victimsSet.has(id));

  const nextRevision = state.revision + 1;
  const moveEvent: GameEvent = {
    id: `evt-${nextRevision}-robber-move`,
    revision: nextRevision,
    type: "ROBBER_MOVED",
    playerId,
    message:
      pirate ? actor.name + (hexId ? " movió el pirata." : " retiró el pirata al borde.") : victimIds.length > 0
        ? `${actor.name} movió al ladrón. Elige a un rival adyacente para robar 1 carta.`
        : `${actor.name} movió al ladrón (no hay rivales con cartas a quienes robar).`,
    timestamp: nowIso,
  };

  const returnPhase = state.robberReturnPhase ?? "MAIN";
  const nextPhase = victimIds.length > 0 ? "STEAL_ROBBER" : returnPhase;

  const nextState: GameState = {
    ...state,
    revision: nextRevision,
    board: {
      ...state.board,
      ...(pirate ? { pirateHexId:hexId } : { robberHexId:hexId }),
    },
    phase: nextPhase,
    robberVictimIds: victimIds,
    robberReturnPhase: victimIds.length > 0 ? returnPhase : null,
    events: appendCappedEvents(state.events, [moveEvent]),
  };

  return { ok: true, state: nextState, newEvents: [moveEvent] };
}

export function applyStealAction(
  state: GameState,
  playerId: string,
  targetPlayerId: string,
  nowIso: string,
  rng?: DeterministicRng,
): RobberActionResult {
  if (state.phase !== "STEAL_ROBBER") {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "No hay ningún robo pendiente en este turno.",
    };
  }
  if (playerId !== state.activePlayerId) {
    return {
      ok: false,
      code: "NOT_YOUR_TURN",
      message: "Solo el jugador activo puede robar una carta.",
    };
  }
  if (!state.robberVictimIds.includes(targetPlayerId)) {
    return {
      ok: false,
      code: "ILLEGAL_PLACEMENT",
      message: "Ese jugador no es un objetivo válido del ladrón.",
    };
  }

  const actor = state.players[playerId];
  const victim = state.players[targetPlayerId];
  if (!actor || !victim) {
    return {
      ok: false,
      code: "ILLEGAL_PLACEMENT",
      message: "Jugador no encontrado en la partida.",
    };
  }

  const cardPool: ResourceType[] = [];
  for (const res of RESOURCE_TYPES) {
    for (let i = 0; i < victim.resources[res]; i += 1) {
      cardPool.push(res);
    }
  }
  if (cardPool.length === 0) {
    return {
      ok: false,
      code: "INSUFFICIENT_RESOURCES",
      message: "El jugador elegido ya no tiene cartas.",
    };
  }
  if (!rng) {
    return {
      ok: false,
      code: "MISSING_RNG",
      message: "Falta la fuente aleatoria autorizada para robar una carta.",
    };
  }

  const chosenIndex = rng.nextInt(0, cardPool.length - 1);
  const stolenRes = cardPool[chosenIndex]!;

  const nextActorResources: ResourceHand = {
    ...actor.resources,
    [stolenRes]: actor.resources[stolenRes] + 1,
  };
  const nextVictimResources: ResourceHand = {
    ...victim.resources,
    [stolenRes]: victim.resources[stolenRes] - 1,
  };

  const nextRevision = state.revision + 1;
  const stealEvent: GameEvent = {
    id: `evt-${nextRevision}-steal`,
    revision: nextRevision,
    type: "RESOURCE_STOLEN",
    playerId,
    message: `${actor.name} robó 1 carta al azar a ${victim.name}.`,
    timestamp: nowIso,
  };

  const returnPhase = state.robberReturnPhase ?? "MAIN";
  const nextState: GameState = {
    ...state,
    revision: nextRevision,
    players: {
      ...state.players,
      [playerId]: { ...actor, resources: nextActorResources },
      [targetPlayerId]: { ...victim, resources: nextVictimResources },
    },
    phase: returnPhase,
    lastSteal: {
      revision: nextRevision,
      thiefPlayerId: playerId,
      victimPlayerId: targetPlayerId,
      resource: stolenRes,
    },
    robberReturnPhase: null,
    robberVictimIds: [],
    events: appendCappedEvents(state.events, [stealEvent]),
  };

  return { ok: true, state: nextState, newEvents: [stealEvent] };
}
