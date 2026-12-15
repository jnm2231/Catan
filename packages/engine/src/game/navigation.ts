import { buildBoardTopology, type BoardTopology, type EdgeId, type VertexId } from "@catan/geometry";
import type { BoardState } from "../board/types.js";
import type { GameState, GameEvent } from "./types.js";
import type { ApplyActionResult } from "./setup.js";
import { evaluateActivePlayerVictory, recalculateLongestRoad } from "./awards.js";

export const SHIP_COST = { lumber: 1, brick: 0, wool: 1, grain: 0, ore: 0 } as const;

export interface CompiledRuleSet {
  topology: BoardTopology;
  land: Set<string>;
  sea: Set<string>;
}
export function compileRules(board: BoardState, cached?: BoardTopology): CompiledRuleSet {
  const tiles = board.hexes.filter(h => board.pirateHexId !== undefined || h.terrain !== "sea");
  const topology = cached ?? buildBoardTopology(tiles.map(h => h.coord));
  const land = new Set<string>(), sea = new Set<string>();
  for (const tile of tiles) (tile.terrain === "sea" ? sea : land).add(tile.id);
  return { topology, land, sea };
}

export function shipStock(state: GameState, id: string) {
  return state.board.pirateHexId === undefined ? 0 : 15 - Object.values(state.edgePieces)
    .filter(p => p.playerId === id && p.kind === "ship").length;
}

export function shipSites(state: GameState, id: string, t: BoardTopology, from?: EdgeId): EdgeId[] {
  if (state.board.pirateHexId === undefined || state.activePlayerId !== id || (!from && !shipStock(state,id))) return [];
  const starting = state.phase === "SETUP_FORWARD" || state.phase === "SETUP_REVERSE";
  if (starting ? state.setupSubStep !== "PLACE_ROAD" : state.phase !== "MAIN" && state.phase !== "ROAD_BUILDING") return [];
  const { sea } = compileRules(state.board, t);
  return t.edgeIds.filter(e => !state.edgePieces[e] && !t.edgeToHexes[e]!.includes(state.board.pirateHexId!) &&
    t.edgeToHexes[e]!.some(h => sea.has(h)) && t.edgeToVertices[e]!.some(v => {
      if (starting) return v === state.lastPlacedSettlementVertexId;
      if (state.vertexPieces[v]) return state.vertexPieces[v]!.playerId === id;
      return t.vertexToEdges[v]!.some(adj => adj !== from && state.edgePieces[adj]?.kind === "ship" &&
        state.edgePieces[adj]?.playerId === id);
    }));
}

export function moves(state: GameState, id: string, t: BoardTopology) {
  if (state.activePlayerId !== id || state.phase !== "MAIN" || state.movedShip || state.board.pirateHexId === undefined) return [];
  const open = (v: VertexId, e: EdgeId) => state.vertexPieces[v]?.playerId !== id &&
    !t.vertexToEdges[v]!.some(other => other !== e && state.edgePieces[other]?.playerId === id &&
      state.edgePieces[other]?.kind === "ship");
  return t.edgeIds.filter(e => {
    const p = state.edgePieces[e];
    return p?.kind === "ship" && p.playerId === id && p.builtTurn !== state.turnNumber &&
      !t.edgeToHexes[e]!.includes(state.board.pirateHexId!) && t.edgeToVertices[e]!.some(v => open(v,e));
  }).map(from => ({ from, destinations: shipSites(state,id,t,from) })).filter(m => m.destinations.length);
}

export function relocate(state: GameState, id: string, t: BoardTopology, from: EdgeId, to: EdgeId, now: string): ApplyActionResult {
  if (!moves(state,id,t).some(m => m.from === from && m.destinations.includes(to))) {
    return { ok:false, code:"ILLEGAL_PLACEMENT", message:"Ese barco no puede desplazarse hasta allí." };
  }
  const revision = state.revision + 1;
  const edgePieces: Record<EdgeId, GameState["edgePieces"][EdgeId]> = { ...state.edgePieces, [to]: state.edgePieces[from]! };
  delete edgePieces[from];
  const event: GameEvent = { id:"ship-" + revision, revision, type:"SHIP_MOVED", playerId:id,
    message:state.players[id]!.name + " movió un barco.", timestamp:now };
  const next = recalculateLongestRoad({ ...state, movedShip:true, revision, edgePieces,
    events:[...state.events,event].slice(-80) }, t, now, revision);
  return { ok:true, state:evaluateActivePlayerVictory(next,now,revision), newEvents:[event] };
}
