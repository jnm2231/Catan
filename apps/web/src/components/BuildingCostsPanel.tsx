import { Fragment } from "react";
import type { PlayerViewDto, ResourceHandDto } from "@catan/protocol";
import type { BuildMode } from "./board/HexBoard.js";
import {
  BuildingIcon,
  type BuildingIconKind,
  ResourceIcon,
  type ResourceIconKind,
} from "./icons/GameIcons.js";

interface BuildingCostsPanelProps {
  gameView: PlayerViewDto | null;
  isMyTurn: boolean;
  buildMode: BuildMode;
  canBuildRoad: boolean;
  canBuildSettlement: boolean;
  canBuildCity: boolean;
  onToggleBuildMode: (mode: Exclude<BuildMode, "none">) => void;
  onBuyDevCard: () => void;
}

interface CostGroup {
  readonly kind: ResourceIconKind;
  readonly count: number;
}

interface CostItem {
  readonly key: "road" | "settlement" | "city" | "dev_card";
  readonly title: string;
  readonly icon: BuildingIconKind;
  readonly subtitle: string;
  readonly formula: readonly CostGroup[];
  readonly testId: string;
}

const COST_ITEMS: readonly CostItem[] = [
  {
    key: "road",
    title: "Camino",
    icon: "road",
    subtitle: "1 Madera + 1 Arcilla",
    formula: [
      { kind: "lumber", count: 1 },
      { kind: "brick", count: 1 },
    ],
    testId: "build-road-btn",
  },
  {
    key: "settlement",
    title: "Poblado",
    icon: "settlement",
    subtitle: "1 Mad. + 1 Arc. + 1 Lan. + 1 Tri. (+1 PV)",
    formula: [
      { kind: "lumber", count: 1 },
      { kind: "brick", count: 1 },
      { kind: "wool", count: 1 },
      { kind: "grain", count: 1 },
    ],
    testId: "build-settlement-btn",
  },
  {
    key: "city",
    title: "Ciudad",
    icon: "city",
    subtitle: "2 Trigo + 3 Mineral (+1 PV)",
    formula: [
      { kind: "grain", count: 2 },
      { kind: "ore", count: 3 },
    ],
    testId: "build-city-btn",
  },
  {
    key: "dev_card",
    title: "Desarrollo",
    icon: "dev_card",
    subtitle: "1 Lana + 1 Trigo + 1 Mineral",
    formula: [
      { kind: "wool", count: 1 },
      { kind: "grain", count: 1 },
      { kind: "ore", count: 1 },
    ],
    testId: "buy-dev-card-btn",
  },
];

function coversCost(
  hand: ResourceHandDto,
  formula: readonly CostGroup[],
): boolean {
  return formula.every((group) => hand[group.kind] >= group.count);
}

export function BuildingCostsPanel({
  gameView,
  isMyTurn,
  buildMode,
  canBuildRoad,
  canBuildSettlement,
  canBuildCity,
  onToggleBuildMode,
  onBuyDevCard,
}: BuildingCostsPanelProps) {
  const meInGame = gameView
    ? gameView.players.find((p) => p.playerId === gameView.viewerPlayerId)
    : undefined;

  return (
    <section className="hud-build-row costs-panel" data-testid="build-panel">
      <div className="costs-action-grid">
        {COST_ITEMS.map((item) => {
          const hasResources = gameView
            ? coversCost(gameView.myResources, item.formula)
            : false;

          let enabled = false;
          let isActive = false;
          let countNumber = 0;
          let countTitle = "";

          if (item.key === "dev_card") {
            const deckCount = gameView?.devCardDeckCount ?? 25;
            countNumber = deckCount;
            countTitle = `${deckCount} en el mazo`;
            enabled = Boolean(gameView?.canBuyDevCard);
          } else {
            const supplyCount = meInGame
              ? item.key === "road"
                ? meInGame.pieceSupply.roads
                : item.key === "settlement"
                  ? meInGame.pieceSupply.settlements
                  : meInGame.pieceSupply.cities
              : item.key === "road"
                ? 15
                : item.key === "settlement"
                  ? 5
                  : 4;
            countNumber = supplyCount;
            countTitle = `${supplyCount} disponibles`;
            enabled =
              item.key === "road"
                ? canBuildRoad
                : item.key === "settlement"
                  ? canBuildSettlement
                  : canBuildCity;
            isActive = buildMode === item.key;
          }

          const stateHint = isActive
            ? "Cancelar modo"
            : enabled
              ? "Disponible"
              : !isMyTurn
                ? "En tu turno"
                : !hasResources && !gameView?.previewTools?.freeBuild
                  ? "Recursos insuficientes"
                  : "No disponible";

          return (
            <button
              key={item.key}
              type="button"
              data-testid={item.testId}
              disabled={!enabled}
              aria-pressed={item.key !== "dev_card" ? isActive : undefined}
              title={`${item.title}: ${item.subtitle} · ${countTitle} (${stateHint})`}
              className={`cost-action-card ${enabled ? "is-available" : ""} ${isActive ? "is-active" : ""}`}
              onClick={() => {
                if (item.key === "dev_card") {
                  onBuyDevCard();
                } else {
                  onToggleBuildMode(item.key);
                }
              }}
            >
              <div className="cost-action-head">
                <span className="cost-card-icon">
                  <BuildingIcon kind={item.icon} size={16} />
                </span>
                <strong className="cost-action-title">{item.title}</strong>
                <span
                  className="cost-action-supply"
                  data-testid={
                    item.key === "dev_card" ? "dev-deck-count" : undefined
                  }
                  title={countTitle}
                >
                  {countNumber}
                </span>
              </div>

              <div className="cost-formula" aria-hidden="true">
                {item.formula.map((group, gIdx) => (
                  <Fragment key={`${item.key}-${group.kind}`}>
                    {gIdx > 0 && <span className="cost-plus">+</span>}
                    <span className="cost-icon-cluster">
                      {Array.from({ length: group.count }, (_, idx) => (
                        <ResourceIcon
                          key={`${group.kind}-${idx}`}
                          kind={group.kind}
                          size={15}
                        />
                      ))}
                    </span>
                  </Fragment>
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
