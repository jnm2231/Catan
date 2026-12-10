import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { AnimationManager } from "../animations/AnimationManager.js";
import { CounterAnimation } from "../animations/CounterAnimation.js";
import { DiceAnimation } from "../animations/DiceAnimation.js";
import type { HexScreenBridge } from "../animations/animation-types.js";
import { useAnimationManager } from "../animations/useAnimationManager.js";
import {
  type AnimationMode,
  getAnimationMode,
  setAnimationMode,
} from "../lib/animation-prefs.js";
import type { StoredRoomSession } from "../lib/session-storage.js";
import { isSoundEnabled, setSoundEnabled } from "../lib/sound.js";
import { useRoomStore } from "../store/useRoomStore.js";
import { ActionLogDrawer } from "./ActionLogDrawer.js";
import { BoardAwardCards } from "./BoardAwardCards.js";
import { BuildingCostsPanel } from "./BuildingCostsPanel.js";
import {
  DevCardsPanel,
  type DraggedDevCardState,
} from "./DevCardsPanel.js";
import { HexiaEmblem } from "./HexiaEmblem.js";
import { PlayerColorSymbol } from "./PlayerColorSymbol.js";
import { RobberPanel } from "./RobberPanel.js";
import { TradePanel } from "./TradePanel.js";
import {
  type BoardSelection,
  type BuildMode,
  HexBoard,
} from "./board/HexBoard.js";
import { PORT_LABELS_ES, TERRAIN_LABELS_ES } from "./board/TerrainArt.js";
import { ResourceIcon, SectionIcon } from "./icons/GameIcons.js";

interface BoardScreenProps {
  room: RoomInfo;
  board: BoardStateDto;
  gameView: PlayerViewDto | null;
  session: StoredRoomSession;
  onLeaveRoom: () => void;
  onNavigateHome?: () => void;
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
  onNavigateHome,
}: BoardScreenProps) {
  const [selection, setSelection] = useState<BoardSelection>(null);
  const [buildMode, setBuildMode] = useState<BuildMode>("none");
  const [testResource, setTestResource] =
    useState<(typeof RESOURCE_ORDER)[number]["key"]>("lumber");
  const [testAmount, setTestAmount] = useState(1);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [animMode, setAnimMode] = useState<AnimationMode>(() =>
    getAnimationMode(),
  );
  const [showSettings, setShowSettings] = useState(false);
  const [showInfoHelp, setShowInfoHelp] = useState(false);
  const [showDevTools, setShowDevTools] = useState(false);
  const [hideVictoryOverlay, setHideVictoryOverlay] = useState(false);
  const [draggedDevCard, setDraggedDevCard] =
    useState<DraggedDevCardState | null>(null);

  const settingsWrapRef = useRef<HTMLDivElement | null>(null);
  const infoWrapRef = useRef<HTMLDivElement | null>(null);
  const devToolsWrapRef = useRef<HTMLDivElement | null>(null);
  const hexBridgeRef = useRef<HexScreenBridge | null>(null);
  const boardDropZoneRef = useRef<HTMLDivElement | null>(null);

  const registerHexBridge = useCallback((bridge: HexScreenBridge | null) => {
    hexBridgeRef.current = bridge;
  }, []);

  const anim = useAnimationManager(gameView, animMode, hexBridgeRef);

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
  const connectedById = useMemo(
    () => new Map(room.players.map((p) => [p.playerId, p.connected])),
    [room.players],
  );

  useEffect(() => {
    if (!isMyTurn || gameView?.phase !== "MAIN") {
      setBuildMode("none");
    }
  }, [isMyTurn, gameView?.phase, gameView?.activePlayerId]);

  useEffect(() => {
    if (gameView?.phase !== "FINISHED") {
      setHideVictoryOverlay(false);
    }
  }, [gameView?.phase]);

  const hasOpenHeaderPopover = showSettings || showInfoHelp || showDevTools;

  useEffect(() => {
    if (!hasOpenHeaderPopover) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        showSettings &&
        settingsWrapRef.current &&
        !settingsWrapRef.current.contains(target)
      ) {
        setShowSettings(false);
      }
      if (
        showInfoHelp &&
        infoWrapRef.current &&
        !infoWrapRef.current.contains(target)
      ) {
        setShowInfoHelp(false);
      }
      if (
        showDevTools &&
        devToolsWrapRef.current &&
        !devToolsWrapRef.current.contains(target)
      ) {
        setShowDevTools(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowSettings(false);
        setShowInfoHelp(false);
        setShowDevTools(false);
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [hasOpenHeaderPopover, showSettings, showInfoHelp, showDevTools]);

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const handleSelectAnimMode = (nextMode: AnimationMode) => {
    setAnimMode(nextMode);
    setAnimationMode(nextMode);
  };

  const handlePlaceSettlement = useCallback(
    (vertexId: VertexId) => {
      sendGameAction({ type: "PLACE_INITIAL_SETTLEMENT", vertexId });
    },
    [sendGameAction],
  );

  const handlePlaceRoad = useCallback(
    (edgeId: EdgeId) => {
      sendGameAction({ type: "PLACE_INITIAL_ROAD", edgeId });
    },
    [sendGameAction],
  );

  const handleRollDice = useCallback(() => {
    sendGameAction({ type: "ROLL_DICE" });
  }, [sendGameAction]);

  const handleEndTurn = useCallback(() => {
    setBuildMode("none");
    sendGameAction({ type: "END_TURN" });
  }, [sendGameAction]);

  const handleBuildRoad = useCallback(
    (edgeId: EdgeId) => {
      sendGameAction({ type: "BUILD_ROAD", edgeId });
      setBuildMode("none");
    },
    [sendGameAction],
  );

  const handleBuildSettlement = useCallback(
    (vertexId: VertexId) => {
      sendGameAction({ type: "BUILD_SETTLEMENT", vertexId });
      setBuildMode("none");
    },
    [sendGameAction],
  );

  const handleBuildCity = useCallback(
    (vertexId: VertexId) => {
      sendGameAction({ type: "BUILD_CITY", vertexId });
      setBuildMode("none");
    },
    [sendGameAction],
  );

  const handleMoveRobber = useCallback(
    (hexId: HexId) => {
      sendGameAction({ type: "MOVE_ROBBER", hexId });
    },
    [sendGameAction],
  );

  const handlePlaceFreeRoad = useCallback(
    (edgeId: EdgeId) => {
      sendGameAction({ type: "PLACE_FREE_ROAD", edgeId });
    },
    [sendGameAction],
  );

  const handleToggleBuildMode = useCallback(
    (mode: Exclude<BuildMode, "none">) => {
      setBuildMode((curr) => (curr === mode ? "none" : mode));
    },
    [],
  );

  const handleBuyDevCard = useCallback(() => {
    setBuildMode("none");
    sendGameAction({ type: "BUY_DEV_CARD" });
  }, [sendGameAction]);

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
          turnHeadline = "Tu turno: construye, comercia o juega cartas";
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

  const playerCards =
    gameView?.players ??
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
    }));

  const showDevToolsPopover = Boolean(
    isHost && gameView?.previewTools && gameView.phase !== "FINISHED",
  );

  return (
    <div className="board-page" data-testid="board-screen">
      {/* 1. Compact unified game topbar */}
      <header className="game-topbar" data-testid="game-topbar">
        <div className="game-topbar-left">
          <a
            href="/"
            className="game-brand-link"
            onClick={(event) => {
              event.preventDefault();
              onNavigateHome?.();
            }}
          >
            <span className="game-brand-emblem">
              <HexiaEmblem />
            </span>
            <span className="game-brand-title">HEXIA</span>
          </a>

          <span className="utility-room-pill">
            Sala <strong>{room.roomCode}</strong>
          </span>

          <span className={`ws-pill ws-${wsState}`} data-testid="ws-status">
            <span className="status-dot" aria-hidden="true" />
            {wsState === "connected" ? "En vivo" : "Reconectando..."}
          </span>
        </div>

        <div className="game-topbar-right">
          {gameView?.phase === "FINISHED" && hideVictoryOverlay && (
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={() => setHideVictoryOverlay(false)}
            >
              Ver victoria
            </button>
          )}

          <button
            type="button"
            className="btn btn-outline btn-xs game-top-btn"
            data-testid="sound-toggle-btn"
            onClick={handleToggleSound}
            aria-pressed={soundOn}
          >
            {soundOn ? "Sonido: Sí" : "Sonido: No"}
          </button>

          <div className="settings-popover-wrap" ref={settingsWrapRef}>
            <button
              type="button"
              className="btn btn-outline btn-xs game-top-btn"
              data-testid="settings-toggle-btn"
              aria-expanded={showSettings}
              onClick={() => {
                setShowInfoHelp(false);
                setShowDevTools(false);
                setShowSettings((prev) => !prev);
              }}
            >
              Ajustes
            </button>
            {showSettings && (
              <div
                className="settings-popover"
                role="dialog"
                aria-label="Ajustes de interfaz"
                data-testid="settings-popover"
              >
                <div className="settings-section">
                  <span className="settings-label">Animaciones</span>
                  <div className="settings-mode-group">
                    <button
                      type="button"
                      data-testid="anim-mode-full"
                      className={`settings-mode-btn ${animMode === "full" ? "is-active" : ""}`}
                      onClick={() => handleSelectAnimMode("full")}
                    >
                      Completas
                    </button>
                    <button
                      type="button"
                      data-testid="anim-mode-reduced"
                      className={`settings-mode-btn ${animMode === "reduced" ? "is-active" : ""}`}
                      onClick={() => handleSelectAnimMode("reduced")}
                    >
                      Reducidas
                    </button>
                    <button
                      type="button"
                      data-testid="anim-mode-off"
                      className={`settings-mode-btn ${animMode === "off" ? "is-active" : ""}`}
                      onClick={() => handleSelectAnimMode("off")}
                    >
                      Desactivadas
                    </button>
                  </div>
                </div>
                <label className="settings-sound-row">
                  <input
                    type="checkbox"
                    checked={soundOn}
                    onChange={handleToggleSound}
                  />
                  <span>Efectos de sonido</span>
                </label>
              </div>
            )}
          </div>

          <div className="settings-popover-wrap" ref={infoWrapRef}>
            <button
              type="button"
              className="btn btn-outline btn-xs game-top-btn"
              aria-expanded={showInfoHelp}
              data-testid="info-toggle-btn"
              onClick={() => {
                setShowSettings(false);
                setShowDevTools(false);
                setShowInfoHelp((prev) => !prev);
              }}
            >
              Info
            </button>
            <div
              className={`settings-popover info-popover ${
                showInfoHelp ? "" : "is-collapsed"
              }`}
              role="dialog"
              aria-label="Información técnica del tablero"
              data-testid="selection-inspector"
            >
              <div className="info-popover-row">
                <strong>Tablero:</strong>{" "}
                <span data-testid="board-layout-label">
                  {board.layoutId === "extended_5_6"
                    ? "Ampliado 5–6 jugadores"
                    : "Estándar 3–4 jugadores"}
                </span>
              </div>
              <div className="info-popover-row">
                <strong>Modo:</strong> {MODE_LABELS[board.generationMode]} ·{" "}
                <strong>Semilla:</strong>{" "}
                <code className="mono-value" data-testid="board-seed">
                  {board.seed}
                </code>
              </div>
              <div className="info-popover-row" data-testid="board-stats">
                {topology.hexIds.length} losetas · {topology.vertexIds.length}{" "}
                vértices · {topology.edgeIds.length} aristas ·{" "}
                {board.ports.length} puertos
              </div>
              <div className="info-popover-selection">
                {selection ? (
                  <>
                    <strong>
                      {selection.kind === "vertex" ? "Vértice" : "Arista"}:
                    </strong>{" "}
                    <code>{selection.id}</code>
                    {selectedHexes.length > 0 && (
                      <span>
                        {" "}
                        ·{" "}
                        {selectedHexes
                          .map(
                            (hex) =>
                              `${TERRAIN_LABELS_ES[hex.terrain]}${
                                hex.numberToken !== null
                                  ? ` (${hex.numberToken})`
                                  : ""
                              }`,
                          )
                          .join(" / ")}
                      </span>
                    )}
                    {selectedPort && (
                      <span className="inspector-port">
                        {" "}
                        · <strong>{PORT_LABELS_ES[selectedPort.kind]}</strong>
                      </span>
                    )}
                  </>
                ) : (
                  <span className="field-hint">
                    Haz clic en un vértice o arista del tablero para
                    inspeccionarlo.
                  </span>
                )}
              </div>
              <p className="info-popover-help">
                Construye con los botones inferiores y arrastra tus cartas
                disponibles al tablero. Usa la rueda sobre el tablero para
                hacer zoom.
              </p>
            </div>
          </div>

          {showDevToolsPopover && gameView?.previewTools && (
            <div className="settings-popover-wrap" ref={devToolsWrapRef}>
              <button
                type="button"
                className="btn btn-outline btn-xs game-top-btn"
                aria-expanded={showDevTools}
                data-testid="devtools-toggle-btn"
                onClick={() => {
                  setShowSettings(false);
                  setShowInfoHelp(false);
                  setShowDevTools((prev) => !prev);
                }}
              >
                Dev
              </button>
              {showDevTools && (
                <div
                  className="settings-popover devtools-popover"
                  role="dialog"
                  aria-label="Herramientas experimentales"
                  data-testid="preview-tools"
                >
                  <strong className="devtools-title">
                    Herramientas · Preview
                  </strong>
                  <p className="field-hint" style={{ margin: 0 }}>
                    Solo para el anfitrión en entorno experimental.
                  </p>
                  <form
                    className="devtools-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      sendGameAction({
                        type: "PREVIEW_GRANT_RESOURCE",
                        resource: testResource,
                        amount: testAmount,
                      });
                    }}
                  >
                    <label className="trade-select-label">
                      <span>Recurso</span>
                      <select
                        value={testResource}
                        onChange={(event) => {
                          const resource = RESOURCE_ORDER.find(
                            (item) => item.key === event.target.value,
                          );
                          if (resource) {
                            setTestResource(resource.key);
                          }
                        }}
                      >
                        {RESOURCE_ORDER.map(({ key, label }) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="trade-select-label">
                      <span>Cantidad</span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        required
                        value={testAmount || ""}
                        onChange={(event) =>
                          setTestAmount(Number(event.target.value))
                        }
                      />
                    </label>
                    <button
                      type="submit"
                      className="btn btn-secondary btn-xs"
                      disabled={
                        wsState !== "connected" ||
                        (gameView.phase !== "PRE_ROLL" &&
                          gameView.phase !== "MAIN") ||
                        !Number.isInteger(testAmount) ||
                        testAmount < 1 ||
                        testAmount > 10
                      }
                    >
                      Añadir a mi mano
                    </button>
                  </form>
                  <label className="settings-sound-row">
                    <input
                      type="checkbox"
                      checked={gameView.previewTools.freeBuild}
                      disabled={wsState !== "connected"}
                      onChange={(event) => {
                        setBuildMode("none");
                        sendGameAction({
                          type: "PREVIEW_FREE_BUILD",
                          enabled: event.target.checked,
                        });
                      }}
                    />
                    <span>Construir gratis</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {isHost && (
            <button
              type="button"
              className="btn btn-outline btn-xs game-top-btn"
              onClick={returnToLobby}
            >
              Volver al lobby
            </button>
          )}
          <button
            type="button"
            className="btn btn-danger-outline btn-xs game-top-btn"
            onClick={handleLeave}
          >
            Salir
          </button>
        </div>
      </header>

      {/* 2. Top horizontal players strip (3-6 players) */}
      <section
        className={`players-strip-grid players-count-${Math.min(Math.max(playerCards.length, 3), 6)}`}
        data-testid="game-players-panel"
        aria-label="Jugadores de la partida"
      >
        {playerCards.map((p) => {
          const isActive = gameView?.activePlayerId === p.playerId;
          const isSelf = p.playerId === session.playerId;
          const isConnected = connectedById.get(p.playerId) ?? true;
          const cardPulse = anim.playerCardPulses[p.playerId] ?? 0;
          const displayedCards = anim.getDisplayedPlayerCardCount(
            p.playerId,
            p.resourceCount,
          );
          const playerVpPopups = anim.vpPopups.filter(
            (vp) => !vp.isLocalHidden && vp.playerId === p.playerId,
          );
          const hiddenVp =
            isSelf && gameView && gameView.phase !== "FINISHED"
              ? Math.max(0, gameView.myTotalVictoryPoints - p.victoryPoints)
              : 0;
          return (
            <article
              key={p.playerId}
              data-testid={`game-player-${p.name}`}
              data-player-id={p.playerId}
              className={`player-strip-card ${isSelf ? "is-self" : ""} ${
                isActive && gameView?.phase !== "FINISHED"
                  ? "is-active-turn"
                  : ""
              }`}
            >
              {playerVpPopups.map((vp) => (
                <span
                  key={vp.id}
                  className="vp-popup-badge"
                  aria-hidden="true"
                >
                  +{vp.delta} PV
                </span>
              ))}
              <div className="player-strip-head">
                <span className="player-strip-identity">
                  <PlayerColorSymbol
                    color={asPlayerColor(p.color)}
                    size={18}
                  />
                  <strong className="player-strip-name">{p.name}</strong>
                  {isSelf && <span className="badge badge-self">Tú</span>}
                  {isActive && gameView?.phase !== "FINISHED" && (
                    <span className="badge badge-host">Turno</span>
                  )}
                </span>
                <span
                  className={`presence-tag ${isConnected ? "online" : "offline"}`}
                  title={isConnected ? "Conectado" : "Desconectado"}
                >
                  {isConnected ? "●" : "○"}
                </span>
              </div>

              <div className="player-strip-stats">
                <span>
                  <strong>{p.victoryPoints} PV</strong>
                  {hiddenVp > 0 && (
                    <span
                      className="hidden-vp-tag"
                      data-testid="my-hidden-vp-tag"
                      title="Puntos de victoria ocultos en tu mano"
                    >
                      (+{hiddenVp})
                    </span>
                  )}
                </span>
                <span>·</span>
                <span
                  key={cardPulse}
                  className={`player-card-count ${
                    cardPulse > 0 ? "is-counter-pop" : ""
                  }`}
                >
                  {displayedCards} cartas
                </span>
                <span>·</span>
                <span title="Caballeros jugados / Ruta máxima">
                  ({p.knightsPlayed}C · {p.roadLength}R)
                </span>
                {p.devCardCount > 0 && (
                  <>
                    <span>·</span>
                    <span title="Cartas de desarrollo en mano">
                      {p.devCardCount} des.
                    </span>
                  </>
                )}
                {(p.hasLongestRoad || p.hasLargestArmy) && (
                  <span className="player-strip-awards">
                    {p.hasLongestRoad && (
                      <span
                        className="award-badge award-road"
                        title={`Gran Ruta Comercial · ${p.roadLength} tramos · +2 puntos de victoria`}
                      >
                        Gran Ruta +2
                      </span>
                    )}
                    {p.hasLargestArmy && (
                      <span
                        className="award-badge award-army"
                        title={`Gran Ejército · ${p.knightsPlayed} caballeros jugados · +2 puntos de victoria`}
                      >
                        Gran Ejército +2
                      </span>
                    )}
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {/* 3. Turn status banner */}
      {gameView && (
        <div
          className={`turn-banner ${isMyTurn && gameView.phase !== "FINISHED" ? "is-my-turn" : ""}`}
          data-testid="turn-banner"
        >
          <div className="turn-banner-left">
            {activePlayer && (
              <PlayerColorSymbol
                color={asPlayerColor(activePlayer.color)}
                size={20}
              />
            )}
            <span className="turn-banner-text">{turnHeadline}</span>
          </div>
          <div className="turn-banner-right">
            <span className="turn-phase-pill">{phasePillText}</span>
          </div>
        </div>
      )}

      {/* 4. Central 2-column workspace (~75% board / ~25% actions + trade) */}
      <div className="board-workspace">
        <div
          className={`board-stage-wrapper ${
            draggedDevCard ? "is-card-drop-target" : ""
          } ${draggedDevCard?.isOverBoard ? "is-card-drop-over" : ""}`}
          ref={boardDropZoneRef}
          data-testid="board-drop-zone"
        >
          <HexBoard
            board={board}
            gameView={gameView}
            selection={selection}
            buildMode={buildMode}
            highlightedNumber={anim.highlightedNumber}
            placedPieces={anim.placedPieces}
            robberAnim={anim.robberAnim}
            onSelect={setSelection}
            onPlaceSettlement={handlePlaceSettlement}
            onPlaceRoad={handlePlaceRoad}
            onBuildRoad={handleBuildRoad}
            onBuildSettlement={handleBuildSettlement}
            onBuildCity={handleBuildCity}
            onMoveRobber={handleMoveRobber}
            onPlaceFreeRoad={handlePlaceFreeRoad}
            onRegisterBridge={registerHexBridge}
          />
          {gameView && <BoardAwardCards view={gameView} />}
          {draggedDevCard && (
            <div
              className={`board-drop-overlay ${
                draggedDevCard.isOverBoard ? "is-over" : ""
              }`}
              aria-hidden="true"
            >
              <span className="board-drop-pill">
                {draggedDevCard.isOverBoard
                  ? `Suelta para jugar: ${draggedDevCard.title}`
                  : `Arrastra aquí para jugar: ${draggedDevCard.title}`}
              </span>
            </div>
          )}
        </div>

        <aside className="board-sidebar" data-testid="board-sidebar">
          {gameView && (
            <RobberPanel
              gameView={gameView}
              isMyTurn={isMyTurn}
              onSendAction={sendGameAction}
            />
          )}

          {gameView && (
            <section
              className="hud-side-card dice-card"
              data-testid="turn-controls"
            >
              <div className="hud-side-head">
                <span className="panel-heading-row">
                  <SectionIcon kind="dice" size={16} />
                  <h3 className="panel-section-title">
                    {isPlayPhase ? "Dados y turno" : "Colocación inicial"}
                  </h3>
                </span>
                <div className="roll-history" data-testid="roll-history">
                  {gameView.rollHistory.length > 0 && (
                    <div className="roll-history-pills">
                      {[...gameView.rollHistory]
                        .slice(-3)
                        .reverse()
                        .map((r) => (
                          <span
                            key={`${r.turnNumber}-${r.rolledBy}-${r.die1}-${r.die2}`}
                            className={`roll-pill ${r.total === 7 ? "is-seven" : ""}`}
                          >
                            T{r.turnNumber}:{r.total}
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              </div>

              {isPlayPhase ? (
                <>
                  <div className="dice-stage">
                    <DiceAnimation
                      lastRoll={gameView.lastRoll}
                      diceAnim={anim.diceAnim}
                    />
                  </div>

                  {gameView.phase === "PRE_ROLL" && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm dice-cta-btn"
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
                      className="btn btn-secondary btn-sm dice-cta-btn"
                      data-testid="end-turn-btn"
                      disabled={!canEndTurn}
                      onClick={handleEndTurn}
                    >
                      Terminar turno
                    </button>
                  )}
                </>
              ) : (
                <p className="setup-sidebar-note">
                  {isMyTurn
                    ? gameView.setupSubStep === "PLACE_ROAD"
                      ? "Selecciona una arista resaltada para tu camino inicial."
                      : "Elige una intersección resaltada del tablero para tu poblado."
                    : `Esperando a ${activePlayer?.name ?? "jugador"}...`}
                </p>
              )}
            </section>
          )}

          {gameView && (
            <TradePanel
              gameView={gameView}
              isMyTurn={isMyTurn}
              onSendAction={sendGameAction}
            />
          )}

          {gameView && (
            <ActionLogDrawer events={gameView.events} visuallyHidden />
          )}
        </aside>
      </div>

      {/* 5. Unified full-width bottom HUD bar (Resources | Construction | My Dev Cards) */}
      <footer className="bottom-hud-bar" data-testid="bottom-hud-bar">
        <section
          className="hud-zone hud-zone-resources"
          data-testid="my-hand-panel"
          data-animating-resources={
            anim.isAnimatingResources ? "true" : "false"
          }
        >
          <div className="hud-zone-header">
            <span className="hud-zone-label">Recursos</span>
            {gameView && (
              <div className="hud-zone-meta-pills">
                <span className="resource-meta-pv">
                  PV:{" "}
                  <strong>
                    {gameView.myTotalVictoryPoints}/{gameView.victoryPointsToWin}
                  </strong>
                  {anim.vpPopups
                    .filter((vp) => vp.isLocalHidden)
                    .map((vp) => (
                      <span
                        key={vp.id}
                        className="vp-popup-badge"
                        aria-hidden="true"
                      >
                        +{vp.delta} PV
                      </span>
                    ))}
                </span>
                <span
                  className={`resource-meta-total-cards ${
                    anim.displayedResources.lumber +
                      anim.displayedResources.brick +
                      anim.displayedResources.wool +
                      anim.displayedResources.grain +
                      anim.displayedResources.ore >
                    7
                      ? "is-over-limit"
                      : ""
                  }`}
                  data-testid="my-total-cards"
                  title="Total de cartas de recurso en tu mano (máx. 7 sin riesgo de descarte con un 7)"
                >
                  Cartas:{" "}
                  <strong>
                    {anim.displayedResources.lumber +
                      anim.displayedResources.brick +
                      anim.displayedResources.wool +
                      anim.displayedResources.grain +
                      anim.displayedResources.ore}
                  </strong>
                </span>
              </div>
            )}
          </div>

          <div className="resource-bar-grid">
            {RESOURCE_ORDER.map((res) => {
              const resBadges = anim.spendBadges.filter(
                (b) => b.resource === res.key,
              );
              const pulseKey = anim.resourcePulses[res.key];
              const hasSpend = resBadges.some((b) => b.delta < 0);
              const hasGain = resBadges.some((b) => b.delta > 0);
              return (
                <div
                  key={res.key}
                  className={`resource-chip resource-bar-card res-${res.key} ${
                    hasSpend ? "is-spending" : ""
                  } ${hasGain ? "is-gaining" : ""}`}
                  data-testid={`my-resource-${res.key}`}
                  title={res.label}
                >
                  <ResourceIcon kind={res.key} size={24} />
                  <div className="resource-bar-info">
                    <CounterAnimation
                      value={anim.displayedResources[res.key]}
                      pulseKey={pulseKey ?? 0}
                      badges={resBadges}
                    />
                    <span className="resource-bar-name">{res.label}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {gameView && meInGame && (
            <div className="resource-bar-meta">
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
          )}
        </section>

        <BuildingCostsPanel
          gameView={gameView}
          isMyTurn={isMyTurn}
          buildMode={buildMode}
          canBuildRoad={canBuildRoad}
          canBuildSettlement={canBuildSettlement}
          canBuildCity={canBuildCity}
          onToggleBuildMode={handleToggleBuildMode}
          onBuyDevCard={handleBuyDevCard}
        />

        <DevCardsPanel
          gameView={gameView}
          isMyTurn={isMyTurn}
          onSendAction={sendGameAction}
          boardDropZoneRef={boardDropZoneRef}
          onDragStateChange={setDraggedDevCard}
        />
      </footer>

      {/* Victory summary overlay */}
      {gameView?.phase === "FINISHED" && !hideVictoryOverlay && (
        <div
          className="victory-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Resumen final de partida"
        >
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
                    Alcanzó{" "}
                    {winnerPlayer?.victoryPoints ?? gameView.victoryPointsToWin}{" "}
                    de {gameView.victoryPointsToWin} PV reglamentarios en el
                    turno {gameView.turnNumber}.
                  </p>
                </div>
              </div>
              <div className="victory-banner-actions">
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  onClick={() => setHideVictoryOverlay(true)}
                >
                  Ver tablero
                </button>
                {isHost && (
                  <button
                    type="button"
                    className="btn btn-primary btn-xs"
                    onClick={returnToLobby}
                  >
                    Volver al lobby
                  </button>
                )}
              </div>
            </div>
            <div className="victory-table-wrap">
              <table
                className="victory-table"
                data-testid="victory-breakdown-table"
              >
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
        </div>
      )}

      <AnimationManager
        flights={anim.flights}
        cardDraws={anim.cardDraws}
        onFlightArrive={anim.onFlightArrive}
        onFlightDone={anim.onFlightDone}
        onCardDrawDone={anim.onCardDrawDone}
      />
    </div>
  );
}
