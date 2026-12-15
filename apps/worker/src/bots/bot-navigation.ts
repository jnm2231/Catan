import { buildBoardTopology, type EdgeId, type VertexId } from "@catan/geometry";
import type { BotObservation } from "./bot-board.js";

/** Multi-source maritime distances from buildable shores on unclaimed islands. */
export function planVoyage(view: BotObservation) {
  const nav = view.navigation;
  if (!nav) return;
  const me = view.viewerPlayerId;
  const graph = buildBoardTopology(view.board.hexes.map(h=>h.coord));
  const ports = new Set<VertexId>();
  const owned = new Set<number>();
  const water = new Set(view.board.hexes.filter(h=>h.terrain==="sea").map(h=>h.id));
  for (const tile of view.board.hexes) {
    if (tile.island && graph.hexToVertices[tile.id]!.some(v=>view.vertexPieces[v]?.playerId===me))
      owned.add(tile.island);
  }
  for (const tile of view.board.hexes) {
    if (!tile.island || owned.has(tile.island)) continue;
    for (const v of graph.hexToVertices[tile.id]!) {
      if (!view.vertexPieces[v] && !graph.vertexToVertices[v]!.some(n=>view.vertexPieces[n])) ports.add(v);
    }
  }
  const queue = [...ports];
  const distance = new Map(queue.map(v=>[v,0]));
  for (let i=0; i<queue.length; i++) {
    const v = queue[i]!;
    if (view.vertexPieces[v]) continue;
    for (const e of graph.vertexToEdges[v]!) {
      if (view.edgePieces[e] || !graph.edgeToHexes[e]!.some(h=>water.has(h)) ||
          graph.edgeToHexes[e]!.some(h=>h===view.board.pirateHexId)) continue;
      for (const other of graph.edgeToVertices[e]!) {
        if (distance.has(other)) continue;
        distance.set(other, distance.get(v)! + 1);
        queue.push(other);
      }
    }
  }
  const steps = (edge:EdgeId) => Math.min(...graph.edgeToVertices[edge]!.map(v=>distance.get(v) ?? Infinity));
  const threatened = (h: (typeof nav.pirateSites)[number]) =>
    graph.hexToEdges[h]!.reduce((n,e)=>{
      const p=view.edgePieces[e];
      return !p || p.kind!=="ship" ? n : n+(p.playerId===me ? -5 : 1);
    },0);
  const pirate = nav.pirateSites.filter(h=>threatened(h)>0).sort((a,b)=>threatened(b)-threatened(a))[0];
  const canSettle = [...ports].some(v=>graph.vertexToEdges[v]!.some(e=>view.edgePieces[e]?.playerId===me));
  const ship = [...nav.sites].sort((a,b)=>steps(a)-steps(b))[0];
  const shift = nav.moves.flatMap(m=>m.destinations.map(edgeId=>({from:m.from,edgeId})))
    .filter(m=>steps(m.edgeId)<steps(m.from)).sort((a,b)=>steps(a.edgeId)-steps(b.edgeId))[0];
  return { distance, ports, pirate, ship, shift, canSettle, steps };
}
