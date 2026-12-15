import { expect, it } from "vitest";
import { generateBoard } from "../board/generator.js";
import { createSeededRng } from "../core/prng.js";
import { computeLongestRoadLength } from "./awards.js";
import { applyGameAction, createInitialGameState, projectStateForPlayer, normalizeGameState } from "./setup.js";
import { compileRules, moves, shipSites } from "./navigation.js";
import type { GameState } from "./types.js";

const board = generateBoard({ layoutId:"standard_3_4", mode:"fixed", seed:"sea",
  horizons:{ islands:3, extent:"normal" } });
const { topology:t, land } = compileRules(board);
const now = "2026-12-15T12:00:00Z";
const start = createInitialGameState({ board, seed:"sea", devCardRng:createSeededRng(7), randomTurnOrder:false,
  players:["A","B","C"].map((id,i)=>({ playerId:id, name:id+id, color:"navy", seatIndex:i })), nowIso:now });
const coast = board.ports.find(p=>p.seaHexId!==board.pirateHexId)!;
const v = coast.vertices[0];
const placed = applyGameAction(start,"A",{ type:"PLACE_INITIAL_SETTLEMENT",vertexId:v },now);
if (!placed.ok) throw Error(placed.message);
const main:GameState = { ...placed.state, phase:"MAIN", setupSubStep:null, turnNumber:3,
  players:{ ...start.players, A:{ ...start.players.A!, resources:{ lumber:1,wool:1,brick:0,ore:0,grain:0 } } } };
const edge = shipSites(main,"A",t)[0]!;
const paid = applyGameAction(main,"A",{type:"BUILD_ROAD",ship:true,edgeId:edge},now);
if (!paid.ok) throw Error(paid.message);

it("limits setup to the mainland and allows either coastal piece",()=>{
  const remote = board.hexes.find(h=>h.island===1)!;
  const action = applyGameAction(start,"A",{ type:"PLACE_INITIAL_SETTLEMENT", vertexId:t.hexToVertices[remote.id]![0]! },now);
  expect(action.ok).toBe(false);
  const ship = applyGameAction(placed.state,"A",{ type:"PLACE_INITIAL_ROAD",ship:true,edgeId:coast.edgeId },now);
  expect(ship.ok && ship.state.edgePieces[coast.edgeId]?.kind).toBe("ship");
  expect(projectStateForPlayer(placed.state,"B").navigation?.sites).toEqual([]);
});

it("charges for ships, excludes land-only edges, and moves an open ship once on a later turn",()=>{
  const state = paid.state;
  expect(state.players.A!.resources.wool).toBe(0);
  expect(state.bank.lumber).toBe(main.bank.lumber+1);
  expect(moves(state,"A",t)).toEqual([]);
  expect(shipSites(main,"A",t).every(e=>t.edgeToHexes[e]!.some(h=>!land.has(h)))).toBe(true);
  const later = { ...state, turnNumber:6 };
  const dest = moves(later,"A",t)[0]!.destinations[0]!;
  const move = applyGameAction(later,"A",{type:"MOVE_SHIP",from:edge,edgeId:dest},now);
  if (!move.ok) throw Error(move.message);
  expect(move.state.edgePieces[edge]).toBeUndefined();
  expect(moves(normalizeGameState(move.state),"A",t)).toEqual([]);
});

it("joins different route types only at a friendly building",()=>{
  const road = t.vertexToEdges[v]!.find(e=>e!==edge && t.edgeToHexes[e]!.some(h=>land.has(h)))!;
  const state:GameState = { ...paid.state, edgePieces:{...paid.state.edgePieces,[road]:{kind:"road",playerId:"A"}} };
  expect(computeLongestRoadLength(state,"A",t)).toBe(2);
  expect(computeLongestRoadLength({...state, vertexPieces:{}},"A",t)).toBe(1);
});

it("supports a free ship followed by a road",()=>{
  const card = { ...main, phase:"ROAD_BUILDING" as const, freeRoadsRemaining:2 };
  const free = applyGameAction(card,"A",{type:"PLACE_FREE_ROAD",ship:true,edgeId:edge},now);
  if (!free.ok) throw Error(free.message);
  expect(free.state.players.A!.resources).toEqual(main.players.A!.resources);
  const road = projectStateForPlayer(free.state,"A").legalRoadEdges[0]!;
  const second = applyGameAction(free.state,"A",{type:"PLACE_FREE_ROAD",edgeId:road},now);
  expect(second.ok && second.state.phase).toBe("MAIN");
});
