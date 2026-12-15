import { SHIP_COST } from "@catan/engine";
import type { PlayerViewDto } from "@catan/protocol";
import type { BuildMode, LocationId, MapAction, TargetMap } from "./placements.js";

const ship = { key: "ship", label: "Barco", cost: SHIP_COST } as const;

interface ClientModulePlugin {
  applies(view: PlayerViewDto): boolean;
  project(view: PlayerViewDto): typeof ship & { count: number; legal: boolean };
  targets(view: PlayerViewDto, mode: BuildMode): TargetMap | undefined;
}

// A missing result delegates to the base game. An empty map deliberately
// disables input, e.g. for a stale destination after reconnecting.
const horizons: ClientModulePlugin = {
  applies: view => Boolean(view.navigation),
  project(view) {
    return { ...ship, count: view.navigation?.stock ?? 0, legal: Boolean(view.navigation?.sites.length) };
  },
  targets(view, mode) {
    const nav = view.navigation;
    if (!nav) return;
    const targets = new Map<LocationId, MapAction>();
    if (mode === "pirate" && view.phase === "MOVE_ROBBER") {
      for (const hexId of nav.pirateSites) targets.set(hexId, { type: "MOVE_ROBBER", hexId });
      return targets;
    }
    if (mode === "ship") {
      const type = view.phase === "ROAD_BUILDING" ? "PLACE_FREE_ROAD"
        : view.phase === "MAIN" ? "BUILD_ROAD"
        : view.setupSubStep === "PLACE_ROAD" ? "PLACE_INITIAL_ROAD" : undefined;
      if (type) for (const edgeId of nav.sites) targets.set(edgeId, { type, edgeId, ship: true });
      return targets;
    }
    if (view.phase !== "MAIN" || !(mode === "move" || mode.startsWith("E:"))) return;
    for (const { from, destinations } of nav.moves) {
      if (mode === "move") targets.set(from, { type: "MOVE_SHIP", edgeId: from, from });
      if (mode === from) {
        for (const edgeId of destinations) targets.set(edgeId, { type: "MOVE_SHIP", from, edgeId });
      }
    }
    return targets;
  },
};

export function clientModules(view: PlayerViewDto) {
  return [horizons].filter(plugin => plugin.applies(view));
}
