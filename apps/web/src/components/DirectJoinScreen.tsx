import { useState, type FormEvent } from "react";
import type { RoomInfo } from "@catan/protocol";
import { loadLastPlayerName, loadRoomSession } from "../lib/session-storage.js";
import { useRoomStore } from "../store/useRoomStore.js";
import { PlayerName } from "./MenuShell.js";

interface DirectJoinScreenProps {
  roomCode: string;
  preview: RoomInfo | null;
  onGoHome: () => void;
}

export function DirectJoinScreen({ roomCode, preview, onGoHome }: DirectJoinScreenProps) {
  const [playerName, setPlayerName] = useState(loadLastPlayerName);
  const loading = useRoomStore((s) => s.loading);
  const reconnect = useRoomStore((s) => s.enterRoomRoute);
  const join = useRoomStore((s) => s.joinExistingRoom);
  const host = preview?.players.find((p) => p.isHost);
  const canJoin = preview?.status === "LOBBY" && preview.players.length < preview.maxPlayers;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canJoin && !loading) void join(preview.roomCode, playerName);
  }

  return (
    <form className="menu-form invitation" onSubmit={submit}>
      <div className="invitation-heading">
        <h2>{preview ? `Invitación a la sala ${preview.roomCode}` :
          loadRoomSession(roomCode) ? "Recuperar sesión" : "Sala no disponible"}</h2>
        {preview && <p>
          {canJoin
            ? `Anfitrión · ${host?.name ?? "—"} · ${preview.players.length} de ${preview.maxPlayers} plazas ocupadas`
            : preview.status === "LOBBY" ? "La sala está completa." : "La partida ya ha comenzado."}
        </p>}
      </div>
      {canJoin && <PlayerName value={playerName} onChange={setPlayerName} disabled={loading} joining/>}
      <div className="menu-actions">
        {canJoin ? (
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? "Entrando…" : "Unirse a la sala"}
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => void reconnect(roomCode)}>
            Volver a conectar
          </button>
        )}
        <button type="button" className="btn btn-outline" onClick={onGoHome}>Volver al inicio</button>
      </div>
    </form>
  );
}
