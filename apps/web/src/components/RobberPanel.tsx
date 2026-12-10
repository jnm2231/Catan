import { useEffect, useState } from "react";
import type {
  GameActionDto,
  PlayerViewDto,
  ResourceHandDto,
} from "@catan/protocol";

interface RobberPanelProps {
  gameView: PlayerViewDto;
  isMyTurn: boolean;
  onSendAction: (action: GameActionDto) => void;
}

type ResourceKey = keyof ResourceHandDto;

const RESOURCE_META: readonly {
  readonly key: ResourceKey;
  readonly short: string;
  readonly label: string;
}[] = [
  { key: "lumber", short: "Mad", label: "Madera" },
  { key: "brick", short: "Arc", label: "Arcilla" },
  { key: "wool", short: "Lan", label: "Lana" },
  { key: "grain", short: "Tri", label: "Trigo" },
  { key: "ore", short: "Min", label: "Mineral" },
];

function emptyHand(): ResourceHandDto {
  return { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
}

function countHand(hand: ResourceHandDto): number {
  return hand.lumber + hand.brick + hand.wool + hand.grain + hand.ore;
}

export function RobberPanel({
  gameView,
  isMyTurn,
  onSendAction,
}: RobberPanelProps) {
  const [discardHand, setDiscardHand] = useState<ResourceHandDto>(emptyHand);

  const requiredDiscard = gameView.pendingDiscards[gameView.viewerPlayerId];

  useEffect(() => {
    setDiscardHand(emptyHand());
  }, [gameView.phase, requiredDiscard]);

  if (
    gameView.phase !== "DISCARD" &&
    gameView.phase !== "MOVE_ROBBER" &&
    gameView.phase !== "STEAL_ROBBER"
  ) {
    return null;
  }

  const pendingPlayers = gameView.players.filter(
    (p) => gameView.pendingDiscards[p.playerId] !== undefined,
  );
  const selectedTotal = countHand(discardHand);
  const canConfirmDiscard =
    requiredDiscard !== undefined && selectedTotal === requiredDiscard;

  const adjustDiscard = (key: ResourceKey, delta: number) => {
    setDiscardHand((prev) => {
      const nextVal = Math.max(
        0,
        Math.min(gameView.myResources[key], prev[key] + delta),
      );
      return { ...prev, [key]: nextVal };
    });
  };

  const isCompactAlert =
    gameView.phase === "MOVE_ROBBER" ||
    (gameView.phase === "DISCARD" && requiredDiscard === undefined) ||
    (gameView.phase === "STEAL_ROBBER" && !isMyTurn);

  return (
    <section
      className={`hud-side-card robber-panel ${
        isCompactAlert ? "is-compact-alert" : ""
      }`}
      data-testid="robber-panel"
    >
      <div className="hud-side-head">
        <h3 className="panel-section-title">Ladrón activo</h3>
      </div>

      {gameView.phase === "DISCARD" && (
        <div className="robber-section">
          {requiredDiscard !== undefined ? (
            <>
              <p className="field-hint" style={{ margin: "0 0 0.3rem" }}>
                Descarta <strong>{requiredDiscard}</strong> ({selectedTotal}/
                {requiredDiscard})
              </p>
              <div className="trade-counters-table">
                {RESOURCE_META.map((r) => (
                  <div key={r.key} className="trade-counter-row">
                    <span className="trade-counter-res">{r.short}</span>
                    <span className="field-hint">
                      ({gameView.myResources[r.key]})
                    </span>
                    <span className="trade-counter-arrow">→</span>
                    <div className="trade-stepper">
                      <button
                        type="button"
                        data-testid={`discard-minus-${r.key}`}
                        disabled={discardHand[r.key] <= 0}
                        onClick={() => adjustDiscard(r.key, -1)}
                      >
                        −
                      </button>
                      <span>{discardHand[r.key]}</span>
                      <button
                        type="button"
                        data-testid={`discard-plus-${r.key}`}
                        disabled={
                          discardHand[r.key] >= gameView.myResources[r.key] ||
                          selectedTotal >= requiredDiscard
                        }
                        onClick={() => adjustDiscard(r.key, 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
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
            </>
          ) : (
            <p className="field-hint" style={{ margin: 0 }}>
              Esperando descartes:{" "}
              <strong>
                {pendingPlayers
                  .map(
                    (p) => `${p.name} (${gameView.pendingDiscards[p.playerId]})`,
                  )
                  .join(", ")}
              </strong>
            </p>
          )}
        </div>
      )}

      {gameView.phase === "MOVE_ROBBER" && (
        <p className="field-hint" style={{ margin: 0 }}>
          {isMyTurn ? "Mueve al ladrón" : "Esperando al ladrón..."}
        </p>
      )}

      {gameView.phase === "STEAL_ROBBER" && (
        <div className="robber-section">
          {isMyTurn ? (
            <>
              <p className="field-hint" style={{ margin: "0 0 0.3rem" }}>
                Robar carta
              </p>
              <div className="steal-victims-list">
                {gameView.robberVictimIds.map((vId) => {
                  const victim = gameView.players.find(
                    (p) => p.playerId === vId,
                  );
                  if (!victim) {
                    return null;
                  }
                  return (
                    <button
                      key={vId}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      data-testid={`steal-victim-${victim.name}`}
                      onClick={() =>
                        onSendAction({
                          type: "STEAL_RESOURCE",
                          targetPlayerId: vId,
                        })
                      }
                    >
                      Robar a {victim.name} ({victim.resourceCount} cartas)
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="field-hint" style={{ margin: 0 }}>
              El jugador activo está eligiendo a quién robar una carta...
            </p>
          )}
        </div>
      )}
    </section>
  );
}
