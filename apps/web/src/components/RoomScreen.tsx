import { useState } from "react";
import type { RoomInfo } from "@catan/protocol";
import type { StoredRoomSession } from "../lib/session-storage.js";
import { useRoomStore } from "../store/useRoomStore.js";

interface RoomScreenProps {
  room: RoomInfo;
  session: StoredRoomSession;
  onLeaveRoom: () => void;
}

export function RoomScreen({ room, session, onLeaveRoom }: RoomScreenProps) {
  const [copiedKind, setCopiedKind] = useState<"code" | "link" | null>(null);
  const loading = useRoomStore((s) => s.loading);
  const refreshRoomInfo = useRoomStore((s) => s.refreshRoomInfo);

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

  return (
    <section className="hero-card" aria-labelledby="room-heading">
      <div className="room-header-bar">
        <div>
          <h2 id="room-heading">Sala de espera</h2>
          <p>
            Conectado como <strong>{session.playerName}</strong>
            {session.isHost ? " (Anfitrión)" : ""} · {room.players.length}/
            {room.maxPlayers} plazas ocupadas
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
          className="btn btn-secondary"
          onClick={() => refreshRoomInfo()}
          disabled={loading}
        >
          {loading ? "Actualizando..." : "Actualizar lista"}
        </button>
      </div>

      <div style={{ marginTop: "1.35rem" }}>
        <span className="field-label">Jugadores en la sala</span>
        <ul className="players-list" data-testid="players-list">
          {room.players.map((player) => {
            const isSelf = player.playerId === session.playerId;
            return (
              <li
                key={player.playerId}
                className={`player-item ${isSelf ? "is-self" : ""}`}
              >
                <span className="player-name">{player.name}</span>
                <div className="badges-row">
                  {player.isHost && (
                    <span className="badge badge-host">Anfitrión</span>
                  )}
                  {isSelf && <span className="badge badge-self">Tú</span>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="milestone-note">
        Hito 1 verificado: la sala y tu sesión ya son persistentes en el
        servidor. La sincronización automática por WebSocket, elección de
        colores y configuración de partida se incorporarán en el{" "}
        <strong>Hito 2</strong>.
      </p>

      <div className="room-footer">
        <button type="button" className="btn btn-outline" onClick={onLeaveRoom}>
          Salir al inicio
        </button>
      </div>
    </section>
  );
}
