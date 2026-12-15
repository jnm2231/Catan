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

it("pays each island once per player even after upgrading",()=>{
  const tile = board.hexes.find(h=>h.island===1)!;
  const [a,,b,,c] = t.hexToVertices[tile.id]!;
  const state:GameState = { ...main, vertexPieces:{
    [a!]:{kind:"city",playerId:"A"}, [b!]:{kind:"settlement",playerId:"A"},
    [c!]:{kind:"settlement",playerId:"B"} } };
  const view = projectStateForPlayer(state,"A");
  expect(view.myTotalVictoryPoints).toBe(5);
  expect(view.players[1]!.islandPoints).toBe(2);
});

it("resumes each gold choice in turn order and conserves the bank",()=>{
  const tile = board.hexes.find(h=>h.terrain==="gold")!;
  const [a,,b] = t.hexToVertices[tile.id]!;
  const state:GameState = { ...main, phase:"PRE_ROLL", vertexPieces:{
    [a!]:{kind:"city",playerId:"A"}, [b!]:{kind:"settlement",playerId:"B"} } };
  const rolled = applyGameAction(state,"A",{type:"ROLL_DICE"},now,{diceRoll:[4,tile.numberToken!-4]});
  if (!rolled.ok) throw Error(rolled.message);
  let current = rolled.state;
  const action = {type:"TAKE_GOLD", resource:"ore"} as const;
  expect(applyGameAction(current,"B",action,now).ok).toBe(false);
  for (const id of ["A","A","B"]) {
    expect(projectStateForPlayer(current,id).navigation?.goldPlayer).toBe(id);
    const next = applyGameAction(normalizeGameState(current),id,action,now);
    if (!next.ok) throw Error(next.message);
    current = next.state;
  }
  expect(current.bank.ore).toBe(rolled.state.bank.ore-3);
  expect(current.phase).toBe("MAIN");
});

it("targets only ships at sea, blocks construction and returns from a knight",()=>{
  const state:GameState = { ...main, phase:"MOVE_ROBBER", robberReturnPhase:"PRE_ROLL",
    players:{...main.players,B:{...main.players.B!,resources:main.players.A!.resources}},
    edgePieces:{ [coast.edgeId]:{kind:"ship",playerId:"B"} } };
  const result = applyGameAction(state,"A",{type:"MOVE_ROBBER",hexId:coast.seaHexId},now);
  if (!result.ok) throw Error(result.message);
  expect(result.state.robberVictimIds).toEqual(["B"]);
  expect(result.state.board.robberHexId).toBe(board.robberHexId);
  const theft = applyGameAction(result.state,"A",{type:"STEAL_RESOURCE",targetPlayerId:"B"},now,{rng:createSeededRng(1)});
  expect(theft.ok && theft.state.phase).toBe("PRE_ROLL");
  expect(shipSites({...main,board:result.state.board},"A",t)).not.toContain(coast.edgeId);
  const retire = applyGameAction(state,"A",{type:"RETIRE_PIRATE"},now);
  expect(retire.ok && retire.state.board.pirateHexId).toBeNull();
});

it("announces only the first landing on an island in the match history", () => {
  const tile = board.hexes.find(h => h.island === 1)!;
  const vertices = t.hexToVertices[tile.id]!;
  const ship = t.hexToEdges[tile.id]!.find(e => t.edgeToHexes[e]!.some(h => !land.has(h)))!;
  const a = t.edgeToVertices[ship]![0];
  const b = vertices[(vertices.indexOf(a) + 3) % 6]!;
  const state: GameState = { ...main,
    edgePieces: { [ship]: { kind: "ship", playerId: "A" } },
    players: { ...main.players, A: { ...main.players.A!,
      resources: { lumber: 1, brick: 1, wool: 1, grain: 1, ore: 0 } } } };
  const action = { type: "BUILD_SETTLEMENT", vertexId: a } as const;
  const first = applyGameAction(state, "A", action, now);
  if (!first.ok) throw Error(first.message);
  expect(first.state.events.at(-1)?.message).toContain("2 PV");
  const second = applyGameAction({ ...state, vertexPieces: { [b]: { kind: "city", playerId: "A" } } }, "A", action, now);
  if (!second.ok) throw Error(second.message);
  expect(second.state.events.at(-1)?.message).not.toContain("2 PV");
});
