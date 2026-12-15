import type { EdgeId, HexId, VertexId } from "@catan/geometry";
import type { GameActionDto, PlayerViewDto } from "@catan/protocol";

export type BoardSelection = { kind: "vertex"; id: VertexId } | { kind: "edge"; id: EdgeId } | null;
export type BuildMode = "none" | "pirate" | "ship" | "move" | EdgeId | "road" | "settlement" | "city";
type MapAction = Extract<GameActionDto, { edgeId: EdgeId } | { vertexId: VertexId } | { hexId: HexId }>;
export type LocationId = EdgeId | VertexId | HexId;

export const PLACEMENT_NAMES = {
  MOVE_SHIP: "Mover barco",
  PLACE_INITIAL_SETTLEMENT: "Colocar poblado",
  PLACE_INITIAL_ROAD: "Colocar camino",
  PLACE_FREE_ROAD: "Colocar camino",
  BUILD_ROAD: "Construir camino",
  BUILD_SETTLEMENT: "Construir poblado",
  BUILD_CITY: "Construir ciudad",
  MOVE_ROBBER: "Mover ladrón",
} satisfies Record<MapAction["type"], string>;

export type TargetMap = ReadonlyMap<LocationId, MapAction>;

/** Project the authorised actions into targets. Never infer legality from the artwork. */
export function placementTargets(view: PlayerViewDto | null, mode: BuildMode): TargetMap {
  const targets = new Map<LocationId, MapAction>();
  if (!view || view.activePlayerId !== view.viewerPlayerId) return targets;
  if (mode === "ship") {
    const type = view.phase === "ROAD_BUILDING" ? "PLACE_FREE_ROAD" : view.phase === "MAIN" ? "BUILD_ROAD" : "PLACE_INITIAL_ROAD";
    for (const edgeId of view.navigation?.sites ?? []) targets.set(edgeId, { type, edgeId, ship: true });
    return targets;
  }
  for (const { from, destinations } of view.navigation?.moves ?? []) {
    if (mode === "move") targets.set(from,{ type:"MOVE_SHIP", edgeId:from, from });
    if (mode === from) for (const edgeId of destinations) targets.set(edgeId,{ type:"MOVE_SHIP", from, edgeId });
  }
  if (view.phase === "SETUP_FORWARD" || view.phase === "SETUP_REVERSE") {
    if (view.setupSubStep === "PLACE_SETTLEMENT") {
      for (const vertexId of view.legalVertices) targets.set(vertexId, { type: "PLACE_INITIAL_SETTLEMENT", vertexId });
    } else if (view.setupSubStep === "PLACE_ROAD") {
      for (const edgeId of view.legalEdges) targets.set(edgeId, { type: "PLACE_INITIAL_ROAD", edgeId });
    }
  } else if (view.phase === "MOVE_ROBBER") {
    for (const hexId of (mode === "pirate" ? view.navigation?.pirateSites ?? [] : view.legalRobberHexes)) targets.set(hexId, { type: "MOVE_ROBBER", hexId });
  } else if (view.phase === "ROAD_BUILDING") {
    for (const edgeId of view.legalRoadEdges) targets.set(edgeId, { type: "PLACE_FREE_ROAD", edgeId });
  } else if (view.phase === "MAIN") {
    switch (mode) {
      case "settlement":
        for (const vertexId of view.legalSettlementVertices) targets.set(vertexId, { type: "BUILD_SETTLEMENT", vertexId });
        break;
      case "city":
        for (const vertexId of view.legalCityVertices) targets.set(vertexId, { type: "BUILD_CITY", vertexId });
        break;
      case "road":
        for (const edgeId of view.legalRoadEdges) targets.set(edgeId, { type: "BUILD_ROAD", edgeId });
        break;
    }
  }
  return targets;
}
