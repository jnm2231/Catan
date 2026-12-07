import { useEffect, useMemo, useRef, useState } from "react";
import {
  type EdgeId,
  type HexId,
  type VertexId,
  buildBoardTopology,
} from "@catan/geometry";
import type {
  BoardStateDto,
  PlayerColor,
  PlayerViewDto,
  RoomInfo,
} from "@catan/protocol";
import type { StoredRoomSession } from "../lib/session-storage.js";
import {
  isSoundEnabled,
  playBuildSound,
  playDiceSound,
  playTradeSound,
  playTurnSound,
  playVictorySound,
  setSoundEnabled,
} from "../lib/sound.js";
import { useRoomStore } from "../store/useRoomStore.js";
import { BuildingCostsPanel } from "./BuildingCostsPanel.js";
import { DevCardsPanel } from "./DevCardsPanel.js";
import { PlayerColorSymbol } from "./PlayerColorSymbol.js";
import { RobberPanel } from "./RobberPanel.js";
import { TradePanel } from "./TradePanel.js";
import {
  type BoardSelection,
  type BuildMode,
  HexBoard,
} from "./board/HexBoard.js";
import { PORT_LABELS_ES, TERRAIN_LABELS_ES } from "./board/TerrainArt.js";
import {
  BuildingIcon,
  PipDieFace,
  ResourceIcon,
  SectionIcon,
} from "./icons/GameIcons.js";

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
  { key: "lumber", short: "Mad", label: "Madera" },
  { key: "brick", short: "Arc", label: "Arcilla" },
  { key: "wool", short: "Lan", label: "Lana" },
  { key: "grain", short: "Tri", label: "Trigo" },
  { key: "ore", short: "Min", label: "Mineral" },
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
  const [buildMode, setBuildMode] = useState<BuildMode>("none");
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [producingHexIds, setProducingHexIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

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

  const activePlayer = gameView?.players.find(
    (p) => p.playerId === gameView.activePlayerId,
  );
  const meInGame = gameView?.players.find(
    (p) => p.playerId === session.playerId,
  );
  const winnerPlayer = gameView?.winnerPlayerId
    ? gameView.players.find((p) => p.playerId === gameView.winnerPlayerId)
    : undefined;
  const isMyTurn = gameView?.activePlayerId === session.playerId;
  const connectedById = new Map(
    room.players.map((p) => [p.playerId, p.connected]),
  );

  // Reset build mode when phase/turn changes
  useEffect(() => {
    if (!isMyTurn || gameView?.phase !== "MAIN") {
      setBuildMode("none");
    }
  }, [isMyTurn, gameView?.phase, gameView?.activePlayerId]);

  // Brief production highlight & optional sound feedback on state transitions
  const lastRevisionRef = useRef<number | null>(null);
  useEffect(() => {
    if (!gameView) {
      return;
    }
    const prevRev = lastRevisionRef.current;
    lastRevisionRef.current = gameView.revision;
    if (prevRev === null || prevRev === gameView.revision) {
      return;
    }

    const latestEvent = gameView.events[gameView.events.length - 1];
    if (gameView.phase === "FINISHED") {
      playVictorySound();
    } else if (
      latestEvent?.type === "DICE_ROLLED" ||
      latestEvent?.type === "RESOURCES_PRODUCED"
    ) {
      playDiceSound();
    } else if (
      latestEvent?.type === "ROAD_PLACED" ||
      latestEvent?.type === "SETTLEMENT_PLACED" ||
      latestEvent?.type === "CITY_BUILT"
    ) {
      playBuildSound();
    } else if (latestEvent?.type === "TRADE_COMPLETED") {
      playTradeSound();
    } else if (latestEvent?.type === "TURN_ENDED") {
      playTurnSound();
    }

    if (gameView.lastProduction.length > 0 && gameView.phase === "MAIN") {
      const ids = new Set(gameView.lastProduction.map((p) => p.hexId));
      setProducingHexIds(ids);
      const timer = window.setTimeout(() => {
        setProducingHexIds(new Set());
      }, 1800);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [gameView]);

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const handlePlaceSettlement = (vertexId: VertexId) => {
    sendGameAction({ type: "PLACE_INITIAL_SETTLEMENT", vertexId });
  };

  const handlePlaceRoad = (edgeId: EdgeId) => {
    sendGameAction({ type: "PLACE_INITIAL_ROAD", edgeId });
  };

  const handleRollDice = () => {
    sendGameAction({ type: "ROLL_DICE" });
  };

  const handleEndTurn = () => {
    setBuildMode("none");
    sendGameAction({ type: "END_TURN" });
  };

  const handleBuildRoad = (edgeId: EdgeId) => {
    sendGameAction({ type: "BUILD_ROAD", edgeId });
    setBuildMode("none");
  };

  const handleBuildSettlement = (vertexId: VertexId) => {
    sendGameAction({ type: "BUILD_SETTLEMENT", vertexId });
    setBuildMode("none");
  };

  const handleBuildCity = (vertexId: VertexId) => {
    sendGameAction({ type: "BUILD_CITY", vertexId });
    setBuildMode("none");
  };

  const handleMoveRobber = (hexId: HexId) => {
    sendGameAction({ type: "MOVE_ROBBER", hexId });
  };

  const handlePlaceFreeRoad = (edgeId: EdgeId) => {
    sendGameAction({ type: "PLACE_FREE_ROAD", edgeId });
  };

  const handleLeave = () => {
    leaveRoomPermanently();
    onLeaveRoom();
  };

  let turnHeadline = "Partida lista";
  let phasePillText = "Partida";
  if (gameView) {
    if (gameView.phase === "FINISHED") {
      turnHeadline = `¡Victoria de ${winnerPlayer?.name ?? "jugador"} con ${winnerPlayer?.victoryPoints ?? gameView.victoryPointsToWin} PV!`;
      phasePillText = `Finalizada · Turno ${gameView.turnNumber}`;
    } else if (gameView.phase === "DISCARD") {
      const myDiscard = gameView.pendingDiscards[session.playerId];
      turnHeadline =
        myDiscard !== undefined
          ? `¡Salió un 7! Descarta ${myDiscard} cartas en el panel lateral`
          : "¡Salió un 7! Esperando a que los jugadores con >7 cartas descarten";
      phasePillText = `Turno ${gameView.turnNumber} · Descartes`;
    } else if (gameView.phase === "MOVE_ROBBER") {
      turnHeadline = isMyTurn
        ? "Mueve al ladrón haciendo clic en otra loseta terrestre resaltada"
        : `Turno de ${activePlayer?.name ?? ""} — moviendo al ladrón...`;
      phasePillText = `Turno ${gameView.turnNumber} · Ladrón`;
    } else if (gameView.phase === "STEAL_ROBBER") {
      turnHeadline = isMyTurn
        ? "Elige a un rival adyacente al ladrón para robarle 1 carta"
        : `Turno de ${activePlayer?.name ?? ""} — eligiendo víctima del ladrón...`;
      phasePillText = `Turno ${gameView.turnNumber} · Robo`;
    } else if (gameView.phase === "ROAD_BUILDING") {
      turnHeadline = isMyTurn
        ? `Construcción de Carreteras: coloca ${gameView.freeRoadsRemaining} camino(s) gratis en el tablero`
        : `Turno de ${activePlayer?.name ?? ""} — colocando caminos gratis...`;
      phasePillText = `Turno ${gameView.turnNumber} · Carreteras`;
    } else if (gameView.phase === "PRE_ROLL") {
      turnHeadline = isMyTurn
        ? "Tu turno: tira los dados para producir recursos"
        : `Turno de ${activePlayer?.name ?? ""} — esperando tirada de dados...`;
      phasePillText = `Turno ${gameView.turnNumber} · Tirar dados`;
    } else if (gameView.phase === "MAIN") {
      if (isMyTurn) {
        if (buildMode === "road") {
          turnHeadline =
            "Modo construcción: selecciona una arista resaltada para tu camino";
        } else if (buildMode === "settlement") {
          turnHeadline =
            "Modo construcción: selecciona un vértice resaltado para tu poblado";
        } else if (buildMode === "city") {
          turnHeadline =
            "Modo construcción: elige uno de tus poblados resaltados para ampliar a ciudad";
        } else {
          turnHeadline = "Tu turno: construye piezas o termina tu turno";
        }
      } else {
        turnHeadline = `Turno de ${activePlayer?.name ?? ""} — fase principal`;
      }
      phasePillText = `Turno ${gameView.turnNumber} · Principal`;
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
      phasePillText =
        gameView.phase === "SETUP_FORWARD"
          ? "Colocación (1.ª ronda)"
          : "Colocación (2.ª ronda)";
    } else {
      turnHeadline = `Turno de ${activePlayer?.name ?? "jugador"} — ${
        gameView.setupSubStep === "PLACE_ROAD"
          ? "colocando camino inicial..."
          : "colocando poblado inicial..."
      }`;
      phasePillText =
        gameView.phase === "SETUP_FORWARD"
          ? "Colocación (1.ª ronda)"
          : "Colocación (2.ª ronda)";
    }
  }

  const isPlayPhase =
    gameView !== null &&
    gameView.phase !== "SETUP_FORWARD" &&
    gameView.phase !== "SETUP_REVERSE";
  const canRoll = Boolean(isMyTurn && gameView?.phase === "PRE_ROLL");
  const canEndTurn = Boolean(isMyTurn && gameView?.phase === "MAIN");
  const canBuildRoad = Boolean(
    isMyTurn &&
      gameView?.phase === "MAIN" &&
      (gameView.legalRoadEdges.length ?? 0) > 0,
  );
  const canBuildSettlement = Boolean(
    isMyTurn &&
      gameView?.phase === "MAIN" &&
      (gameView.legalSettlementVertices.length ?? 0) > 0,
  );
  const canBuildCity = Boolean(
    isMyTurn &&
      gameView?.phase === "MAIN" &&
      (gameView.legalCityVertices.length ?? 0) > 0,
  );

  const standings = useMemo(() => {
    if (!gameView) {
      return [];
    }
    return [...gameView.players].sort((a, b) => {
      if (b.victoryPoints !== a.victoryPoints) {
        return b.victoryPoints - a.victoryPoints;
      }
      return a.seatIndex - b.seatIndex;
    });
  }, [gameView]);

  return (
    <div className="board-page" data-testid="board-screen">
      {gameView && (
        <div
          className={`turn-banner ${isMyTurn && gameView.phase !== "FINISHED" ? "is-my-turn" : ""}`}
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
          <div className="turn-banner-right">
            <button
              type="button"
              className="btn btn-outline btn-xs"
              data-testid="sound-toggle-btn"
              onClick={handleToggleSound}
              aria-pressed={soundOn}
            >
              {soundOn ? "Sonido: Sí" : "Sonido: No"}
            </button>
            <span className="turn-phase-pill">{phasePillText}</span>
          </div>
        </div>
      )}

      {gameView?.phase === "FINISHED" && (
        <section className="victory-banner" data-testid="victory-banner">
          <div className="victory-banner-top">
            <div className="victory-banner-main">
              {winnerPlayer && (
                <PlayerColorSymbol
                  color={asPlayerColor(winnerPlayer.color)}
                  size={36}
                />
              )}
              <div>
                <h2 style={{ margin: 0, fontSize: "1.2rem" }}>
                  ¡{winnerPlayer?.name ?? "Ganador"} gana la partida!
                </h2>
                <p className="field-hint" style={{ margin: "0.2rem 0 0" }}>
                  Alcanzó {winnerPlayer?.victoryPoints ?? gameView.victoryPointsToWin}{" "}
                  de {gameView.victoryPointsToWin} PV reglamentarios en el turno{" "}
                  {gameView.turnNumber}.
                </p>
              </div>
            </div>
            {isHost && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={returnToLobby}
              >
                Volver al lobby
              </button>
            )}
          </div>
          <div className="victory-table-wrap">
            <table className="victory-table" data-testid="victory-breakdown-table">
              <thead>
                <tr>
                  <th>Jugador</th>
                  <th>Poblados</th>
                  <th>Ciudades</th>
                  <th>Gran Ruta</th>
                  <th>Gran Ejército</th>
                  <th>Cartas PV</th>
                  <th>Total PV</th>
                </tr>
              </thead>
              <tbody>
                {standings.map((p, idx) => (
                  <tr
                    key={p.playerId}
                    className={
                      p.playerId === gameView.winnerPlayerId ? "is-winner" : ""
                    }
                  >
                    <td>
                      #{idx + 1} {p.name}
                    </td>
                    <td>{p.settlementCount}</td>
                    <td>{p.cityCount * 2}</td>
                    <td>{p.hasLongestRoad ? "+2" : "0"}</td>
                    <td>{p.hasLargestArmy ? "+2" : "0"}</td>
                    <td>{p.revealedVpCards}</td>
                    <td>
                      <strong>{p.victoryPoints} PV</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="board-workspace">
        <div className="board-main-column">
          <div className="board-stage-wrapper">
            <HexBoard
              board={board}
              gameView={gameView}
              selection={selection}
              buildMode={buildMode}
              producingHexIds={producingHexIds}
              onSelect={setSelection}
              onPlaceSettlement={handlePlaceSettlement}
              onPlaceRoad={handlePlaceRoad}
              onBuildRoad={handleBuildRoad}
              onBuildSettlement={handleBuildSettlement}
              onBuildCity={handleBuildCity}
              onMoveRobber={handleMoveRobber}
              onPlaceFreeRoad={handlePlaceFreeRoad}
            />
          </div>

          {gameView && meInGame && (
            <section
              className="lobby-card compact-card resource-bar-panel"
              data-testid="my-hand-panel"
            >
              <div className="resource-bar-grid">
                {RESOURCE_ORDER.map((res) => (
                  <div
                    key={res.key}
                    className={`resource-chip resource-bar-card res-${res.key}`}
                    data-testid={`my-resource-${res.key}`}
                    title={res.label}
                  >
                    <ResourceIcon kind={res.key} size={34} />
                    <div className="resource-bar-info">
                      <span className="resource-bar-name">{res.label}</span>
                      <span className="resource-qty">
                        {gameView.myResources[res.key]}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="resource-bar-meta">
                <span className="resource-meta-pv">
                  PV:{" "}
                  <strong>
                    {gameView.myTotalVictoryPoints}/
                    {gameView.victoryPointsToWin}
                  </strong>
                </span>
                <span className="supply-row-inline">
                  <span>Poblados: {meInGame.pieceSupply.settlements}</span>
                  <span>·</span>
                  <span>Caminos: {meInGame.pieceSupply.roads}</span>
                  <span>·</span>
                  <span>Ciudades: {meInGame.pieceSupply.cities}</span>
                </span>
                <span className="bank-summary-inline" data-testid="bank-summary">
                  <strong>Banco:</strong>{" "}
                  {RESOURCE_ORDER.map(
                    (res) => `${res.short} ${gameView.bank[res.key]}`,
                  ).join(" · ")}
                </span>
              </div>
            </section>
          )}

          <BuildingCostsPanel />
        </div>

        <aside className="board-sidebar">
          {gameView && (
            <RobberPanel
              gameView={gameView}
              isMyTurn={isMyTurn}
              onSendAction={sendGameAction}
            />
          )}

          {gameView && isPlayPhase && (
            <section
              className="lobby-card compact-card"
              data-testid="turn-controls"
            >
              <div className="panel-heading-row" style={{ marginBottom: "0.55rem" }}>
                <SectionIcon kind="dice" size={18} />
                <h3 className="panel-section-title">Tirada de dados</h3>
              </div>

              <div className="dice-stage">
                <div className="dice-readout" data-testid="dice-readout">
                  {gameView.lastRoll ? (
                    <>
                      <PipDieFace value={gameView.lastRoll.die1} />
                      <PipDieFace value={gameView.lastRoll.die2} />
                      <span className="dice-equals">=</span>
                      <span className="dice-total-box">
                        {gameView.lastRoll.total}
                      </span>
                    </>
                  ) : (
                    <span className="field-hint">Sin tirada aún (--)</span>
                  )}
                </div>
              </div>

              <div className="dice-footer-row">
                <div className="roll-history" data-testid="roll-history">
                  {gameView.rollHistory.length > 0 && (
                    <>
                      <span className="roll-history-label">Últimas tiradas:</span>
                      <div className="roll-history-pills">
                        {[...gameView.rollHistory]
                          .slice(-4)
                          .reverse()
                          .map((r) => (
                            <span
                              key={`${r.turnNumber}-${r.rolledBy}-${r.die1}-${r.die2}`}
                              className={`roll-pill ${r.total === 7 ? "is-seven" : ""}`}
                            >
                              T{r.turnNumber}: {r.total}
                            </span>
                          ))}
                      </div>
                    </>
                  )}
                </div>

                <div className="turn-action-btns">
                  {gameView.phase === "PRE_ROLL" && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      data-testid="roll-dice-btn"
                      disabled={!canRoll}
                      onClick={handleRollDice}
                    >
                      Tirar dados
                    </button>
                  )}
                  {gameView.phase === "MAIN" && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      data-testid="end-turn-btn"
                      disabled={!canEndTurn}
                      onClick={handleEndTurn}
                    >
                      Terminar turno
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {gameView &&
            meInGame &&
            (gameView.phase === "PRE_ROLL" || gameView.phase === "MAIN") && (
              <section
                className="lobby-card compact-card"
                data-testid="build-panel"
              >
                <div
                  className="room-title-row"
                  style={{
                    justifyContent: "space-between",
                    marginBottom: "0.5rem",
                  }}
                >
                  <span className="panel-heading-row">
                    <SectionIcon kind="build" size={18} />
                    <h3 className="panel-section-title">Construcción</h3>
                  </span>
                  {buildMode !== "none" && (
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      onClick={() => setBuildMode("none")}
                    >
                      Cancelar
                    </button>
                  )}
                </div>

                <div className="build-buttons-grid">
                  <button
                    type="button"
                    className={`build-option-btn build-option-row ${buildMode === "road" ? "is-active" : ""}`}
                    data-testid="build-road-btn"
                    disabled={!canBuildRoad}
                    onClick={() =>
                      setBuildMode((curr) => (curr === "road" ? "none" : "road"))
                    }
                  >
                    <span className="build-option-icon">
                      <BuildingIcon kind="road" size={22} />
                    </span>
                    <span className="build-option-meta">
                      <strong>Camino</strong>
                      <span className="build-option-cost">1 Madera + 1 Arcilla</span>
                    </span>
                    <span className="build-option-rest">
                      {meInGame.pieceSupply.roads} rest.
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`build-option-btn build-option-row ${buildMode === "settlement" ? "is-active" : ""}`}
                    data-testid="build-settlement-btn"
                    disabled={!canBuildSettlement}
                    onClick={() =>
                      setBuildMode((curr) =>
                        curr === "settlement" ? "none" : "settlement",
                      )
                    }
                  >
                    <span className="build-option-icon">
                      <BuildingIcon kind="settlement" size={22} />
                    </span>
                    <span className="build-option-meta">
                      <strong>Poblado (+1 PV)</strong>
                      <span className="build-option-cost">
                        1 Madera + 1 Arcilla + 1 Lana + 1 Trigo
                      </span>
                    </span>
                    <span className="build-option-rest">
                      {meInGame.pieceSupply.settlements} rest.
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`build-option-btn build-option-row ${buildMode === "city" ? "is-active" : ""}`}
                    data-testid="build-city-btn"
                    disabled={!canBuildCity}
                    onClick={() =>
                      setBuildMode((curr) => (curr === "city" ? "none" : "city"))
                    }
                  >
                    <span className="build-option-icon">
                      <BuildingIcon kind="city" size={22} />
                    </span>
                    <span className="build-option-meta">
                      <strong>Ciudad (+1 PV)</strong>
                      <span className="build-option-cost">2 Trigo + 3 Mineral</span>
                    </span>
                    <span className="build-option-rest">
                      {meInGame.pieceSupply.cities} rest.
                    </span>
                  </button>
                </div>
              </section>
            )}

          {gameView && (
            <DevCardsPanel
              gameView={gameView}
              isMyTurn={isMyTurn}
              onSendAction={sendGameAction}
            />
          )}

          {gameView && (
            <TradePanel
              gameView={gameView}
              isMyTurn={isMyTurn}
              onSendAction={sendGameAction}
            />
          )}
        </aside>
      </div>

      <div className="board-lower-grid">
        <section
          className="lobby-card compact-card"
          data-testid="game-players-panel"
        >
          <div
            className="room-title-row"
            style={{ justifyContent: "space-between", marginBottom: "0.45rem" }}
          >
            <h3 className="panel-section-title">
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
                devCardCount: 0,
                knightsPlayed: 0,
                roadLength: 0,
                settlementCount: 0,
                cityCount: 0,
                hasLongestRoad: false,
                hasLargestArmy: false,
                revealedVpCards: 0,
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
                    {isActive && gameView?.phase !== "FINISHED" && (
                      <span className="badge badge-host">Turno</span>
                    )}
                    {p.hasLongestRoad && (
                      <span className="award-badge award-road" title="Gran Ruta Comercial">
                        Ruta +2
                      </span>
                    )}
                    {p.hasLargestArmy && (
                      <span className="award-badge award-army" title="Gran Ejército">
                        Ejército +2
                      </span>
                    )}
                  </span>
                  <span className="compact-player-stats">
                    <span>{p.victoryPoints} PV</span>
                    <span>{p.resourceCount} cartas</span>
                    <span title="Caballeros jugados / Ruta máxima">
                      ({p.knightsPlayed}C · {p.roadLength}R)
                    </span>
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
            <h3 className="panel-section-title" style={{ marginBottom: "0.4rem" }}>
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
          <h3 className="panel-section-title" style={{ marginBottom: "0.4rem" }}>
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
            <div className="inspector-body" style={{ marginBottom: "0.6rem" }}>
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
            <p className="field-hint" style={{ margin: "0 0 0.6rem" }}>
              Haz clic en un vértice o arista para inspeccionarlo.
            </p>
          )}

          <div className="board-sidebar-actions">
            {isHost && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={returnToLobby}
              >
                Volver al lobby
              </button>
            )}
            <button
              type="button"
              className="btn btn-danger-outline btn-sm"
              onClick={handleLeave}
            >
              Abandonar sala
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
