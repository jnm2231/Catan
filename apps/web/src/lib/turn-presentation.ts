import type { PlayerViewDto } from "@catan/protocol";
import type { BuildMode } from "./placements.js";
import { emptyHand, type Hand } from "./exchange.js";

type Phase = PlayerViewDto["phase"];
type Event = PlayerViewDto["events"][number];

export function isSetup(phase: Phase) {
  return phase === "SETUP_FORWARD" || phase === "SETUP_REVERSE";
}

/** Short prompts belong to the turn, independently of the most recent event. */
export function turnInstruction(view: Pick<PlayerViewDto, "phase" | "setupSubStep" | "freeRoadsRemaining" |
  "navigation" | "pendingDiscards" | "viewerPlayerId" | "activePlayerId">, build: BuildMode) {
  if (build === "pirate") return "Mueve el pirata";
  if (build === "ship") return "Coloca un barco";
  if (build === "move") return "Elige un barco";
  if (build.startsWith("E:")) return "Elige el destino";
  const mine = view.activePlayerId === view.viewerPlayerId;
  switch (view.phase) {
    case "SETUP_FORWARD":
    case "SETUP_REVERSE":
      if (view.setupSubStep === "PLACE_ROAD") return mine ? "Coloca un camino" : "Camino inicial";
      return (mine ? "Coloca el " : "") + (view.phase === "SETUP_FORWARD" ? "1.er poblado" : "2.º poblado");
    case "PRE_ROLL": return mine ? "Tirar dados" : "Va a tirar los dados";
    case "MAIN":
      if (build === "city") return "Mejora un poblado";
      if (build === "settlement") return "Coloca un poblado";
      if (build === "road") return "Coloca un camino";
      return "Fase principal";
    case "ROAD_BUILDING":
      if (view.navigation) return view.freeRoadsRemaining === 1 ? "Un tramo gratis" : "Dos tramos gratis";
      return view.freeRoadsRemaining === 1 ? "Un camino gratis" : "Dos caminos gratis";
    case "GOLD": return "Eligiendo recursos de oro";
    case "DISCARD": {
      const remaining = Object.keys(view.pendingDiscards).length;
      return remaining === 1 ? "Falta un descarte" : `Faltan ${remaining} descartes`;
    }
    case "MOVE_ROBBER":
      if (view.navigation) return mine ? "Ladrón o pirata" : "Eligiendo ladrón o pirata";
      return mine ? "Mueve el ladrón" : "Moviendo el ladrón";
    case "STEAL_ROBBER": return mine ? "Elige a quién robar" : "Eligiendo a quién robar";
    case "FINISHED": return "Fin de partida";
  }
}

export function productionByPlayer(records: PlayerViewDto["lastProduction"]) {
  const byPlayer = new Map<string, Hand>();
  for (const { resource, payouts } of records) {
    for (const [playerId, amount] of Object.entries(payouts)) {
      if (amount <= 0) continue;
      const gains = byPlayer.get(playerId) ?? emptyHand();
      gains[resource] += amount;
      byPlayer.set(playerId, gains);
    }
  }
  return byPlayer;
}

/** Important changes at the same revision take precedence over a placement beneath them. */
export function recentEvent(events: readonly Event[]) {
  const last = events.at(-1);
  if (!last) return;
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]!;
    if (event.revision !== last.revision) break;
    if (["GAME_WON", "LONGEST_ROAD_CHANGED", "LARGEST_ARMY_CHANGED"].includes(event.type)) return event;
  }
  return last;
}

/** Traverse the server's bounded window backwards without assuming the match starts in that window. */
export function historyByTurn(events: readonly Event[], current: number) {
  const turns = new Map<number, Event[]>();
  let number = current;
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]!;
    const items = turns.get(number) ?? [];
    items.push(event);
    turns.set(number, items);
    if (event.type === "TURN_ENDED") number = Math.max(0, number - 1);
    else if (event.type === "SETUP_COMPLETED") number = 0;
  }
  return turns;
}
