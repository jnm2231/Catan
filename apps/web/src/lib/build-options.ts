import { SHIP_COST, BUILDING_COSTS, DEV_CARD_COST, type BuildingType } from "@catan/engine";
import type { PlayerViewDto } from "@catan/protocol";
import { RESOURCES } from "./resources.js";

export type Purchase = BuildingType | "ship" | "dev_card";
export const PROJECTS = [
  { key: "road", label: "Camino", cost: BUILDING_COSTS.road, pieces: "roads", sites: "legalRoadEdges" },
  { key: "settlement", label: "Poblado", cost: BUILDING_COSTS.settlement, pieces: "settlements", sites: "legalSettlementVertices" },
  { key: "city", label: "Ciudad", cost: BUILDING_COSTS.city, pieces: "cities", sites: "legalCityVertices" },
  { key: "dev_card", label: "Desarrollo", cost: DEV_CARD_COST },
] as const;

export function projectOptions(view: PlayerViewDto) {
  const seat = view.players.find((p) => p.playerId === view.viewerPlayerId);
  const own = view.viewerPlayerId === view.activePlayerId;
  const ship = { key: "ship", label: "Barco", cost: SHIP_COST } as const;
  const projects = view.navigation ? [PROJECTS[0], ship, ...PROJECTS.slice(1)] : PROJECTS;
  return projects.map((project) => {
    const { key, cost } = project;
    const count = key === "ship" ? view.navigation?.stock ?? 0 : key === "dev_card" ? view.devCardDeckCount : seat?.pieceSupply[project.pieces] ?? 0;
    const legal = key === "ship" ? Boolean(view.navigation?.sites.length) : key === "dev_card" ? view.canBuyDevCard : view[project.sites].length > 0;
    const free = key !== "dev_card" && view.previewTools?.freeBuild;
    const materials = RESOURCES.filter((r) => cost[r.key]).map((r) => ({
      ...r,
      needed: cost[r.key],
      missing: Math.max(0, cost[r.key] - view.myResources[r.key]),
    }));
    const missing = materials.filter((r) => r.missing > 0);
    const enabled = (key !== "ship" || free || !missing.length) && own && view.phase === "MAIN" && legal && count > 0;
    const hint = view.phase === "FINISHED" ? "Partida terminada"
      : !count ? (key === "dev_card" ? "Mazo agotado" : "Sin piezas")
      : !own ? "En tu turno"
      : view.phase === "PRE_ROLL" ? "Tira los dados"
      : view.phase !== "MAIN" ? "En la fase principal"
      : enabled ? (key === "dev_card" ? "Comprar carta" : "Elegir posición")
      : !free && missing.length ? "Necesitas " + missing.map((r) => r.missing + " de " + r.label.toLowerCase()).join(", ")
      : "Sin posición válida";
    return { ...project, enabled, hint, count, materials, free };
  });
}
