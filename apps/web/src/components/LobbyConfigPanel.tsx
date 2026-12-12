import { useEffect, useState } from "react";
import type {
  BoardGenerationMode,
  FiveSixRuleSet,
  LobbyConfig,
  TurnTimerOption,
} from "@catan/protocol";
import { useRoomStore } from "../store/useRoomStore.js";

interface LobbyConfigPanelProps {
  config: LobbyConfig;
  playerCount: number;
  isHost: boolean;
}

const BOARD_MODE_LABELS: Record<BoardGenerationMode, string> = {
  fixed: "Fijo (mapa clásico)",
  classic_random: "Aleatorio clásico",
  balanced_random: "Aleatorio equilibrado",
};

const FIVE_SIX_LABELS: Record<FiveSixRuleSet, string> = {
  paired_players: "Jugadores emparejados (6.ª ed. 2025)",
  special_building_phase: "Fase especial de construcción (5.ª ed.)",
};

export function LobbyConfigPanel({
  config: saved,
  playerCount,
  isHost,
}: LobbyConfigPanelProps) {
  const config = useRoomStore((s) => s.configDraft) ?? saved;
  const updateConfig = useRoomStore((s) => s.updateConfig);
  const [seedDraft, setSeedDraft] = useState(config.seed);

  useEffect(() => {
    setSeedDraft(config.seed);
  }, [config.seed]);

  const commitSeed = () => {
    const trimmed = seedDraft.trim();
    if (trimmed !== config.seed) {
      updateConfig({ seed: trimmed });
    }
  };

  return (
    <section className="lobby-card" aria-labelledby="lobby-config-heading">
      <div className="lobby-card-header">
        <div>
          <h3 id="lobby-config-heading">Configuración de la partida</h3>
          <p className="field-hint">
            {isHost
              ? "Ajusta las reglas antes de comenzar. Los cambios se sincronizan al instante."
              : "Solo el anfitrión puede modificar estos ajustes."}
          </p>
        </div>
      </div>

      <div className="config-grid" data-testid="lobby-config-panel">
        <div className="field-group">
          <label className="field-label" htmlFor="cfg-max-players">
            Número de jugadores
          </label>
          <select
            id="cfg-max-players"
            className="select-input"
            value={config.maxPlayers}
            disabled={!isHost}
            onChange={(e) =>
              updateConfig({ maxPlayers: Number(e.target.value) })
            }
          >
            {[3, 4, 5, 6].map((n) => (
              <option key={n} value={n} disabled={n < playerCount}>
                {n} jugadores{n < playerCount ? " (ocupado)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="cfg-victory-points">
            Puntos para la victoria
          </label>
          <select
            id="cfg-victory-points"
            className="select-input"
            value={config.victoryPointsToWin}
            disabled={!isHost}
            onChange={(e) =>
              updateConfig({ victoryPointsToWin: Number(e.target.value) })
            }
          >
            {[8, 9, 10, 11, 12, 13, 14, 15].map((vp) => (
              <option key={vp} value={vp}>
                {vp} puntos{vp === 10 ? " (estándar)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="cfg-board-mode">
            Generación del tablero
          </label>
          <select
            id="cfg-board-mode"
            className="select-input"
            value={config.boardGenerationMode}
            disabled={!isHost}
            onChange={(e) =>
              updateConfig({
                boardGenerationMode: e.target.value as BoardGenerationMode,
              })
            }
          >
            {(
              Object.entries(BOARD_MODE_LABELS) as [
                BoardGenerationMode,
                string,
              ][]
            ).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="cfg-turn-timer">
            Tiempo por turno
          </label>
          <select
            id="cfg-turn-timer"
            className="select-input"
            value={config.turnTimerSeconds === null ? "none" : String(config.turnTimerSeconds)}
            disabled={!isHost}
            onChange={(e) => {
              const raw = e.target.value;
              const next: TurnTimerOption =
                raw === "none" ? null : (Number(raw) as 60 | 90 | 120 | 180);
              updateConfig({ turnTimerSeconds: next });
            }}
          >
            <option value="none">Sin límite de tiempo</option>
            <option value="60">60 segundos</option>
            <option value="90">90 segundos</option>
            <option value="120">120 segundos</option>
            <option value="180">180 segundos</option>
          </select>
        </div>

        <div className="field-group config-full">
          <label className="field-label" htmlFor="cfg-seed">
            Semilla opcional
          </label>
          <div className="seed-row">
            <input
              id="cfg-seed"
              className="text-input"
              type="text"
              maxLength={32}
              placeholder="Aleatoria si se deja vacía"
              value={seedDraft}
              disabled={!isHost}
              onChange={(e) => setSeedDraft(e.target.value)}
              onBlur={commitSeed}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitSeed();
                }
              }}
            />
            {isHost && seedDraft.trim() !== config.seed && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={commitSeed}
              >
                Aplicar
              </button>
            )}
          </div>
        </div>

        {config.maxPlayers >= 5 && (
          <div className="field-group config-full">
            <label className="field-label" htmlFor="cfg-five-six-rules">
              Reglas para 5–6 jugadores
            </label>
            <select
              id="cfg-five-six-rules"
              className="select-input"
              value={config.fiveSixRuleSet}
              disabled={!isHost}
              onChange={(e) =>
                updateConfig({
                  fiveSixRuleSet: e.target.value as FiveSixRuleSet,
                })
              }
            >
              {(
                Object.entries(FIVE_SIX_LABELS) as [FiveSixRuleSet, string][]
              ).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="config-toggles config-full">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={config.randomTurnOrder}
              disabled={!isHost}
              onChange={(e) =>
                updateConfig({ randomTurnOrder: e.target.checked })
              }
            />
            <span>Orden inicial aleatorio</span>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={config.friendlyRobber}
              disabled={!isHost}
              onChange={(e) =>
                updateConfig({ friendlyRobber: e.target.checked })
              }
            />
            <span>Ladrón amigable (no roba con 2 PV o menos)</span>
          </label>
        </div>

        <div className="field-group config-full">
          <span className="field-label">Modalidades y expansiones</span>
          <div className="expansions-list">
            <span className="expansion-chip active">Juego base · Activo</span>
            <span
              className="expansion-chip disabled"
              title="Disponible en Fase VI"
            >
              Navegantes · Próximamente
            </span>
            <span
              className="expansion-chip disabled"
              title="Disponible en Fase VII"
            >
              Ciudades y Caballeros · Próximamente
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
