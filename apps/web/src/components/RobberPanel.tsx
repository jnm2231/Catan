import { useEffect, useState } from "react";
import type {
  GameActionDto,
  PlayerViewDto,
  ResourceHandDto,
} from "@catan/protocol";
import { ResourceIcon } from "./icons/GameIcons.js";

interface RobberPanelProps {
  gameView: PlayerViewDto;
  isMyTurn: boolean;
  onSendAction: (action: GameActionDto) => void;
}

interface DiscardDrawerProps {
  gameView: PlayerViewDto;
  onSendAction: (action: GameActionDto) => void;
}

type ResourceKey = keyof ResourceHandDto;

const RESOURCE_META: readonly {
  readonly key: ResourceKey;
  readonly label: string;
}[] = [
  { key: "lumber", label: "Madera" },
  { key: "brick", label: "Arcilla" },
  { key: "wool", label: "Lana" },
  { key: "grain", label: "Trigo" },
  { key: "ore", label: "Mineral" },
];

function emptyHand(): ResourceHandDto {
  return { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
}

function countHand(hand: ResourceHandDto): number {
  return hand.lumber + hand.brick + hand.wool + hand.grain + hand.ore;
}

function RobberPawnBadge() {
  return (
    <span className="robber-banner-icon" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="12" cy="7.5" r="3.6" />
        <path d="M6.8 19.5c0-3.2 2.3-5.6 5.2-5.6s5.2 2.4 5.2 5.6Z" />
      </svg>
    </span>
  );
}

/**
 * Top-center rectangular contextual alert shown when the robber moves, waits on other discards, or picks a steal victim.
 */
export function RobberTopBanner({
  gameView,
  isMyTurn,
  onSendAction,
}: RobberPanelProps) {
  const requiredDiscard = gameView.pendingDiscards[gameView.viewerPlayerId];

  if (
    gameView.phase !== "DISCARD" &&
    gameView.phase !== "MOVE_ROBBER" &&
    gameView.phase !== "STEAL_ROBBER"
  ) {
    return null;
  }

  // Interactive local discard uses DiscardDrawer over the bottom bar instead.
  if (gameView.phase === "DISCARD" && requiredDiscard !== undefined) {
    return null;
  }

  const pendingPlayers = gameView.players.filter(
    (p) => gameView.pendingDiscards[p.playerId] !== undefined,
  );

  let subtitle = "";
  if (gameView.phase === "MOVE_ROBBER") {
    subtitle = isMyTurn ? "Mueve el ladrón" : "Esperando al ladrón...";
  } else if (gameView.phase === "DISCARD") {
    subtitle = `Esperando descartes: ${pendingPlayers
      .map((p) => `${p.name} (${gameView.pendingDiscards[p.playerId]})`)
      .join(", ")}`;
  } else {
    subtitle = isMyTurn
      ? "Elige a quién robar"
      : "El jugador activo está eligiendo a quién robar...";
  }

  return (
    <section
      className="robber-top-banner"
      data-testid="robber-panel"
      aria-live="polite"
    >
      <RobberPawnBadge />
      <div className="robber-banner-body">
        <strong className="robber-banner-title">Ladrón activo</strong>
        <p className="robber-banner-sub">{subtitle}</p>
        {gameView.phase === "STEAL_ROBBER" && isMyTurn && (
          <div className="steal-victims-row">
            {gameView.robberVictimIds.map((vId) => {
              const victim = gameView.players.find((p) => p.playerId === vId);
              if (!victim) {
                return null;
              }
              return (
                <button
                  key={vId}
                  type="button"
                  className="btn btn-secondary btn-xs"
                  data-testid={`steal-victim-${victim.name}`}
                  onClick={() =>
                    onSendAction({
                      type: "STEAL_RESOURCE",
                      targetPlayerId: vId,
                    })
                  }
                >
                  {victim.name} ({victim.resourceCount})
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Red trade-style discard drawer mounted inside the bottom HUD dock when the local player must discard cards.
 */
export function DiscardDrawer({ gameView, onSendAction }: DiscardDrawerProps) {
  const [discardHand, setDiscardHand] = useState<ResourceHandDto>(emptyHand);
  const requiredDiscard = gameView.pendingDiscards[gameView.viewerPlayerId];

  useEffect(() => {
    setDiscardHand(emptyHand());
  }, [gameView.phase, requiredDiscard]);

  if (gameView.phase !== "DISCARD" || requiredDiscard === undefined) {
    return null;
  }

  const totalCards = countHand(gameView.myResources);
  const selectedTotal = countHand(discardHand);
  const canConfirmDiscard = selectedTotal === requiredDiscard;

  const adjustDiscard = (key: ResourceKey, delta: number) => {
    setDiscardHand((prev) => {
      const nextVal = Math.max(
        0,
        Math.min(gameView.myResources[key], prev[key] + delta),
      );
      return { ...prev, [key]: nextVal };
    });
  };

  return (
    <section
      className="discard-drawer"
      data-testid="robber-panel"
      aria-label="Descartar recursos"
    >
      <div className="discard-drawer-head">
        <div>
          <h3 className="discard-drawer-title">Descartar recursos</h3>
          <p className="discard-drawer-sub">
            Tienes <strong>{totalCards}</strong> cartas. Debes descartar{" "}
            <strong>{requiredDiscard}</strong>.
          </p>
        </div>
        <span className="discard-drawer-counter">
          {selectedTotal}/{requiredDiscard}
        </span>
      </div>

      <div className="discard-cards-row">
        {RESOURCE_META.map((res) => {
          const available = gameView.myResources[res.key];
          const chosen = discardHand[res.key];
          return (
            <div
              key={res.key}
              className={`discard-res-card res-${res.key} ${
                available === 0 ? "is-empty" : ""
              }`}
            >
              <ResourceIcon kind={res.key} size={22} />
              <strong className="discard-res-label">{res.label}</strong>
              <span className="discard-res-avail">
                {available} disponibles
              </span>
              <div className="discard-stepper">
                <button
                  type="button"
                  data-testid={`discard-minus-${res.key}`}
                  aria-label={`Quitar ${res.label}`}
                  disabled={chosen <= 0}
                  onClick={() => adjustDiscard(res.key, -1)}
                >
                  −
                </button>
                <span className="discard-stepper-val">{chosen}</span>
                <button
                  type="button"
                  data-testid={`discard-plus-${res.key}`}
                  aria-label={`Añadir ${res.label}`}
                  disabled={
                    chosen >= available || selectedTotal >= requiredDiscard
                  }
                  onClick={() => adjustDiscard(res.key, 1)}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        className="btn discard-confirm-btn"
        data-testid="confirm-discard-btn"
        disabled={!canConfirmDiscard}
        onClick={() =>
          onSendAction({
            type: "DISCARD_RESOURCES",
            resources: discardHand,
          })
        }
      >
        Confirmar descarte ({selectedTotal}/{requiredDiscard})
      </button>
    </section>
  );
}
