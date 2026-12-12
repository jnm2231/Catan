import { useState, type FormEvent } from "react";
import { normalizeRoomCode, type RoomInfo } from "@catan/protocol";
import { loadLastPlayerName } from "../lib/session-storage.js";
import { useRoomStore } from "../store/useRoomStore.js";

interface DirectJoinScreenProps {
  roomCode: string;
  preview: RoomInfo | null;
  onGoHome: () => void;
}

export function DirectJoinScreen({
  roomCode,
  preview,
  onGoHome,
}: DirectJoinScreenProps) {
  const [playerName, setPlayerName] = useState(() => loadLastPlayerName());
  const loading = useRoomStore((s) => s.loading);
  const enterRoomRoute = useRoomStore((s) => s.enterRoomRoute);
  const joinExistingRoom = useRoomStore((s) => s.joinExistingRoom);
  const displayCode = preview?.roomCode ?? normalizeRoomCode(roomCode);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await joinExistingRoom(displayCode, playerName);
  };

  const host = preview?.players.find((p) => p.isHost);

  return (
    <section className="hero-card" aria-labelledby="direct-join-heading">
      <div className="hero-header">
        <div>
          <h2 id="direct-join-heading">Invitación a la sala {displayCode}</h2>
          {preview ? (
            <p>
              Anfitrión: <strong>{host?.name ?? "Desconocido"}</strong> ·{" "}
              {preview.players.length}/{preview.maxPlayers} jugadores en sala.
            </p>
          ) : (
            <p>No se pudo cargar la sala solicitada.</p>
          )}
        </div>
      </div>

      {preview ? (
        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="field-group">
            <label className="field-label" htmlFor="direct-join-name">
              Elige tu nombre para entrar
            </label>
            <input
              id="direct-join-name"
              name="playerName"
              className="text-input"
              type="text"
              minLength={2}
              maxLength={24}
              placeholder="Ej. Clara"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              disabled={loading}
              autoFocus
            />
          </div>

          <div className="invite-actions">
            <button
              type="submit"
              className="btn btn-secondary"
              disabled={loading}
            >
              {loading ? "Entrando..." : "Unirse a la sala"}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={onGoHome}
              disabled={loading}
            >
              Volver al inicio
            </button>
          </div>
        </form>
      ) : (
        <div className="invite-actions">
          <button type="button" className="btn btn-primary" onClick={() => void enterRoomRoute(roomCode)}>
            Volver a conectar
          </button>
          <button type="button" className="btn btn-outline" onClick={onGoHome}>
            Volver al inicio
          </button>
        </div>
      )}
    </section>
  );
}
