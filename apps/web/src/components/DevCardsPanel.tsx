import { useState } from "react";
import type {
  DevCardTypeDto,
  GameActionDto,
  PlayerViewDto,
  ResourceHandDto,
} from "@catan/protocol";
import { SectionIcon } from "./icons/GameIcons.js";

interface DevCardsPanelProps {
  gameView: PlayerViewDto;
  isMyTurn: boolean;
  onSendAction: (action: GameActionDto) => void;
}

type ResourceKey = keyof ResourceHandDto;

const RESOURCE_OPTIONS: readonly { readonly key: ResourceKey; readonly label: string }[] = [
  { key: "lumber", label: "Madera" },
  { key: "brick", label: "Arcilla" },
  { key: "wool", label: "Lana" },
  { key: "grain", label: "Trigo" },
  { key: "ore", label: "Mineral" },
];

const DEV_CARD_LABELS: Readonly<Record<DevCardTypeDto, string>> = {
  knight: "Caballero",
  victory_point: "Punto de Victoria (+1 PV oculto)",
  road_building: "Construcción de Carreteras",
  year_of_plenty: "Año de la Abundancia",
  monopoly: "Monopolio",
};

export function DevCardsPanel({
  gameView,
  isMyTurn,
  onSendAction,
}: DevCardsPanelProps) {
  const [yopRes1, setYopRes1] = useState<ResourceKey>("ore");
  const [yopRes2, setYopRes2] = useState<ResourceKey>("grain");
  const [monoRes, setMonoRes] = useState<ResourceKey>("lumber");

  if (
    gameView.phase !== "PRE_ROLL" &&
    gameView.phase !== "MAIN" &&
    gameView.phase !== "ROAD_BUILDING"
  ) {
    return null;
  }

  const cards = gameView.myDevCards;
  const playableKnight = cards.some(
    (c) => c.kind === "knight" && c.boughtTurn < gameView.turnNumber,
  );
  const playableRoadBuilding = cards.some(
    (c) => c.kind === "road_building" && c.boughtTurn < gameView.turnNumber,
  );
  const playableYop = cards.some(
    (c) => c.kind === "year_of_plenty" && c.boughtTurn < gameView.turnNumber,
  );
  const playableMonopoly = cards.some(
    (c) => c.kind === "monopoly" && c.boughtTurn < gameView.turnNumber,
  );

  const canPlayNonKnight =
    isMyTurn && gameView.phase === "MAIN" && !gameView.playedDevCardThisTurn;
  const canPlayKnight =
    isMyTurn &&
    (gameView.phase === "PRE_ROLL" || gameView.phase === "MAIN") &&
    !gameView.playedDevCardThisTurn;

  return (
    <section className="lobby-card compact-card" data-testid="dev-cards-panel">
      <div
        className="room-title-row"
        style={{ justifyContent: "space-between", marginBottom: "0.5rem" }}
      >
        <span className="panel-heading-row">
          <SectionIcon kind="dev_card" size={18} />
          <h3 className="panel-section-title">Carta de desarrollo</h3>
        </span>
        <span className="roll-pill" data-testid="dev-deck-count">
          Mazo: {gameView.devCardDeckCount}
        </span>
      </div>

      <button
        type="button"
        className="build-option-btn dev-buy-btn"
        data-testid="buy-dev-card-btn"
        disabled={!gameView.canBuyDevCard}
        onClick={() => onSendAction({ type: "BUY_DEV_CARD" })}
        style={{ marginBottom: cards.length > 0 ? "0.5rem" : 0 }}
      >
        <span className="build-option-head">
          <strong>Comprar carta de desarrollo</strong>
          <span>{gameView.devCardDeckCount} en mazo</span>
        </span>
        <span className="build-option-cost">1 Lana + 1 Trigo + 1 Mineral</span>
      </button>

      {cards.length > 0 && (
        <div className="dev-cards-list">
          {cards.map((card) => {
            const isFresh =
              card.kind !== "victory_point" &&
              card.boughtTurn >= gameView.turnNumber;
            return (
              <div key={card.id} className="dev-card-item">
                <span>{DEV_CARD_LABELS[card.kind]}</span>
                {isFresh && <span className="roll-pill">Turno sig.</span>}
              </div>
            );
          })}

          {(playableKnight ||
            playableRoadBuilding ||
            playableYop ||
            playableMonopoly) && (
            <div className="dev-play-actions">
              {playableKnight && (
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  data-testid="play-knight-btn"
                  disabled={!canPlayKnight}
                  onClick={() => onSendAction({ type: "PLAY_KNIGHT" })}
                >
                  Jugar Caballero
                </button>
              )}

              {playableRoadBuilding && (
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  data-testid="play-road-building-btn"
                  disabled={!canPlayNonKnight}
                  onClick={() => onSendAction({ type: "PLAY_ROAD_BUILDING" })}
                >
                  Jugar Carreteras (2 gratis)
                </button>
              )}

              {playableYop && (
                <div className="dev-param-row">
                  <select
                    value={yopRes1}
                    aria-label="Primer recurso Abundancia"
                    onChange={(e) => setYopRes1(e.target.value as ResourceKey)}
                  >
                    {RESOURCE_OPTIONS.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={yopRes2}
                    aria-label="Segundo recurso Abundancia"
                    onChange={(e) => setYopRes2(e.target.value as ResourceKey)}
                  >
                    {RESOURCE_OPTIONS.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    data-testid="play-year-of-plenty-btn"
                    disabled={!canPlayNonKnight}
                    onClick={() =>
                      onSendAction({
                        type: "PLAY_YEAR_OF_PLENTY",
                        resources: [yopRes1, yopRes2],
                      })
                    }
                  >
                    Abundancia
                  </button>
                </div>
              )}

              {playableMonopoly && (
                <div className="dev-param-row">
                  <select
                    value={monoRes}
                    aria-label="Recurso Monopolio"
                    onChange={(e) => setMonoRes(e.target.value as ResourceKey)}
                  >
                    {RESOURCE_OPTIONS.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    data-testid="play-monopoly-btn"
                    disabled={!canPlayNonKnight}
                    onClick={() =>
                      onSendAction({
                        type: "PLAY_MONOPOLY",
                        resource: monoRes,
                      })
                    }
                  >
                    Monopolio
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
