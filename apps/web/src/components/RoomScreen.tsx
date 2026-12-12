import { useState } from "react";
import { BotPaceSchema, botGameMinimum, lobbyBotLimit, MAX_LOBBY_BOTS, PLAYER_COLORS, type RoomInfo } from "@catan/protocol";
import { PLAYER_COLOR_META } from "../lib/player-colors.js";
import type { StoredRoomSession } from "../lib/session-storage.js";
import { useRoomStore } from "../store/useRoomStore.js";
import { LobbyConfigPanel } from "./LobbyConfigPanel.js";
import { PlayerColorSymbol } from "./PlayerColorSymbol.js";

interface RoomScreenProps {
  room: RoomInfo;
  session: StoredRoomSession;
}

const WS_STATE_LABELS = {
  connected: "En vivo",
  connecting: "Conectando...",
  reconnecting: "Reconectando...",
  disconnected: "Desconectado",
} as const;

export function RoomScreen({ room, session }: RoomScreenProps) {
  const [copiedKind, setCopiedKind] = useState<"code" | "link" | null>(null);

  const wsState = useRoomStore((s) => s.wsState);
  const selectColor = useRoomStore((s) => s.selectColor);
  const toggleReady = useRoomStore((s) => s.toggleReady);
  const updateConfig = useRoomStore((s) => s.updateConfig);
  const pace = useRoomStore((s) => s.configDraft?.botPace) ?? room.config.botPace;
  const setBotCount = useRoomStore((s) => s.setBotCount);
  const kickPlayer = useRoomStore((s) => s.kickPlayer);
  const transferHost = useRoomStore((s) => s.transferHost);
  const startGame = useRoomStore((s) => s.startGame);
  const leaveRoomPermanently = useRoomStore((s) => s.leaveRoomPermanently);

  const me = room.players.find((p) => p.playerId === session.playerId);
  const isHost = room.hostPlayerId === session.playerId;
  const bots = room.players.filter((player) => player.isBot).length;
  const availableBots = lobbyBotLimit(room.maxPlayers, room.players.length - bots);
  const minimumPlayers = botGameMinimum(room.maxPlayers);
  const needsPlayers = bots > 0 && room.players.length < minimumPlayers;
  const readyCount = room.players.filter((p) => p.isReady).length;
  const inviteUrl = `${window.location.origin}/room/${room.roomCode}`;

  const handleCopy = async (kind: "code" | "link") => {
    const value = kind === "code" ? room.roomCode : inviteUrl;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKind(kind);
      window.setTimeout(() => {
        setCopiedKind((curr) => (curr === kind ? null : curr));
      }, 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleLeave = () => {
    leaveRoomPermanently();
  };

  return (
    <div className="lobby-shell">
      <section className="hero-card" aria-labelledby="room-heading">
        <div className="room-header-bar">
          <div>
            <div className="room-title-row">
              <h2 id="room-heading">Sala de espera</h2>
              <span
                className={`ws-pill ws-${wsState}`}
                data-testid="ws-status"
              >
                <span className="status-dot" aria-hidden="true" />
                {WS_STATE_LABELS[wsState]}
              </span>
            </div>
            <p>
              Conectado como <strong>{session.playerName}</strong>
              {isHost ? " (Anfitrión)" : ""} · {room.players.length}/
              {room.maxPlayers} jugadores · {readyCount}/{room.players.length}{" "}
              listos
            </p>
          </div>

          <div className="room-code-box" aria-label="Código de sala">
            <span className="room-code-label">Código</span>
            <span className="room-code-value" data-testid="room-code">
              {room.roomCode}
            </span>
          </div>
        </div>

        <div className="invite-actions" style={{ marginTop: "1rem" }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => handleCopy("code")}
          >
            {copiedKind === "code" ? "Código copiado" : "Copiar código"}
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => handleCopy("link")}
          >
            {copiedKind === "link"
              ? "Enlace copiado"
              : "Copiar enlace de invitación"}
          </button>
          <button
            type="button"
            className="btn btn-danger-outline"
            onClick={handleLeave}
          >
            Abandonar sala
          </button>
        </div>
      </section>

      <div className="lobby-columns">
        <div className="lobby-main-col">
          <section className="lobby-card" aria-labelledby="color-picker-heading">
            <div className="lobby-card-header">
              <div>
                <h3 id="color-picker-heading">Tu color y disponibilidad</h3>
                <p className="field-hint">
                  Cada color incluye una forma geométrica única para mayor
                  accesibilidad.
                </p>
              </div>
              <button
                type="button"
                className={`btn ${me?.isReady ? "btn-secondary" : "btn-primary"}`}
                onClick={toggleReady}
                disabled={wsState !== "connected"}
                data-testid="ready-toggle-btn"
              >
                {me?.isReady ? "Listo ✓ (cancelar)" : "Marcar como listo"}
              </button>
            </div>

            <div
              className="color-picker-grid"
              role="radiogroup"
              aria-label="Selector de color de jugador"
            >
              {PLAYER_COLORS.map((color) => {
                const meta = PLAYER_COLOR_META[color];
                const owner = room.players.find((p) => p.color === color);
                const isMine = me?.color === color;
                const isTakenByOther = Boolean(
                  owner && owner.playerId !== session.playerId,
                );

                return (
                  <button
                    key={color}
                    type="button"
                    role="radio"
                    aria-checked={isMine}
                    data-testid={`color-option-${color}`}
                    className={`color-option ${isMine ? "selected" : ""} ${isTakenByOther ? "taken" : ""}`}
                    disabled={isTakenByOther || wsState !== "connected"}
                    onClick={() => selectColor(color)}
                    title={
                      isTakenByOther && owner
                        ? `${meta.label} (en uso por ${owner.name})`
                        : meta.label
                    }
                  >
                    <PlayerColorSymbol color={color} size={28} />
                    <span className="color-option-text">
                      <span className="color-option-name">{meta.label}</span>
                      <span className="color-option-owner">
                        {isMine
                          ? "Tu color"
                          : isTakenByOther && owner
                            ? owner.name
                            : "Disponible"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="lobby-card" aria-labelledby="roster-heading">
            <div className="lobby-card-header">
              <div>
                <h3 id="roster-heading">
                  Jugadores en la sala ({room.players.length}/{room.maxPlayers})
                </h3>
                <p className="field-hint">
                  Si el anfitrión se desconecta temporalmente, la sala permanece
                  activa.
                </p>
              </div>
            </div>

            <ul className="players-list-vertical" data-testid="players-list">
              {room.players.map((player) => {
                const isSelf = player.playerId === session.playerId;
                return (
                  <li
                    key={player.playerId}
                    data-testid={`player-row-${player.name}`}
                    className={`player-row ${isSelf ? "is-self" : ""}`}
                  >
                    <div className="player-row-identity">
                      <PlayerColorSymbol color={player.color} size={30} />
                      <div>
                        <div className="player-name-line">
                          <span className="player-name">{player.name}</span>
                          <span
                            className={`presence-tag ${player.connected ? "online" : "offline"}`}
                          >
                            {player.isBot ? "Bot" : player.connected ? "En línea" : "Desconectado"}
                          </span>
                        </div>
                        <div className="badges-row" style={{ marginTop: "0.25rem" }}>
                          {player.isHost && (
                            <span className="badge badge-host">Anfitrión</span>
                          )}
                          {isSelf && <span className="badge badge-self">Tú</span>}
                          <span
                            className={`badge ${player.isReady ? "badge-ready" : "badge-waiting"}`}
                          >
                            {player.isReady ? "Listo" : "Pendiente"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {isHost && !isSelf && !player.isBot && (
                      <div className="player-host-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => transferHost(player.playerId)}
                        >
                          Hacer anfitrión
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-xs"
                          onClick={() => kickPlayer(player.playerId)}
                        >
                          Expulsar
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <div className="lobby-side-col">
          <LobbyConfigPanel
            config={room.config}
            playerCount={room.players.length}
            isHost={isHost}
          />

          {room.botsEnabled && (
            <section className="lobby-card" aria-labelledby="lobby-bots-heading">
              <h3 id="lobby-bots-heading">Bots de Hexia</h3>
              <div className="field-group">
                <label className="field-label" htmlFor="lobby-bot-count">Cantidad de bots</label>
                <select
                  id="lobby-bot-count"
                  className="select-input"
                  value={bots}
                  disabled={!isHost || wsState !== "connected" || availableBots === 0}
                  aria-describedby="lobby-bot-hint"
                  onChange={(event) => setBotCount(Number(event.target.value))}
                >
                  {Array.from({ length: MAX_LOBBY_BOTS + 1 }, (_, count) => (
                    <option key={count} value={count} disabled={count > availableBots}>
                      {count}{count > availableBots ? " (sin plazas)" : ""}
                    </option>
                  ))}
                </select>
                {bots > 0 && (
                  <label className="field-label">
                    Ritmo de los bots
                    <select className="select-input" value={pace}
                      disabled={!isHost || wsState !== "connected"}
                      onChange={(event) => updateConfig({ botPace: BotPaceSchema.parse(event.target.value) })}>
                      <option value="calm">Pausado</option>
                      <option value="normal">Normal</option>
                      <option value="fast">Rápido</option>
                    </select>
                  </label>
                )}
                <p id="lobby-bot-hint" className="field-hint">
                  {isHost
                    ? availableBots > 0
                      ? "Los bots están listos al añadirse y ocupan una plaza cada uno. Puedes cambiar la cantidad antes de iniciar."
                      : "Todas las plazas están ocupadas por jugadores humanos."
                    : "Solo el anfitrión puede cambiar la cantidad de bots."}
                </p>
              </div>
            </section>
          )}

          <section className="lobby-card start-card">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!isHost || wsState !== "connected" || needsPlayers}
              onClick={startGame}
              data-testid="start-game-btn"
            >
              {isHost
                ? "Iniciar partida"
                : "Esperando a que el anfitrión inicie"}
            </button>
            <p className="field-hint" style={{ margin: 0 }}>
              {needsPlayers
                ? "Con bots, este tablero necesita al menos " + minimumPlayers + " jugadores."
                : "Empieza con la colocación inicial por turnos, de ida y vuelta."}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
