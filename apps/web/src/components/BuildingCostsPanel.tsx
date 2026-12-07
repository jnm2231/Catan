import { Fragment } from "react";
import {
  BuildingIcon,
  type BuildingIconKind,
  ResourceIcon,
  type ResourceIconKind,
} from "./icons/GameIcons.js";

interface CostGroup {
  readonly kind: ResourceIconKind;
  readonly count: number;
}

interface CostItem {
  readonly key: string;
  readonly title: string;
  readonly icon: BuildingIconKind;
  readonly subtitle: string;
  readonly formula: readonly CostGroup[];
}

const BUILDING_COSTS: readonly CostItem[] = [
  {
    key: "road",
    title: "Camino",
    icon: "road",
    subtitle: "1 Madera + 1 Arcilla",
    formula: [
      { kind: "lumber", count: 1 },
      { kind: "brick", count: 1 },
    ],
  },
  {
    key: "settlement",
    title: "Poblado",
    icon: "settlement",
    subtitle: "1 Madera + 1 Arcilla + 1 Lana + 1 Trigo",
    formula: [
      { kind: "lumber", count: 1 },
      { kind: "brick", count: 1 },
      { kind: "wool", count: 1 },
      { kind: "grain", count: 1 },
    ],
  },
  {
    key: "city",
    title: "Ciudad",
    icon: "city",
    subtitle: "2 Trigo + 3 Mineral",
    formula: [
      { kind: "grain", count: 2 },
      { kind: "ore", count: 3 },
    ],
  },
  {
    key: "dev_card",
    title: "Carta de desarrollo",
    icon: "dev_card",
    subtitle: "1 Lana + 1 Trigo + 1 Mineral",
    formula: [
      { kind: "wool", count: 1 },
      { kind: "grain", count: 1 },
      { kind: "ore", count: 1 },
    ],
  },
];

export function BuildingCostsPanel() {
  return (
    <section
      className="lobby-card compact-card costs-panel"
      data-testid="building-costs-panel"
    >
      <h3 className="panel-section-title" style={{ marginBottom: "0.55rem" }}>
        Costes de construcción
      </h3>
      <div className="costs-grid">
        {BUILDING_COSTS.map((item) => (
          <div key={item.key} className="cost-card">
            <div className="cost-card-head">
              <span className="cost-card-icon">
                <BuildingIcon kind={item.icon} size={22} />
              </span>
              <div className="cost-card-titles">
                <strong>{item.title}</strong>
                <span>{item.subtitle}</span>
              </div>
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
                        size={19}
                      />
                    ))}
                  </span>
                </Fragment>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
