import { useMemo, useState } from "react";
import { type EdgeId, type VertexId, buildBoardTopology } from "@catan/geometry";
import type {
  BoardStateDto,
  PlayerColor,
  PlayerViewDto,
  RoomInfo,
} from "@catan/protocol";
import type { StoredRoomSession } from "../lib/session-storage.js";
import { useRoomStore } from "../store/useRoomStore.js";
import { PlayerColorSymbol } from "./PlayerColorSymbol.js";
import { type BoardSelection, HexBoard } from "./board/HexBoard.js";
import { PORT_LABELS_ES, TERRAIN_LABELS_ES } from "./board/TerrainArt.js";

interface BoardScreenProps {
  room: RoomInfo;
  board: BoardStateDto;
  gameView: PlayerViewDto | null;
  session: StoredRoomSession;
  onLeaveRoom: () => void;
}

const MODE_LABELS = {
  fixed: "Fijo",
  classic_random: "Aleatorio clásico",
  balanced_random: "Aleatorio equilibrado",
} as const;

const RESOURCE_ORDER = [
  { key: "lumber", label: "Madera" },
  { key: "brick", label: "Arcilla" },
  { key: "wool", label: "Lana" },
  { key: "grain", label: "Trigo" },
  { key: "ore", label: "Mineral" },
] as const;

function asPlayerColor(value: string | undefined): PlayerColor {
  switch (value) {
    case "terracotta":
    case "navy":
    case "gold":
    case "forest":
    case "plum":
    case "teal":
      return value;
    default:
      return "terracotta";
  }
}

export function BoardScreen({
  room,
  board,
  gameView,
  session,
  onLeaveRoom,
}: BoardScreenProps) {
  const [selection, setSelection] = useState<BoardSelection>(null);

  const wsState = useRoomStore((s) => s.wsState);
  const sendGameAction = useRoomStore((s) => s.sendGameAction);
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

  const handlePlaceSettlement = (vertexId: VertexId) => {
    sendGameAction({ type: "PLACE_INITIAL_SETTLEMENT", vertexId });
  };

  const handlePlaceRoad = (edgeId: EdgeId) => {
    sendGameAction({ type: "PLACE_INITIAL_ROAD", edgeId });
  };

  const handleLeave = () => {
    leaveRoomPermanently();
    onLeaveRoom();
  };

  const activePlayer = gameView?.players.find(
    (p) => p.playerId === gameView.activePlayerId,
  );
  const meInGame = gameView?.players.find(
    (p) => p.playerId === session.playerId,
  );
  const isMyTurn = gameView?.activePlayerId === session.playerId;
  const connectedById = new Map(
    room.players.map((p) => [p.playerId, p.connected]),
  );

  let turnHeadline = "Partida lista";
  if (gameView) {
    if (gameView.phase === "PRE_ROLL") {
      turnHeadline = `Colocación inicial completada · Turno 1 de ${activePlayer?.name ?? ""} (dados disponibles en Hito 6)`;
    } else if (isMyTurn) {
      if (gameView.setupSubStep === "PLACE_ROAD") {
        turnHeadline =
          "Tu turno: coloca un camino junto al poblado recién construido";
      } else if (gameView.phase === "SETUP_REVERSE") {
        turnHeadline =
          "Tu turno: coloca tu 2.º poblado (recibirás recursos iniciales)";
      } else {
        turnHeadline =
          "Tu turno: coloca tu 1.er poblado en un vértice resaltado";
      }
    } else {
      turnHeadline = `Turno de ${activePlayer?.name ?? "jugador"} — ${
        gameView.setupSubStep === "PLACE_ROAD"
          ? "colocando camino inicial..."
          : "colocando poblado inicial..."
      }`;
    }
  }

  return (
    <div className="board-page" data-testid="board-screen">
      {gameView && (
        <div
          className={`turn-banner ${isMyTurn ? "is-my-turn" : ""}`}
          data-testid="turn-banner"
        >
          <div className="turn-banner-left">
            {activePlayer && (
              <PlayerColorSymbol
                color={asPlayerColor(activePlayer.color)}
                size={26}
              />
            )}
            <span className="turn-banner-text">{turnHeadline}</span>
          </div>
          <span className="turn-phase-pill">
            {gameView.phase === "PRE_ROLL"
              ? `Turno ${gameView.turnNumber}`
              : gameView.phase === "SETUP_FORWARD"
                ? "Colocación (1.ª ronda)"
                : "Colocación (2.ª ronda)"}
          </span>
        </div>
      )}

      <div className="board-workspace">
        <div className="board-stage-wrapper">
          <HexBoard
            board={board}
            gameView={gameView}
            selection={selection}
            onSelect={setSelection}
            onPlaceSettlement={handlePlaceSettlement}
            onPlaceRoad={handlePlaceRoad}
          />
        </div>

        <aside className="board-sidebar">
          {gameView && meInGame && (
            <section
              className="lobby-card compact-card"
              data-testid="my-hand-panel"
            >
              <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.02rem" }}>
                Tu mano y piezas
              </h3>
              <div className="resources-grid">
                {RESOURCE_ORDER.map((res) => (
                  <div
                    key={res.key}
                    className="resource-chip"
                    data-testid={`my-resource-${res.key}`}
                  >
                    <span className="resource-name">{res.label}</span>
                    <span className="resource-qty">
                      {gameView.myResources[res.key]}
                    </span>
                  </div>
                ))}
              </div>
              <div className="supply-row">
                <span>Poblados: {meInGame.pieceSupply.settlements}</span>
                <span>Caminos: {meInGame.pieceSupply.roads}</span>
                <span>Ciudades: {meInGame.pieceSupply.cities}</span>
              </div>
            </section>
          )}

          <section
            className="lobby-card compact-card"
            data-testid="game-players-panel"
          >
            <div
              className="room-title-row"
              style={{ justifyContent: "space-between", marginBottom: "0.45rem" }}
            >
              <h3 style={{ margin: 0, fontSize: "1.02rem" }}>
                Jugadores ({room.players.length})
              </h3>
              <span className={`ws-pill ws-${wsState}`} data-testid="ws-status">
                <span className="status-dot" aria-hidden="true" />
                {wsState === "connected" ? "En vivo" : "Reconectando..."}
              </span>
            </div>

            <ul className="compact-players-list">
              {(gameView?.players ??
                room.players.map((p) => ({
                  playerId: p.playerId,
                  name: p.name,
                  color: p.color,
                  seatIndex: p.seatIndex,
                  resourceCount: 0,
                  pieceSupply: { roads: 15, settlements: 5, cities: 4 },
                  victoryPoints: 0,
                }))).map((p) => {
                const isActive = gameView?.activePlayerId === p.playerId;
                const isConnected = connectedById.get(p.playerId) ?? true;
                return (
                  <li
                    key={p.playerId}
                    data-testid={`game-player-${p.name}`}
                    className={`compact-player-item ${isActive ? "is-active-turn" : ""}`}
                  >
                    <span className="compact-player-left">
                      <PlayerColorSymbol
                        color={asPlayerColor(p.color)}
                        size={20}
                      />
                      <span>{p.name}</span>
                      {isActive && <span className="badge badge-host">Turno</span>}
                    </span>
                    <span className="compact-player-stats">
                      <span>{p.victoryPoints} PV</span>
                      <span>{p.resourceCount} cartas</span>
                      <span
                        className={`presence-tag ${isConnected ? "online" : "offline"}`}
                      >
                        {isConnected ? "●" : "○"}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          {gameView && (
            <section
              className="lobby-card compact-card"
              data-testid="action-log"
            >
              <h3 style={{ margin: "0 0 0.45rem", fontSize: "1.02rem" }}>
                Historial de acciones
              </h3>
              <ul className="action-log-list">
                {[...gameView.events].reverse().map((ev) => (
                  <li key={ev.id}>{ev.message}</li>
                ))}
              </ul>
            </section>
          )}

          <section
            className="lobby-card compact-card"
            data-testid="selection-inspector"
          >
            <h3 style={{ margin: "0 0 0.45rem", fontSize: "1.02rem" }}>
              Sala {room.roomCode} · Inspector
            </h3>
            <dl className="board-meta-list" style={{ marginBottom: "0.55rem" }}>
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
                Haz clic en un vértice o arista para inspeccionarlo.
              </p>
            )}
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
    </div>
  );
}
