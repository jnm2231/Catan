import { useEffect, useState } from "react";
import type {
  DevCardTypeDto,
  GameActionDto,
  PlayerDevCardDto,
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

const RESOURCE_OPTIONS: readonly {
  readonly key: ResourceKey;
  readonly label: string;
}[] = [
  { key: "lumber", label: "Madera" },
  { key: "brick", label: "Arcilla" },
  { key: "wool", label: "Lana" },
  { key: "grain", label: "Trigo" },
  { key: "ore", label: "Mineral" },
];

interface CardMeta {
  readonly title: string;
  readonly shortTitle: string;
  readonly description: string;
  readonly categoryLabel: string;
}

/**
 * Metadata registry for playable hand cards (reusable for future Cities & Knights progress cards).
 */
const DEV_CARD_CATALOG: Readonly<Record<DevCardTypeDto, CardMeta>> = {
  knight: {
    title: "Caballero",
    shortTitle: "Caballero",
    categoryLabel: "Desarrollo · Acción",
    description:
      "Mueve al ladrón a otra loseta terrestre y roba 1 carta al azar a un jugador adyacente. Suma +1 a tu ejército.",
  },
  victory_point: {
    title: "Punto de Victoria",
    shortTitle: "Punto de victoria",
    categoryLabel: "Desarrollo · Pasiva",
    description:
      "Otorga +1 PV oculto de inmediato. Se contabiliza automáticamente para alcanzar la victoria reglamentaria.",
  },
  road_building: {
    title: "Construcción de Carreteras",
    shortTitle: "Carreteras",
    categoryLabel: "Desarrollo · Acción",
    description:
      "Coloca hasta 2 caminos gratis en cualquier arista legal conectada a tu red.",
  },
  year_of_plenty: {
    title: "Año de la Abundancia",
    shortTitle: "Año de abundancia",
    categoryLabel: "Desarrollo · Acción",
    description:
      "Toma inmediatamente 2 cartas de recurso cualesquiera del banco (iguales o distintas).",
  },
  monopoly: {
    title: "Monopolio",
    shortTitle: "Monopolio",
    categoryLabel: "Desarrollo · Acción",
    description:
      "Elige un recurso: todos los demás jugadores deben entregarte todas las cartas de ese tipo que posean.",
  },
};

interface CardPlayStatus {
  readonly playable: boolean;
  readonly pillLabel: string;
  readonly reason: string;
}

function getCardPlayStatus(
  card: PlayerDevCardDto,
  gameView: PlayerViewDto,
  isMyTurn: boolean,
): CardPlayStatus {
  if (card.kind === "victory_point") {
    return {
      playable: false,
      pillLabel: "+1 PV · Pasiva",
      reason: "Las cartas de Punto de Victoria son pasivas y suman automáticamente al total.",
    };
  }
  if (card.boughtTurn >= gameView.turnNumber) {
    return {
      playable: false,
      pillLabel: "Comprada este turno",
      reason: "No puedes jugar una carta de desarrollo en el mismo turno en que la compras.",
    };
  }
  if (gameView.playedDevCardThisTurn) {
    return {
      playable: false,
      pillLabel: "1 carta / turno",
      reason: "Ya has jugado una carta de desarrollo durante este turno.",
    };
  }
  if (gameView.phase === "FINISHED") {
    return {
      playable: false,
      pillLabel: "Finalizada",
      reason: "La partida ya ha finalizado.",
    };
  }
  if (!isMyTurn) {
    return {
      playable: false,
      pillLabel: "En tu turno",
      reason: "Solo puedes jugar cartas de desarrollo durante tu propio turno.",
    };
  }
  if (card.kind === "knight") {
    const canKnight =
      gameView.phase === "PRE_ROLL" || gameView.phase === "MAIN";
    return canKnight
      ? {
          playable: true,
          pillLabel: "Disponible",
          reason: "Puedes jugarla ahora (antes o después de tirar los dados).",
        }
      : {
          playable: false,
          pillLabel: "No disponible",
          reason: "Resuelve la acción actual antes de jugar un Caballero.",
        };
  }
  if (gameView.phase === "PRE_ROLL") {
    return {
      playable: false,
      pillLabel: "Tras tirar dados",
      reason: "Tira primero los dados para usar esta carta en la fase principal.",
    };
  }
  if (gameView.phase !== "MAIN") {
    return {
      playable: false,
      pillLabel: "No disponible",
      reason: "Solo puede jugarse durante la fase principal de tu turno.",
    };
  }
  return {
    playable: true,
    pillLabel: "Disponible",
    reason: "Lista para utilizar durante tu fase principal.",
  };
}

export function DevCardsPanel({
  gameView,
  isMyTurn,
  onSendAction,
}: DevCardsPanelProps) {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [yopRes1, setYopRes1] = useState<ResourceKey>("ore");
  const [yopRes2, setYopRes2] = useState<ResourceKey>("grain");
  const [monoRes, setMonoRes] = useState<ResourceKey>("lumber");

  const cards = gameView.myDevCards;
  const myKnightsPlayed =
    gameView.players.find((p) => p.playerId === gameView.viewerPlayerId)
      ?.knightsPlayed ?? 0;

  const playedKnightCards = Array.from(
    { length: myKnightsPlayed },
    (_, idx) => ({
      id: `played-knight-${idx}`,
      kind: "knight" as const,
      boughtTurn: 0,
      isPlayedKnight: true as const,
    }),
  );

  const selectedUnplayed = selectedCardId
    ? cards.find((c) => c.id === selectedCardId) ?? null
    : null;
  const selectedPlayed = selectedCardId
    ? playedKnightCards.find((c) => c.id === selectedCardId) ?? null
    : null;
  const selectedCard = selectedUnplayed ?? selectedPlayed;

  useEffect(() => {
    if (selectedCardId && !selectedCard) {
      setSelectedCardId(null);
    }
  }, [selectedCardId, selectedCard]);

  useEffect(() => {
    if (!selectedCard) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedCardId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedCard]);

  if (
    gameView.phase === "SETUP_FORWARD" ||
    gameView.phase === "SETUP_REVERSE"
  ) {
    return null;
  }

  const selectedIsPlayed = selectedPlayed !== null;
  const selectedMeta = selectedCard
    ? DEV_CARD_CATALOG[selectedCard.kind]
    : null;
  const selectedStatus = selectedCard
    ? selectedIsPlayed
      ? {
          playable: false,
          pillLabel: "Jugada · Ejército",
          reason: `Caballero ya utilizado. Cuenta hacia Gran Ejército (${myKnightsPlayed} jugado${myKnightsPlayed === 1 ? "" : "s"}).`,
        }
      : getCardPlayStatus(selectedCard, gameView, isMyTurn)
    : null;

  const handlePlayAction = (action: GameActionDto) => {
    onSendAction(action);
    setSelectedCardId(null);
  };

  const totalVisibleCards = cards.length + playedKnightCards.length;

  return (
    <section
      className="lobby-card compact-card dev-hand-panel"
      data-testid="dev-cards-panel"
    >
      <div
        className="room-title-row"
        style={{ justifyContent: "space-between", marginBottom: "0.45rem" }}
      >
        <span className="panel-heading-row">
          <SectionIcon kind="dev_card" size={18} />
          <h3 className="panel-section-title">Mis cartas de desarrollo</h3>
        </span>
        <span className="roll-pill">
          {cards.length} en mano
          {myKnightsPlayed > 0 ? ` · ${myKnightsPlayed} cab.` : ""}
        </span>
      </div>

      {totalVisibleCards === 0 ? (
        <div className="dev-hand-empty">
          <span>Sin cartas en mano. Cómpralas desde el panel de costes.</span>
        </div>
      ) : (
        <>
          <div className="dev-hand-strip" role="list">
            {cards.map((card) => {
              const meta = DEV_CARD_CATALOG[card.kind];
              const status = getCardPlayStatus(card, gameView, isMyTurn);
              return (
                <button
                  key={card.id}
                  type="button"
                  role="listitem"
                  data-testid={`dev-card-${card.kind}`}
                  className={`dev-physical-card ${status.playable ? "is-playable" : "is-locked"}`}
                  onClick={() => setSelectedCardId(card.id)}
                >
                  <div className="dev-card-art-placeholder" aria-hidden="true">
                    <span>Ilustración</span>
                    <span>de la carta</span>
                  </div>
                  <strong className="dev-physical-title">
                    {meta.shortTitle}
                  </strong>
                  <span
                    className={`dev-card-status-pill ${
                      status.playable ? "is-ready" : ""
                    }`}
                  >
                    {status.pillLabel}
                  </span>
                </button>
              );
            })}

            {playedKnightCards.map((card) => (
              <button
                key={card.id}
                type="button"
                role="listitem"
                data-testid="dev-card-knight-played"
                className="dev-physical-card is-played"
                onClick={() => setSelectedCardId(card.id)}
              >
                <div className="dev-card-art-placeholder" aria-hidden="true">
                  <span>Ilustración</span>
                  <span>de la carta</span>
                </div>
                <strong className="dev-physical-title">Caballero</strong>
                <span className="dev-card-status-pill is-played-pill">
                  Jugada · Ejército
                </span>
              </button>
            ))}
          </div>
          <p className="dev-hand-hint">
            Pulsa una carta para ampliarla
            {cards.length > 0 ? " y usarla" : ""}
            {totalVisibleCards > 3 ? " · Desplazamiento horizontal" : ""}
          </p>
        </>
      )}

      {selectedCard && selectedMeta && selectedStatus && (
        <div
          className="dev-card-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dev-modal-title"
          onClick={() => setSelectedCardId(null)}
        >
          <div
            className="dev-card-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="dev-card-modal-header">
              <span className="roll-pill">{selectedMeta.categoryLabel}</span>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() => setSelectedCardId(null)}
              >
                Cerrar
              </button>
            </div>

            <div className="dev-card-modal-art">
              <span>Ilustración de la carta</span>
            </div>

            <h4 id="dev-modal-title" className="dev-card-modal-title">
              {selectedMeta.title}
            </h4>
            <p className="dev-card-modal-desc">{selectedMeta.description}</p>

            <div
              className={`dev-card-modal-status ${
                selectedStatus.playable ? "is-ready" : ""
              }`}
            >
              <strong>{selectedStatus.pillLabel}</strong>
              <span>{selectedStatus.reason}</span>
            </div>

            {!selectedIsPlayed && selectedCard.kind === "knight" && (
              <button
                type="button"
                className="btn btn-secondary"
                data-testid="play-knight-btn"
                disabled={!selectedStatus.playable}
                onClick={() => handlePlayAction({ type: "PLAY_KNIGHT" })}
              >
                Jugar Caballero
              </button>
            )}

            {selectedCard.kind === "road_building" && (
              <button
                type="button"
                className="btn btn-secondary"
                data-testid="play-road-building-btn"
                disabled={!selectedStatus.playable}
                onClick={() =>
                  handlePlayAction({ type: "PLAY_ROAD_BUILDING" })
                }
              >
                Jugar Carreteras (2 gratis)
              </button>
            )}

            {selectedCard.kind === "year_of_plenty" && (
              <div className="dev-modal-controls">
                <div className="dev-param-row">
                  <select
                    value={yopRes1}
                    aria-label="Primer recurso Abundancia"
                    disabled={!selectedStatus.playable}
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
                    disabled={!selectedStatus.playable}
                    onChange={(e) => setYopRes2(e.target.value as ResourceKey)}
                  >
                    {RESOURCE_OPTIONS.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  data-testid="play-year-of-plenty-btn"
                  disabled={!selectedStatus.playable}
                  onClick={() =>
                    handlePlayAction({
                      type: "PLAY_YEAR_OF_PLENTY",
                      resources: [yopRes1, yopRes2],
                    })
                  }
                >
                  Jugar Año de la Abundancia
                </button>
              </div>
            )}

            {selectedCard.kind === "monopoly" && (
              <div className="dev-modal-controls">
                <select
                  value={monoRes}
                  aria-label="Recurso Monopolio"
                  disabled={!selectedStatus.playable}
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
                  className="btn btn-secondary"
                  data-testid="play-monopoly-btn"
                  disabled={!selectedStatus.playable}
                  onClick={() =>
                    handlePlayAction({
                      type: "PLAY_MONOPOLY",
                      resource: monoRes,
                    })
                  }
                >
                  Jugar Monopolio
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
