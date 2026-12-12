import { useState, type FormEvent } from "react";
import { normalizeRoomCode } from "@catan/protocol";
import { loadLastPlayerName, lastRoom, loadRoomSession } from "../lib/session-storage.js";
import { useRoomStore } from "../store/useRoomStore.js";

interface HomeScreenProps {
  onNavigateToRoom: (roomCode: string) => void;
}

export function HomeScreen({ onNavigateToRoom }: HomeScreenProps) {
  const [playerName, setPlayerName] = useState(() => loadLastPlayerName());
  const [maxPlayers, setMaxPlayers] = useState<number>(4);
  const [roomCode, setRoomCode] = useState("");

  const [recent] = useState(lastRoom);
  const loading = useRoomStore((s) => s.loading);
  const createNewRoom = useRoomStore((s) => s.createNewRoom);
  const joinExistingRoom = useRoomStore((s) => s.joinExistingRoom);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const createdCode = await createNewRoom(playerName, maxPlayers);
    if (createdCode) {
      onNavigateToRoom(createdCode);
    }
  };

  const handleJoin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loadRoomSession(roomCode)) {
      onNavigateToRoom(normalizeRoomCode(roomCode));
      return;
    }
    const joinedCode = await joinExistingRoom(roomCode, playerName);
    if (joinedCode) {
      onNavigateToRoom(joinedCode);
    }
  };

  return (
    <>
      <section className="hero-card" aria-labelledby="identity-heading">
        {recent && (
          <button type="button" className="btn btn-outline" data-testid="resume-room" disabled={loading}
            onClick={() => onNavigateToRoom(recent.roomCode)}>
            Volver a {recent.roomCode} como {recent.playerName}
          </button>
        )}
        <div className="hero-header">
          <div>
            <h2 id="identity-heading">Juega en privado con tus amigos</h2>
            <p>
              Sin registro ni cuentas. Introduce tu nombre para crear una sala o
              unirte con un código de invitación.
            </p>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="player-name-input">
            Tu nombre en la partida
          </label>
          <input
            id="player-name-input"
            name="playerName"
            className="text-input"
            type="text"
            minLength={2}
            maxLength={24}
            placeholder="Ej. Alicia"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            autoComplete="nickname"
            disabled={loading}
          />
          <span className="field-hint">
            Entre 2 y 24 caracteres. Cada sala mantiene tu sesión si recargas la
            página.
          </span>
        </div>
      </section>

      <div className="actions-grid">
        <section className="action-card" aria-labelledby="create-room-heading">
          <div>
            <h3 id="create-room-heading">Crear nueva partida</h3>
            <p>
              Genera un código único y un enlace directo para invitar a tu
              grupo.
            </p>
          </div>

          <form className="form-stack" onSubmit={handleCreate}>
            <div className="field-group">
              <label className="field-label" htmlFor="max-players-select">
                Capacidad de la sala
              </label>
              <select
                id="max-players-select"
                name="maxPlayers"
                className="select-input"
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
                disabled={loading}
              >
                <option value={3}>3 jugadores</option>
                <option value={4}>4 jugadores (estándar)</option>
                <option value={5}>5 jugadores</option>
                <option value={6}>6 jugadores</option>
              </select>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
            >
              {loading ? "Creando sala..." : "Crear nueva partida"}
            </button>
          </form>
        </section>

        <section className="action-card" aria-labelledby="join-room-heading">
          <div>
            <h3 id="join-room-heading">Unirse con código</h3>
            <p>
              Introduce el código de 6 caracteres que te ha compartido el
              anfitrión.
            </p>
          </div>

          <form className="form-stack" onSubmit={handleJoin}>
            <div className="field-group">
              <label className="field-label" htmlFor="room-code-input">
                Código de sala
              </label>
              <input
                id="room-code-input"
                name="roomCode"
                className="text-input code-input"
                type="text"
                maxLength={8}
                placeholder="ABC234"
                value={roomCode}
                onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
                autoCapitalize="characters"
                spellCheck={false}
                disabled={loading}
              />
            </div>

            <button
              type="submit"
              className="btn btn-secondary"
              disabled={loading}
            >
              {loading ? "Entrando..." : "Entrar en la sala"}
            </button>
          </form>
        </section>
      </div>
    </>
  );
}
