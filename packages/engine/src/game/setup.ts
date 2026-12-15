import { RESOURCE_LABELS_ES } from "./resources.js";
import {
  type BoardTopology,
  type EdgeId,
  type VertexId,

} from "@catan/geometry";
import type { BoardState, ResourceType, TerrainType } from "../board/types.js";
import { type DeterministicRng, createSeededRng } from "../core/prng.js";
import {
  computeLongestRoadLength,
  computePlayerVictoryBreakdown,
  evaluateActivePlayerVictory,
} from "./awards.js";
import { applyBuildAction, getLegalBuildPositions } from "./building.js";
import {
  DEV_CARD_COST,
  RESOURCE_TYPES,
  computeCanAfford,
  hasResources,
} from "./costs.js";
import { applyDevCardAction, createShuffledDevCardDeck } from "./dev-cards.js";
import {
  applyDiscardAction,
  applyMoveRobberAction,
  applyStealAction,
  getLegalRobberHexes,
} from "./robber.js";
import { applyTradeAction, getPlayerTradeRates } from "./trade.js";
import type {
  DiceRollRecord,
  GameAction,
  GameEvent,
  GamePhase,
  GamePlayerState,
  GameState,
  LastStealView,
  PieceSupply,
  PlayerPublicSummary,
  PlayerView,
  ProductionRecord,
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
  /** Independent of the public map seed, never persisted or projected. */
  readonly devCardRng: DeterministicRng;
  readonly nowIso: string;
  readonly victoryPointsToWin?: number;
  readonly friendlyRobber?: boolean;
}

import { compileRules, shipSites, shipStock, moves, relocate } from "./navigation.js";
function getGameTopology(board: BoardState): BoardTopology {
  return compileRules(board).topology;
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
      devCards: [],
      knightsPlayed: 0,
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
    victoryPointsToWin: options.victoryPointsToWin ?? 10,
    friendlyRobber: options.friendlyRobber ?? false,
    lastRoll: null,
    rollHistory: [],
    lastProduction: [],
    lastSteal: null,
    pendingDiscards: {},
    robberReturnPhase: null,
    robberVictimIds: [],
    devCardDeck: createShuffledDevCardDeck(options.devCardRng),
    playedDevCardThisTurn: false,
    freeRoadsRemaining: 0,
    longestRoadHolderId: null,
    longestRoadLength: 0,
    largestArmyHolderId: null,
    largestArmySize: 0,
    activeTradeOffer: null,
    winnerPlayerId: null,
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

  const topology = cachedTopology ?? getGameTopology(state.board);

  if (state.setupSubStep === "PLACE_SETTLEMENT") {
    const legalVertices = topology.vertexIds.filter((vId) => {
      if (state.board.pirateHexId && !topology.vertexToHexes[vId]?.some(id =>
        state.board.hexes.some(h => h.id === id && h.island === 0))) return false;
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
    const { land } = compileRules(state.board, topology);
    const legalEdges = incident.filter(e => !state.edgePieces[e] && topology.edgeToHexes[e]!.some(h => land.has(h)));
    return { legalVertices: [], legalEdges };
  }

  return { legalVertices: [], legalEdges: [] };
}

const MAX_EVENTS_LOG = 80;
const MAX_ROLL_HISTORY = 20;

export type ActionRejectionCode =
  | "NOT_YOUR_TURN"
  | "INVALID_PHASE"
  | "ILLEGAL_PLACEMENT"
  | "OUT_OF_PIECES"
  | "INSUFFICIENT_RESOURCES"
  | "MISSING_RNG"
  | "INVALID_TRADE"
  | "BANK_EMPTY"
  | "DEV_CARD_RULE";

export interface ApplyActionOptions {
  readonly previewTools?: boolean;
  readonly diceRoll?: readonly [number, number];
  readonly rng?: DeterministicRng;
}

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

function isValidDieValue(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 6;
}

/**
 * Pure, immutable state transition for setup, turn, economy, and building actions.
 */
export function applyGameAction(
  state: GameState,
  playerId: string,
  action: GameAction,
  nowIso: string,
  options?: ApplyActionOptions,
): ApplyActionResult {
  if (state.phase === "FINISHED") {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "La partida ya ha finalizado.",
    };
  }

  if (action.type === "PREVIEW_GRANT_RESOURCE" || action.type === "PREVIEW_FREE_BUILD") {
    const actor = state.players[playerId];
    if (!options?.previewTools || !actor) {
      return { ok: false, code: "INVALID_PHASE", message: "Herramientas de prueba no disponibles." };
    }
    if (action.type === "PREVIEW_FREE_BUILD") {
      return {
        ok: true,
        state: { ...state, revision: state.revision + 1, previewFreeBuildPlayerId: action.enabled ? playerId : null },
        newEvents: [],
      };
    }
    if (state.phase !== "MAIN" && state.phase !== "PRE_ROLL") {
      return { ok: false, code: "INVALID_PHASE", message: "Solo se pueden añadir recursos antes o después de tirar los dados, fuera de la colocación inicial." };
    }
    const { resource, amount } = action;
    if (!RESOURCE_TYPES.includes(resource) || !Number.isInteger(amount) || amount < 1 || amount > 10) {
      return { ok: false, code: "INVALID_PHASE", message: "Recurso o cantidad de prueba no válidos." };
    }
    if (state.bank[resource] < amount) {
      return { ok: false, code: "BANK_EMPTY", message: "El banco no tiene tantas cartas de ese recurso." };
    }
    return {
      ok: true,
      state: {
        ...state,
        revision: state.revision + 1,
        bank: { ...state.bank, [resource]: state.bank[resource] - amount },
        players: {
          ...state.players,
          [playerId]: { ...actor, resources: { ...actor.resources, [resource]: actor.resources[resource] + amount } },
        },
      },
      newEvents: [],
    };
  }

  if (action.type === "TAKE_GOLD") {
    const [claim, ...goldQueue] = state.goldQueue ?? [];
    const p = state.players[playerId];
    const r = action.resource;
    if (state.phase !== "GOLD" || !p || claim?.playerId !== playerId || !claim || !(state.bank[r] > 0))
      return { ok:false, code:"INVALID_PHASE", message:"No puedes retirar ese recurso." };
    const revision = state.revision + 1;
    const bank = { ...state.bank, [r]:state.bank[r]-1 };
    const event:GameEvent = { id:"gold-"+revision, revision, type:"RESOURCES_PRODUCED", timestamp:nowIso, playerId,
      message:p.name+" eligió "+RESOURCE_LABELS_ES[r]+" en la mina de oro." };
    return { ok:true, newEvents:[event], state:{ ...state, revision, bank, goldQueue,
      phase: goldQueue.length && countResources(bank) ? "GOLD" : "MAIN",
      players:{ ...state.players, [playerId]:{ ...p, resources:{ ...p.resources, [r]:p.resources[r]+1 } } },
      lastProduction:[...state.lastProduction,{ hexId:claim.hexId, resource:r, payouts:{ [playerId]:1 } }],
      events:appendCappedEvents(state.events,[event]) } };
  }
  // Opponent responses to open trades and simultaneous 7-roll discards
  // are permitted outside active-player turn ownership.
  if (action.type === "ACCEPT_TRADE" || action.type === "DECLINE_TRADE") {
    return applyTradeAction(state, playerId, action, nowIso);
  }
  if (action.type === "DISCARD_RESOURCES") {
    return applyDiscardAction(state, playerId, action.resources, nowIso);
  }

  if (playerId !== state.activePlayerId) {
    return {
      ok: false,
      code: "NOT_YOUR_TURN",
      message: "No es tu turno.",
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

  const topology = getGameTopology(state.board);
  const nextRevision = state.revision + 1;

  if (action.type === "MOVE_SHIP") return relocate(state, playerId, topology, action.from, action.edgeId, nowIso);
  if (action.type === "ROLL_DICE") {
    if (state.phase !== "PRE_ROLL") {
      return {
        ok: false,
        code: "INVALID_PHASE",
        message: "Solo puedes tirar los dados al comienzo de tu turno.",
      };
    }

    let die1: number;
    let die2: number;
    if (options?.diceRoll) {
      [die1, die2] = options.diceRoll;
    } else if (options?.rng) {
      die1 = options.rng.nextInt(1, 6);
      die2 = options.rng.nextInt(1, 6);
    } else {
      return {
        ok: false,
        code: "MISSING_RNG",
        message: "Falta la fuente aleatoria autorizada para tirar los dados.",
      };
    }

    if (!isValidDieValue(die1) || !isValidDieValue(die2)) {
      return {
        ok: false,
        code: "MISSING_RNG",
        message: "Valores de dados no válidos.",
      };
    }

    const total = die1 + die2;
    const rollRecord: DiceRollRecord = {
      die1,
      die2,
      total,
      rolledBy: playerId,
      turnNumber: state.turnNumber,
    };

    const newEvents: GameEvent[] = [
      {
        id: `evt-${nextRevision}-roll`,
        revision: nextRevision,
        type: "DICE_ROLLED",
        playerId,
        message: `${actor.name} sacó ${total} (${die1} + ${die2}).`,
        timestamp: nowIso,
      },
    ];

    const nextPlayers: Record<string, GamePlayerState> = {};
    for (const [id, p] of Object.entries(state.players)) {
      nextPlayers[id] = {
        ...p,
        resources: { ...p.resources },
      };
    }
    const nextBank: ResourceHand = { ...state.bank };
    const lastProduction: ProductionRecord[] = [];
    const goldQueue: { playerId:string; hexId:BoardState["hexes"][number]["id"] }[] = [];

    let nextPhaseAfterRoll: GamePhase = "MAIN";
    const nextPendingDiscards: Record<string, number> = {};
    let nextRobberReturnPhase: GameState["robberReturnPhase"] = null;

    if (total === 7) {
      const discarders: string[] = [];
      for (const pId of state.turnOrder) {
        const p = state.players[pId];
        if (!p) continue;
        const totalCards = countResources(p.resources);
        if (totalCards > 7) {
          const dropCount = Math.floor(totalCards / 2);
          nextPendingDiscards[pId] = dropCount;
          discarders.push(`${p.name} (${dropCount})`);
        }
      }
      nextRobberReturnPhase = "MAIN";
      if (discarders.length > 0) {
        nextPhaseAfterRoll = "DISCARD";
        newEvents.push({
          id: `evt-${nextRevision}-roll7-discard`,
          revision: nextRevision,
          type: "RESOURCES_PRODUCED",
          playerId,
          message: `¡Salió un 7! Deben descartar cartas: ${discarders.join(", ")}.`,
          timestamp: nowIso,
        });
      } else {
        nextPhaseAfterRoll = "MOVE_ROBBER";
        newEvents.push({
          id: `evt-${nextRevision}-roll7-move`,
          revision: nextRevision,
          type: "RESOURCES_PRODUCED",
          playerId,
          message: state.board.pirateHexId !== undefined
            ? "¡Salió un 7! " + actor.name + " elige entre ladrón y pirata."
            : `¡Salió un 7! ${actor.name} debe mover al ladrón.`,
          timestamp: nowIso,
        });
      }
    } else {
      interface HexDemand {
        readonly hexId: BoardState["hexes"][number]["id"];
        readonly resource: ResourceType;
        readonly payouts: Record<string, number>;
      }

      const hexDemands: HexDemand[] = [];
      const demandByRes: Record<ResourceType, number> = createEmptyResourceHand();
      const affectedPlayersByRes: Record<ResourceType, Set<string>> = {
        lumber: new Set(),
        brick: new Set(),
        wool: new Set(),
        grain: new Set(),
        ore: new Set(),
      };

      for (const hex of state.board.hexes) {
        if (
          hex.terrain === "sea" ||
          hex.numberToken !== total ||
          hex.id === state.board.robberHexId
        ) {
          continue;
        }
        if (hex.terrain === "gold") {
          for (const v of topology.hexToVertices[hex.id]!) {
            const p = state.vertexPieces[v];
            if (p) for (let i=0; i<(p.kind==="city" ? 2 : 1); i++) goldQueue.push({ playerId:p.playerId, hexId:hex.id });
          }
          continue;
        }
        const res = TERRAIN_TO_RESOURCE[hex.terrain];
        if (!res) {
          continue;
        }
        const payouts: Record<string, number> = {};
        for (const vId of topology.hexToVertices[hex.id] ?? []) {
          const piece = state.vertexPieces[vId];
          if (!piece) {
            continue;
          }
          const qty = piece.kind === "city" ? 2 : 1;
          payouts[piece.playerId] = (payouts[piece.playerId] ?? 0) + qty;
          demandByRes[res] += qty;
          affectedPlayersByRes[res].add(piece.playerId);
        }
        if (Object.keys(payouts).length > 0) {
          hexDemands.push({ hexId: hex.id, resource: res, payouts });
        }
      }

      const blockedResources: ResourceType[] = [];
      const playerGains: Record<string, Partial<Record<ResourceType, number>>> =
        {};

      // Resolve official bank shortage rule per resource type
      const grantedByRes: Record<ResourceType, boolean> = {
        lumber: false,
        brick: false,
        wool: false,
        grain: false,
        ore: false,
      };
      const singleRecipientCap: Partial<Record<ResourceType, number>> = {};

      for (const res of RESOURCE_TYPES) {
        const demand = demandByRes[res];
        if (demand <= 0) {
          continue;
        }
        const bankAvail = nextBank[res];
        if (demand <= bankAvail) {
          grantedByRes[res] = true;
        } else if (affectedPlayersByRes[res].size >= 2) {
          // Multi-player shortage: nobody receives this resource
          blockedResources.push(res);
        } else if (bankAvail > 0) {
          // Single-player shortage: player receives remaining bank supply
          grantedByRes[res] = true;
          singleRecipientCap[res] = bankAvail;
          blockedResources.push(res);
        } else {
          blockedResources.push(res);
        }
      }

      const remainingSingleCap: Partial<Record<ResourceType, number>> = {
        ...singleRecipientCap,
      };

      for (const hd of hexDemands) {
        if (!grantedByRes[hd.resource]) {
          continue;
        }
        const actualPayouts: Record<string, number> = {};
        for (const [pId, qty] of Object.entries(hd.payouts)) {
          let granted = qty;
          const cap = remainingSingleCap[hd.resource];
          if (cap !== undefined) {
            granted = Math.min(qty, cap);
            remainingSingleCap[hd.resource] = cap - granted;
          }
          if (granted <= 0) {
            continue;
          }
          actualPayouts[pId] = granted;
          nextBank[hd.resource] -= granted;
          const targetPlayer = nextPlayers[pId];
          if (targetPlayer) {
            (targetPlayer.resources as Record<ResourceType, number>)[
              hd.resource
            ] += granted;
          }
          const gains = playerGains[pId] ?? {};
          gains[hd.resource] = (gains[hd.resource] ?? 0) + granted;
          playerGains[pId] = gains;
        }
        if (Object.keys(actualPayouts).length > 0) {
          lastProduction.push({
            hexId: hd.hexId,
            resource: hd.resource,
            payouts: actualPayouts,
          });
        }
      }

      const gainDescriptions: string[] = [];
      for (const pId of state.turnOrder) {
        const gains = playerGains[pId];
        const playerObj = state.players[pId];
        if (!gains || !playerObj) {
          continue;
        }
        const parts = (Object.entries(gains) as [ResourceType, number][]).map(
          ([res, qty]) => `${qty} ${RESOURCE_LABELS_ES[res]}`,
        );
        if (parts.length > 0) {
          gainDescriptions.push(`${playerObj.name} (${parts.join(", ")})`);
        }
      }

      if (gainDescriptions.length > 0 || blockedResources.length > 0) {
        const shortageNote =
          blockedResources.length > 0
            ? ` Escasez en el banco de: ${blockedResources
                .map((r) => RESOURCE_LABELS_ES[r])
                .join(", ")}.`
            : "";
        const prodMsg =
          gainDescriptions.length > 0
            ? `Producción: ${gainDescriptions.join(" · ")}.${shortageNote}`
            : `Sin reparto por escasez en el banco (${blockedResources
                .map((r) => RESOURCE_LABELS_ES[r])
                .join(", ")}).`;
        newEvents.push({
          id: `evt-${nextRevision}-prod`,
          revision: nextRevision,
          type: "RESOURCES_PRODUCED",
          playerId: null,
          message: prodMsg,
          timestamp: nowIso,
        });
      }
    }

    if (goldQueue.length && countResources(nextBank)) {
      const first = state.turnOrder.indexOf(playerId);
      const order = (id:string) => (state.turnOrder.indexOf(id)-first+state.turnOrder.length)%state.turnOrder.length;
      goldQueue.sort((a,b)=>order(a.playerId)-order(b.playerId));
      nextPhaseAfterRoll = "GOLD";
    }
    const nextRollHistory = [...state.rollHistory, rollRecord].slice(
      -MAX_ROLL_HISTORY,
    );

    const nextState: GameState = {
      ...state,
      revision: nextRevision,
      bank: nextBank,
      players: nextPlayers,
      goldQueue,
      phase: nextPhaseAfterRoll,
      lastRoll: rollRecord,
      rollHistory: nextRollHistory,
      lastProduction,
      pendingDiscards: nextPendingDiscards,
      robberReturnPhase: nextRobberReturnPhase,
      robberVictimIds: [],
      activeTradeOffer: total === 7 ? null : state.activeTradeOffer,
      events: appendCappedEvents(state.events, newEvents),
    };
    return { ok: true, state: nextState, newEvents };
  }

  if (action.type === "END_TURN") {
    if (state.phase !== "MAIN") {
      return {
        ok: false,
        code: "INVALID_PHASE",
        message: "Debes tirar los dados antes de terminar tu turno.",
      };
    }

    const currentIdx = state.turnOrder.indexOf(playerId);
    const nextIdx = (currentIdx + 1) % state.turnOrder.length;
    const nextPlayerId = state.turnOrder[nextIdx]!;
    const nextTurnNumber = state.turnNumber + 1;
    const nextPlayerName = state.players[nextPlayerId]?.name ?? "";

    const endEvent: GameEvent = {
      id: `evt-${nextRevision}-end-turn`,
      revision: nextRevision,
      type: "TURN_ENDED",
      playerId,
      message: `${actor.name} terminó su turno. Turno ${nextTurnNumber} para ${nextPlayerName}.`,
      timestamp: nowIso,
    };

    const nextState: GameState = {
      ...state,
      revision: nextRevision,
      phase: "PRE_ROLL",
      activePlayerId: nextPlayerId,
      turnNumber: nextTurnNumber,
      lastProduction: [],
      pendingDiscards: {},
      robberReturnPhase: null,
      robberVictimIds: [],
      movedShip: false,
      playedDevCardThisTurn: false,
      freeRoadsRemaining: 0,
      activeTradeOffer: null,
      events: appendCappedEvents(state.events, [endEvent]),
    };
    const finalState = evaluateActivePlayerVictory(
      nextState,
      nowIso,
      nextRevision,
    );
    return {
      ok: true,
      state: finalState,
      newEvents: finalState.events.slice(state.events.length),
    };
  }

  if (action.type === "RETIRE_PIRATE") return applyMoveRobberAction(state,playerId,null,nowIso,topology);
  if (action.type === "MOVE_ROBBER") {
    return applyMoveRobberAction(state, playerId, action.hexId, nowIso, topology);
  }

  if (action.type === "STEAL_RESOURCE") {
    return applyStealAction(
      state,
      playerId,
      action.targetPlayerId,
      nowIso,
      options?.rng,
    );
  }

  if (
    action.type === "BUY_DEV_CARD" ||
    action.type === "PLAY_KNIGHT" ||
    action.type === "PLAY_ROAD_BUILDING" ||
    action.type === "PLACE_FREE_ROAD" ||
    action.type === "PLAY_YEAR_OF_PLENTY" ||
    action.type === "PLAY_MONOPOLY"
  ) {
    return applyDevCardAction(state, playerId, action, nowIso, topology);
  }

  if (
    action.type === "TRADE_BANK" ||
    action.type === "PROPOSE_TRADE" ||
    action.type === "CANCEL_TRADE"
  ) {
    return applyTradeAction(state, playerId, action, nowIso);
  }

  if (
    action.type === "BUILD_ROAD" ||
    action.type === "BUILD_SETTLEMENT" ||
    action.type === "BUILD_CITY"
  ) {
    return applyBuildAction(
      state, playerId, action, nowIso, topology,
      options?.previewTools === true && state.previewFreeBuildPlayerId === playerId,
    );
  }

  if (state.phase !== "SETUP_FORWARD" && state.phase !== "SETUP_REVERSE") {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "La colocación inicial ya ha finalizado.",
    };
  }

  const { legalVertices, legalEdges } = getLegalSetupPositions(
    state,
    playerId,
    topology,
  );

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
    const initialProduction: ProductionRecord[] = [];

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
        initialProduction.push({
          hexId: hex.id,
          resource: res,
          payouts: { [playerId]: 1 },
        });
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
      lastProduction: initialProduction,
      setupSubStep: "PLACE_ROAD",
      lastPlacedSettlementVertexId: action.vertexId,
      events: appendCappedEvents(state.events, nextEvents),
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
  if (!action.ship && actor.pieceSupply.roads <= 0) {
    return {
      ok: false,
      code: "OUT_OF_PIECES",
      message: "No te quedan caminos disponibles.",
    };
  }
  if (!(action.ship ? shipSites(state,playerId,topology) : legalEdges).includes(action.edgeId)) {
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
      message: action.ship ? actor.name + " colocó un barco inicial." : `${actor.name} colocó un camino inicial.`,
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
      [action.edgeId]: { kind: action.ship ? "ship" : "road", playerId },
    },
    players: {
      ...state.players,
      [playerId]: {
        ...actor,
        pieceSupply: {
          ...actor.pieceSupply,
          roads: actor.pieceSupply.roads - (action.ship ? 0 : 1),
        },
      },
    },
    phase: nextPhase,
    setupSubStep: nextSubStep,
    setupTurnIndex: nextTurnIndex,
    lastProduction: [],
    lastPlacedSettlementVertexId: null,
    activePlayerId: nextActivePlayerId,
    turnNumber: nextTurnNumber,
    events: appendCappedEvents(state.events, newEvents),
  };

  return { ok: true, state: nextState, newEvents };
}

export type LegacyGameStateInput = Partial<GameState> &
  Pick<
    GameState,
    | "board"
    | "turnOrder"
    | "players"
    | "bank"
    | "vertexPieces"
    | "edgePieces"
    | "phase"
    | "activePlayerId"
  >;

/**
 * Safely upgrades persisted GameState objects created in earlier milestones
 * by backfilling newly introduced fields with deterministic defaults.
 */
export function normalizeGameState(
  raw: LegacyGameStateInput,
  fallbackVictoryPoints = 10,
): GameState {
  const normalizedPlayers: Record<string, GamePlayerState> = {};
  for (const [id, p] of Object.entries(raw.players)) {
    normalizedPlayers[id] = {
      ...p,
      devCards: Array.isArray(p.devCards) ? p.devCards : [],
      knightsPlayed: p.knightsPlayed ?? 0,
    };
  }

  return {
    goldQueue: raw.goldQueue ?? [],
    movedShip: raw.movedShip ?? false,
    version: 1,
    revision: raw.revision ?? 1,
    previewFreeBuildPlayerId: raw.previewFreeBuildPlayerId ?? null,
    board: raw.board,
    turnOrder: raw.turnOrder,
    players: normalizedPlayers,
    bank: raw.bank,
    vertexPieces: raw.vertexPieces,
    edgePieces: raw.edgePieces,
    phase: raw.phase,
    setupSubStep: raw.setupSubStep ?? null,
    setupTurnIndex: raw.setupTurnIndex ?? 0,
    lastPlacedSettlementVertexId: raw.lastPlacedSettlementVertexId ?? null,
    activePlayerId: raw.activePlayerId,
    turnNumber: raw.turnNumber ?? 1,
    victoryPointsToWin: raw.victoryPointsToWin ?? fallbackVictoryPoints,
    friendlyRobber: raw.friendlyRobber ?? false,
    lastRoll: raw.lastRoll ?? null,
    rollHistory: Array.isArray(raw.rollHistory) ? raw.rollHistory : [],
    lastProduction: Array.isArray(raw.lastProduction) ? raw.lastProduction : [],
    lastSteal: raw.lastSteal ?? null,
    pendingDiscards: raw.pendingDiscards ?? {},
    robberReturnPhase: raw.robberReturnPhase ?? null,
    robberVictimIds: Array.isArray(raw.robberVictimIds)
      ? raw.robberVictimIds
      : [],
    devCardDeck: Array.isArray(raw.devCardDeck) ? raw.devCardDeck : [],
    playedDevCardThisTurn: raw.playedDevCardThisTurn ?? false,
    freeRoadsRemaining: raw.freeRoadsRemaining ?? 0,
    longestRoadHolderId: raw.longestRoadHolderId ?? null,
    longestRoadLength: raw.longestRoadLength ?? 0,
    largestArmyHolderId: raw.largestArmyHolderId ?? null,
    largestArmySize: raw.largestArmySize ?? 0,
    activeTradeOffer: raw.activeTradeOffer ?? null,
    winnerPlayerId: raw.winnerPlayerId ?? null,
    // Earlier rooms stored the private discard breakdown in the public log.
    events: Array.isArray(raw.events) ? raw.events.map((event: GameEvent) =>
      event.type === "RESOURCES_DISCARDED"
        ? { ...event, message: event.message.replace(/( descartó \d+ cartas) \([^)]*\)\.$/, "$1.") }
        : event,
    ) : [],
  };
}

/**
 * Projects authoritative GameState into a player-safe PlayerView that hides
 * other players' individual resource cards, private development cards, and deck order.
 */
export function projectStateForPlayer(
  rawState: GameState,
  viewerPlayerId: string,
  previewTools = false,
): PlayerView {
  return createPlayerProjector(rawState)(viewerPlayerId, previewTools);
}

/**
 * Prepare public data once for a single revision. Keep hands, legal targets and
 * the identity of a stolen card scoped to each viewer. Never cache across rooms.
 */
export function createPlayerProjector(
  rawState: GameState,
): (viewerPlayerId: string, previewTools?: boolean) => PlayerView {
  const state = normalizeGameState(rawState);
  const topology = getGameTopology(state.board);
  const isFinished = state.phase === "FINISHED";

  const orderedPlayers: PlayerPublicSummary[] = state.turnOrder
    .map((id) => state.players[id])
    .filter((p): p is GamePlayerState => p !== undefined)
    .map((p) => {
      const breakdown = computePlayerVictoryBreakdown(state, p.playerId);
      const roadLength = computeLongestRoadLength(state, p.playerId, topology);
      return {
        playerId: p.playerId,
        name: p.name,
        color: p.color,
        seatIndex: p.seatIndex,
        resourceCount: countResources(p.resources),
        pieceSupply: { ...p.pieceSupply },
        devCardCount: p.devCards.length,
        knightsPlayed: p.knightsPlayed,
        roadLength,
        islandPoints: breakdown.islandPoints,
        settlementCount: breakdown.settlements,
        cityCount: breakdown.cities,
        hasLongestRoad: state.longestRoadHolderId === p.playerId,
        hasLargestArmy: state.largestArmyHolderId === p.playerId,
        revealedVpCards: isFinished ? breakdown.secretVpCards : 0,
        victoryPoints: isFinished
          ? breakdown.totalVictoryPoints
          : breakdown.publicVictoryPoints,
      };
    });

  return (viewerPlayerId, previewTools = false) =>
    projectViewer(state, topology, orderedPlayers, viewerPlayerId, previewTools);
}

function projectViewer(
  state: GameState,
  topology: BoardTopology,
  orderedPlayers: readonly PlayerPublicSummary[],
  viewerPlayerId: string,
  previewTools: boolean,
): PlayerView {
  const viewer = state.players[viewerPlayerId];
  const myResources: ResourceHand = viewer
    ? { ...viewer.resources }
    : createEmptyResourceHand();
  const viewerBreakdown = computePlayerVictoryBreakdown(state, viewerPlayerId);

  const canAfford = computeCanAfford(myResources);
  const freeBuild = previewTools && state.previewFreeBuildPlayerId === viewerPlayerId;
  const canBuyDevCard = Boolean(
    viewer &&
      state.phase === "MAIN" &&
      state.activePlayerId === viewerPlayerId &&
      state.devCardDeck.length > 0 &&
      hasResources(myResources, DEV_CARD_COST),
  );

  const { legalVertices, legalEdges } = getLegalSetupPositions(
    state,
    viewerPlayerId,
    topology,
  );

  const buildPositions =
    state.phase === "ROAD_BUILDING" && viewerPlayerId === state.activePlayerId
      ? getLegalBuildPositions({ ...state, phase: "MAIN" }, viewerPlayerId, topology)
      : getLegalBuildPositions(state, viewerPlayerId, topology);

  const legalRoadEdges =
    state.phase === "ROAD_BUILDING"
      ? viewer &&
        viewerPlayerId === state.activePlayerId &&
        state.freeRoadsRemaining > 0 &&
        viewer.pieceSupply.roads > 0
        ? buildPositions.legalRoadEdges
        : []
      : viewer && (freeBuild || canAfford.road) && viewer.pieceSupply.roads > 0
        ? buildPositions.legalRoadEdges
        : [];
  const legalSettlementVertices =
    viewer && (freeBuild || canAfford.settlement) && viewer.pieceSupply.settlements > 0
      ? buildPositions.legalSettlementVertices
      : [];
  const legalCityVertices =
    viewer && (freeBuild || canAfford.city) && viewer.pieceSupply.cities > 0
      ? buildPositions.legalCityVertices
      : [];

  const legalRobberHexes =
    state.phase === "MOVE_ROBBER" && viewerPlayerId === state.activePlayerId
      ? getLegalRobberHexes(state, topology)
      : [];

  const lastSteal: LastStealView | null = state.lastSteal
    ? {
        revision: state.lastSteal.revision,
        thiefPlayerId: state.lastSteal.thiefPlayerId,
        victimPlayerId: state.lastSteal.victimPlayerId,
        resource:
          viewerPlayerId === state.lastSteal.thiefPlayerId ||
          viewerPlayerId === state.lastSteal.victimPlayerId
            ? state.lastSteal.resource
            : null,
      }
    : null;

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
    victoryPointsToWin: state.victoryPointsToWin,
    friendlyRobber: state.friendlyRobber,
    lastRoll: state.lastRoll,
    rollHistory: [...state.rollHistory],
    lastProduction: [...state.lastProduction],
    lastSteal,
    pendingDiscards: { ...state.pendingDiscards },
    robberVictimIds: [...state.robberVictimIds],
    legalRobberHexes,
    myDevCards: viewer ? [...viewer.devCards] : [],
    devCardDeckCount: state.devCardDeck.length,
    playedDevCardThisTurn: state.playedDevCardThisTurn,
    freeRoadsRemaining: state.freeRoadsRemaining,
    longestRoadHolderId: state.longestRoadHolderId,
    longestRoadLength: state.longestRoadLength,
    largestArmyHolderId: state.largestArmyHolderId,
    largestArmySize: state.largestArmySize,
    myTotalVictoryPoints: viewerBreakdown.totalVictoryPoints,
    canBuyDevCard,
    activeTradeOffer: state.activeTradeOffer
      ? {
          ...state.activeTradeOffer,
          offering: { ...state.activeTradeOffer.offering },
          requesting: { ...state.activeTradeOffer.requesting },
          declinedBy: [...state.activeTradeOffer.declinedBy],
        }
      : null,
    tradeRates: getPlayerTradeRates(state, viewerPlayerId),
    winnerPlayerId: state.winnerPlayerId,
    legalVertices,
    legalEdges,
    ...(state.board.pirateHexId !== undefined ? { navigation: {
      goldPlayer: state.phase === "GOLD" ? state.goldQueue?.[0]?.playerId ?? null : null,
      goldRemaining: state.phase === "GOLD" ? state.goldQueue?.filter(g=>g.playerId===viewerPlayerId).length ?? 0 : 0,
      pirateSites: state.phase === "MOVE_ROBBER" && state.activePlayerId === viewerPlayerId
        ? state.board.hexes.filter(h=>h.terrain==="sea" && h.id!==state.board.pirateHexId).map(h=>h.id) : [],
      stock: shipStock(state, viewerPlayerId), sites: shipSites(state,viewerPlayerId,topology), moves: moves(state,viewerPlayerId,topology) } } : {}),
    legalRoadEdges,
    legalSettlementVertices,
    legalCityVertices,
    canAfford,
    events: [...state.events],
  };
}
