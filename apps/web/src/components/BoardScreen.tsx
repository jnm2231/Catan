import { useMemo, useState } from "react";
import { buildBoardTopology } from "@catan/geometry";
import type { BoardStateDto, RoomInfo } from "@catan/protocol";
import type { StoredRoomSession } from "../lib/session-storage.js";
import { useRoomStore } from "../store/useRoomStore.js";
import { PlayerColorSymbol } from "./PlayerColorSymbol.js";
import { type BoardSelection, HexBoard } from "./board/HexBoard.js";
import { PORT_LABELS_ES, TERRAIN_LABELS_ES } from "./board/TerrainArt.js";

interface BoardScreenProps {
  room: RoomInfo;
  board: BoardStateDto;
  session: StoredRoomSession;
  onLeaveRoom: () => void;
}

const MODE_LABELS = {
  fixed: "Fijo",
  classic_random: "Aleatorio clásico",
  balanced_random: "Aleatorio equilibrado",
} as const;

export function BoardScreen({
  room,
  board,
  session,
  onLeaveRoom,
}: BoardScreenProps) {
  const [selection, setSelection] = useState<BoardSelection>(null);

  const wsState = useRoomStore((s) => s.wsState);
  const returnToLobby = useRoomStore((s) => s.returnToLobby);
  const leaveRoomPermanently = useRoomStore((s) => s.leaveRoomPermanently);

  const isHost = room.hostPlayerId === session.playerId;

  const landHexes = useMemo(
    () => board.hexes.filter((h) => h.terrain !== "sea"),
    [board.hexes],
  );
  const topology = useMemo(
    () => buildBoardTopology(landHexes.map((h) => h.coord)),
    [landHexes],
  );
  const hexById = useMemo(
    () => new Map(landHexes.map((h) => [h.id, h])),
    [landHexes],
  );

  const selectedHexes = useMemo(() => {
    if (!selection) {
      return [];
    }
    const ids =
      selection.kind === "vertex"
        ? topology.vertexToHexes[selection.id] ?? []
        : topology.edgeToHexes[selection.id] ?? [];
    return ids.map((id) => hexById.get(id)).filter((h) => h !== undefined);
  }, [selection, topology, hexById]);

  const selectedPort = useMemo(() => {
    if (!selection) {
      return null;
    }
    if (selection.kind === "edge") {
      return board.ports.find((p) => p.edgeId === selection.id) ?? null;
    }
    return (
      board.ports.find(
        (p) =>
          p.vertices[0] === selection.id || p.vertices[1] === selection.id,
      ) ?? null
    );
  }, [selection, board.ports]);

  const handleLeave = () => {
    leaveRoomPermanently();
    onLeaveRoom();
  };

  return (
    <div className="board-workspace" data-testid="board-screen">
      <div className="board-stage-wrapper">
        <HexBoard
          board={board}
          selection={selection}
          onSelect={setSelection}
        />
      </div>

      <aside className="board-sidebar">
        <section className="lobby-card compact-card">
          <div className="room-title-row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>
              Sala {room.roomCode}
            </h2>
            <span className={`ws-pill ws-${wsState}`} data-testid="ws-status">
              <span className="status-dot" aria-hidden="true" />
              {wsState === "connected" ? "En vivo" : "Reconectando..."}
            </span>
          </div>

          <dl className="board-meta-list">
            <div>
              <dt>Tablero</dt>
              <dd data-testid="board-layout-label">
                {board.layoutId === "extended_5_6"
                  ? "Ampliado 5–6 jugadores"
                  : "Estándar 3–4 jugadores"}
              </dd>
            </div>
            <div>
              <dt>Modo</dt>
              <dd>{MODE_LABELS[board.generationMode]}</dd>
            </div>
            <div>
              <dt>Semilla</dt>
              <dd className="mono-value" data-testid="board-seed">
                {board.seed}
              </dd>
            </div>
            <div>
              <dt>Topología</dt>
              <dd data-testid="board-stats">
                {topology.hexIds.length} losetas · {topology.vertexIds.length}{" "}
                vértices · {topology.edgeIds.length} aristas ·{" "}
                {board.ports.length} puertos
              </dd>
            </div>
          </dl>
        </section>

        <section
          className="lobby-card compact-card"
          data-testid="selection-inspector"
        >
          <h3 style={{ margin: "0 0 0.45rem", fontSize: "1.02rem" }}>
            Inspector geométrico
          </h3>
          {selection ? (
            <div className="inspector-body">
              <p className="inspector-id">
                <strong>
                  {selection.kind === "vertex" ? "Vértice" : "Arista"}:
                </strong>{" "}
                <code>{selection.id}</code>
              </p>
              <ul className="inspector-hexes">
                {selectedHexes.map((hex) => (
                  <li key={hex.id}>
                    {TERRAIN_LABELS_ES[hex.terrain]}
                    {hex.numberToken !== null ? ` · ${hex.numberToken}` : ""}
                  </li>
                ))}
              </ul>
              {selectedPort && (
                <p className="inspector-port">
                  Acceso a <strong>{PORT_LABELS_ES[selectedPort.kind]}</strong>
                </p>
              )}
            </div>
          ) : (
            <p className="field-hint" style={{ margin: 0 }}>
              Haz clic en cualquier vértice o arista del tablero para consultar
              su identificador canónico, terrenos colindantes y puerto. Arrastra
              para mover y usa la rueda para hacer zoom.
            </p>
          )}
        </section>

        <section className="lobby-card compact-card">
          <h3 style={{ margin: "0 0 0.55rem", fontSize: "1.02rem" }}>
            Jugadores ({room.players.length})
          </h3>
          <ul className="compact-players-list">
            {room.players.map((p) => (
              <li key={p.playerId} className="compact-player-item">
                <span className="compact-player-left">
                  <PlayerColorSymbol color={p.color} size={20} />
                  <span>{p.name}</span>
                  {p.isHost && <span className="badge badge-host">Anfitrión</span>}
                </span>
                <span
                  className={`presence-tag ${p.connected ? "online" : "offline"}`}
                >
                  {p.connected ? "●" : "○"}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="board-sidebar-actions">
          {isHost && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={returnToLobby}
            >
              Volver al lobby
            </button>
          )}
          <button
            type="button"
            className="btn btn-danger-outline"
            onClick={handleLeave}
          >
            Abandonar sala
          </button>
        </div>
      </aside>
    </div>
  );
}
