import {
  type CSSProperties,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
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
import {
  HUD_SCALE_VALUES,
  type HudScalePreset,
  getHudScale,
  setHudScale,
} from "../lib/hud-prefs.js";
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
import { DiscardDrawer, RobberTopBanner } from "./RobberPanel.js";
import {
  ActiveTradeOfferCard,
  TradeDrawer,
  type TradeDrawerState,
} from "./TradePanel.js";
import {
  type BoardSelection,
  type BuildMode,
  HexBoard,
} from "./board/HexBoard.js";
import { PORT_LABELS_ES, TERRAIN_LABELS_ES } from "./board/TerrainArt.js";
import { AnchorIcon, ResourceIcon, SectionIcon } from "./icons/GameIcons.js";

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

const MOBILE_END_TURN_DELAY_MS = 400;

const MOBILE_HUD_QUERY =
  "(max-width: 700px), (max-width: 1023px) and (max-height: 520px), (max-width: 1180px) and (pointer: coarse)";

function subscribeToMobileHud(onChange: () => void) {
  const media = window.matchMedia(MOBILE_HUD_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function isMobileHud() {
  return window.matchMedia(MOBILE_HUD_QUERY).matches;
}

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
  const mobileHud = useSyncExternalStore(subscribeToMobileHud, isMobileHud);
  const [showCards, setShowCards] = useState(false);
  const [rollPending, setRollPending] = useState(false);
  const rollPendingRef = useRef(false);
  const [mobileEndTurnReady, setMobileEndTurnReady] = useState(false);
  const tradeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const cardsButtonRef = useRef<HTMLButtonElement | null>(null);
  const boardPageRef = useRef<HTMLDivElement | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [selection, setSelection] = useState<BoardSelection>(null);
  const [buildMode, setBuildMode] = useState<BuildMode>("none");
  const [tradeDrawer, setTradeDrawer] = useState<TradeDrawerState>(null);
  const [testResource, setTestResource] =
    useState<(typeof RESOURCE_ORDER)[number]["key"]>("lumber");
  const [testAmount, setTestAmount] = useState(1);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [animMode, setAnimMode] = useState<AnimationMode>(() =>
    getAnimationMode(),
  );
  const [hudScale, setHudScaleState] = useState<HudScalePreset>(() =>
    getHudScale(),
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
  const actionError = useRoomStore((s) => s.error);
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
  const winnerPlayer = gameView?.winnerPlayerId
    ? gameView.players.find((p) => p.playerId === gameView.winnerPlayerId)
    : undefined;
  const isMyTurn = gameView?.activePlayerId === session.playerId;
  const botIds = useMemo(
    () => new Set(room.players.filter((player) => player.isBot).map((player) => player.playerId)),
    [room.players],
  );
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
    if (
      !gameView ||
      gameView.phase === "SETUP_FORWARD" ||
      gameView.phase === "SETUP_REVERSE" ||
      gameView.phase === "DISCARD" ||
      gameView.phase === "FINISHED"
    ) {
      setTradeDrawer(null);
    }
  }, [gameView]);

  useEffect(() => {
    if (gameView?.phase === "DISCARD" || gameView?.phase === "FINISHED") {
      setShowCards(false);
    }
  }, [gameView?.phase]);

  useEffect(() => {
    if (gameView?.phase !== "FINISHED") {
      setHideVictoryOverlay(false);
    }
  }, [gameView?.phase]);

  useEffect(() => {
    const syncFullscreen = () => {
      setFullscreen(document.fullscreenElement === boardPageRef.current);
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  const closeCards = useCallback(() => {
    setShowCards(false);
    cardsButtonRef.current?.focus();
  }, []);

  const closeTrade = useCallback(() => {
    setTradeDrawer(null);
    if (mobileHud) tradeTriggerRef.current?.focus({ preventScroll: true });
  }, [mobileHud]);

  const toggleTrade = (
    next: NonNullable<TradeDrawerState>,
    trigger: HTMLButtonElement,
  ) => {
    tradeTriggerRef.current = trigger;
    setShowCards(false);
    setTradeDrawer((current) => {
      if (
        current?.kind === next.kind &&
        (next.kind === "bank" ||
          (current.kind === "player" &&
            current.targetPlayerId === next.targetPlayerId))
      ) {
        return null;
      }
      return next;
    });
  };

  const hasOpenHeaderPopover = showSettings || showInfoHelp || showDevTools;

  useEffect(() => {
    if (!hasOpenHeaderPopover && tradeDrawer === null && !showCards) {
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
        if (tradeDrawer) closeTrade();
        if (showCards) closeCards();
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    hasOpenHeaderPopover,
    showSettings,
    showInfoHelp,
    showDevTools,
    tradeDrawer,
    showCards,
    closeCards,
    closeTrade,
  ]);

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const handleSelectAnimMode = (nextMode: AnimationMode) => {
    setAnimMode(nextMode);
    setAnimationMode(nextMode);
  };

  const handleSelectHudScale = (preset: HudScalePreset) => {
    setHudScaleState(preset);
    setHudScale(preset);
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

  const handleEndTurn = useCallback(() => {
    setBuildMode("none");
    setTradeDrawer(null);
    setShowCards(false);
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

  let turnStatusShort = "Partida";
  if (gameView) {
    if (gameView.phase === "FINISHED") {
      turnStatusShort = `Victoria · ${winnerPlayer?.name ?? "Fin"}`;
    } else if (gameView.phase === "DISCARD") {
      const myDiscard = gameView.pendingDiscards[session.playerId];
      turnStatusShort =
        myDiscard !== undefined ? `Descarta ${myDiscard}` : "Descartes";
    } else if (gameView.phase === "MOVE_ROBBER") {
      turnStatusShort = isMyTurn
        ? "Tu turno · Ladrón"
        : `${activePlayer?.name ?? ""} · Ladrón`;
    } else if (gameView.phase === "STEAL_ROBBER") {
      turnStatusShort = isMyTurn
        ? "Tu turno · Robo"
        : `${activePlayer?.name ?? ""} · Robo`;
    } else if (gameView.phase === "ROAD_BUILDING") {
      turnStatusShort = isMyTurn
        ? `Tu turno · ${gameView.freeRoadsRemaining} camino(s)`
        : `${activePlayer?.name ?? ""} · Carreteras`;
    } else if (gameView.phase === "PRE_ROLL") {
      turnStatusShort = isMyTurn
        ? "Tu turno · Tirar dados"
        : `${activePlayer?.name ?? ""} · Tirar dados`;
    } else if (gameView.phase === "MAIN") {
      if (isMyTurn) {
        if (buildMode === "road") {
          turnStatusShort = "Tu turno · Colocar camino";
        } else if (buildMode === "settlement") {
          turnStatusShort = "Tu turno · Colocar poblado";
        } else if (buildMode === "city") {
          turnStatusShort = "Tu turno · Ampliar a ciudad";
        } else {
          turnStatusShort = "Tu turno · Principal";
        }
      } else {
        turnStatusShort = `${activePlayer?.name ?? ""} · Principal`;
      }
    } else if (isMyTurn) {
      if (gameView.setupSubStep === "PLACE_ROAD") {
        turnStatusShort = "Tu turno · Camino inicial";
      } else if (gameView.phase === "SETUP_REVERSE") {
        turnStatusShort = "Tu turno · 2.º poblado";
      } else {
        turnStatusShort = "Tu turno · 1.er poblado";
      }
    } else {
      turnStatusShort = `${activePlayer?.name ?? "Jugador"} · ${
        gameView.setupSubStep === "PLACE_ROAD" ? "Camino inicial" : "Colocación"
      }`;
    }
  }

  const isPlayPhase =
    gameView !== null &&
    gameView.phase !== "SETUP_FORWARD" &&
    gameView.phase !== "SETUP_REVERSE";
  const canRoll = Boolean(isMyTurn && gameView?.phase === "PRE_ROLL");
  const turnNumber = gameView?.turnNumber;
  const rollAllowed = canRoll && wsState === "connected";

  useEffect(() => {
    rollPendingRef.current = false;
    setRollPending(false);
  }, [rollAllowed, turnNumber]);

  useEffect(() => {
    if (actionError) {
      rollPendingRef.current = false;
      setRollPending(false);
    }
  }, [actionError]);

  const handleRollDice = () => {
    if (!rollAllowed || rollPendingRef.current) return;
    rollPendingRef.current = true;
    setRollPending(true);
    sendGameAction({ type: "ROLL_DICE" });
  };

  const canEndTurn = Boolean(isMyTurn && gameView?.phase === "MAIN");
  const mobileCanEndTurn =
    canEndTurn && wsState === "connected" && mobileEndTurnReady;

  useLayoutEffect(() => {
    // The same button changes action on the server response. Give a second tap
    // from the roll gesture time to finish before arming the end-turn action.
    setMobileEndTurnReady(false);
    if (!mobileHud || !canEndTurn) return;
    const timeout = window.setTimeout(
      () => setMobileEndTurnReady(true),
      MOBILE_END_TURN_DELAY_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [mobileHud, canEndTurn, turnNumber]);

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
  const canOpenTradeDock = Boolean(
    gameView &&
      isPlayPhase &&
      gameView.phase !== "FINISHED" &&
      (!mobileHud || gameView.phase !== "DISCARD"),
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

  const totalResourceCards =
    anim.displayedResources.lumber +
    anim.displayedResources.brick +
    anim.displayedResources.wool +
    anim.displayedResources.grain +
    anim.displayedResources.ore;

  const roomActions = (
    <>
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
    </>
  );

  return (
    <div
      className={mobileHud ? "board-page is-mobile-hud" : "board-page"}
      ref={boardPageRef}
      data-testid="board-screen"
      data-hud-scale={hudScale}
      style={{ "--hud-scale": HUD_SCALE_VALUES[hudScale] } as CSSProperties}
    >
      {/* 1. Full-bleed background board (extends behind every floating panel) */}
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
          mobileHud={mobileHud}
        />
        {draggedDevCard && (
          <div
            className={`board-drop-overlay ${
              draggedDevCard.isOverBoard ? "is-over" : ""
            }`}
            aria-hidden="true"
          >
            <span className="board-drop-pill">
              {draggedDevCard.isOverBoard
                ? `Suelta: ${draggedDevCard.title}`
                : draggedDevCard.title}
            </span>
          </div>
        )}
      </div>

      {/* 2. Floating compact topbar */}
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
            className="btn btn-outline btn-xs game-top-btn desktop-sound-toggle"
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
                <div className="settings-section desktop-hud-scale">
                  <span className="settings-label">Tamaño del HUD</span>
                  <div className="settings-scale-group">
                    <button
                      type="button"
                      data-testid="hud-scale-compact"
                      className={`settings-mode-btn ${hudScale === "compact" ? "is-active" : ""}`}
                      onClick={() => handleSelectHudScale("compact")}
                    >
                      Pequeño
                    </button>
                    <button
                      type="button"
                      data-testid="hud-scale-normal"
                      className={`settings-mode-btn ${hudScale === "normal" ? "is-active" : ""}`}
                      onClick={() => handleSelectHudScale("normal")}
                    >
                      Normal
                    </button>
                    <button
                      type="button"
                      data-testid="hud-scale-large"
                      className={`settings-mode-btn ${hudScale === "large" ? "is-active" : ""}`}
                      onClick={() => handleSelectHudScale("large")}
                    >
                      Grande
                    </button>
                    <button
                      type="button"
                      data-testid="hud-scale-xlarge"
                      className={`settings-mode-btn ${hudScale === "xlarge" ? "is-active" : ""}`}
                      onClick={() => handleSelectHudScale("xlarge")}
                    >
                      Muy grande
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
                {mobileHud && (
                  <div className="mobile-settings-actions">
                    {document.fullscreenEnabled && (
                      <button
                        type="button"
                        className="btn btn-outline btn-xs game-top-btn"
                        onClick={() => {
                          const operation = fullscreen
                            ? document.exitFullscreen()
                            : boardPageRef.current?.requestFullscreen();
                          void operation?.catch(() => setFullscreen(false));
                        }}
                      >
                        {fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
                      </button>
                    )}
                    {roomActions}
                  </div>
                )}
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
                    Selecciona un vértice o arista.
                  </span>
                )}
              </div>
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

          {!mobileHud && roomActions}
        </div>
      </header>

      {/* 3. Floating vertical left column (Players + Award cards) */}
      <div className="board-left-column">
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
          const isTradeSelected =
            tradeDrawer?.kind === "player" &&
            tradeDrawer.targetPlayerId === (isSelf ? "all" : p.playerId);
          const isAwardCelebrating =
            (anim.playerAwardPulses[p.playerId] ?? 0) > 0;

          return (
            <article
              key={p.playerId}
              data-testid={`game-player-${p.name}`}
              data-player-id={p.playerId}
              data-knights-played={p.knightsPlayed}
              data-road-length={p.roadLength}
              className={`player-strip-card ${isSelf ? "is-self" : ""} ${
                isActive && gameView?.phase !== "FINISHED"
                  ? "is-active-turn"
                  : ""
              } ${isAwardCelebrating ? "is-award-celebrating" : ""}`}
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
              {gameView && (
                <BoardAwardCards
                  view={gameView}
                  playerId={p.playerId}
                  compact
                  pendingAwardKinds={anim.pendingAwardsByPlayer[p.playerId]}
                  recentlyLandedKinds={
                    anim.recentlyLandedAwardsByPlayer[p.playerId]
                  }
                />
              )}
              <div className="player-strip-main">
                <div className="player-strip-head">
                  <span className="player-strip-identity">
                    <PlayerColorSymbol
                      color={asPlayerColor(p.color)}
                      size={16}
                    />
                    <strong className="player-strip-name">
                      {p.name}
                      {botIds.has(p.playerId) ? " · Bot" : ""}
                      {isSelf ? " · Tú" : ""}
                    </strong>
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

                <div className="player-strip-bottom">
                  <div className="player-strip-stats">
                    <span>
                      <strong>{p.victoryPoints} PV</strong>
                      {hiddenVp > 0 && (
                        <span
                          className="hidden-vp-tag"
                          data-testid="my-hidden-vp-tag"
                          title="Puntos de victoria ocultos"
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
                  </div>

                  {isSelf ? (
                    <button
                      type="button"
                      data-testid="open-general-trade-btn"
                      disabled={!canOpenTradeDock}
                      className={`player-trade-btn ${isTradeSelected ? "is-active" : ""}`}
                      onClick={(event) =>
                        toggleTrade({ kind: "player", targetPlayerId: "all" }, event.currentTarget)
                      }
                    >
                      Oferta general
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid={`trade-player-${p.name}`}
                      disabled={!canOpenTradeDock}
                      className={`player-trade-btn ${isTradeSelected ? "is-active" : ""}`}
                      onClick={(event) =>
                        toggleTrade({ kind: "player", targetPlayerId: p.playerId }, event.currentTarget)
                      }
                    >
                      Comerciar
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
        </section>
      </div>

      {/* 4b. Top-center contextual robber alert */}
      {gameView && (
        <RobberTopBanner
          gameView={gameView}
          isMyTurn={isMyTurn}
          onSendAction={sendGameAction}
        />
      )}

      {/* 5. Floating right column (Dice & Turn | Active Offer | Dev Cards) */}
      <aside className="board-sidebar" data-testid="board-sidebar">
        {gameView && (
          <section
            className={`hud-side-card dice-card ${
              isMyTurn && gameView.phase !== "FINISHED" ? "is-my-turn-glow" : ""
            }`}
            data-testid="turn-controls"
          >
            <div className="game-turn-readout">
              <div className="hud-side-head">
                <span className="panel-heading-row">
                  <SectionIcon kind="dice" size={16} />
                  <h3 className="panel-section-title">Dados y turno</h3>
                </span>
                <div className="hud-turn-meta">
                  <span className="roll-pill">Turno {gameView.turnNumber}</span>
                </div>
              </div>

              <div
                className={`sidebar-turn-status ${isMyTurn && gameView.phase !== "FINISHED" ? "is-my-turn" : ""}`}
                data-testid="turn-banner"
              >
                {activePlayer && (
                  <PlayerColorSymbol
                    color={asPlayerColor(activePlayer.color)}
                    size={15}
                  />
                )}
                <span>{turnStatusShort}</span>
              </div>

              {mobileHud && gameView.phase === "PRE_ROLL" ? (
                <button
                  type="button"
                  className="dice-stage mobile-dice-button"
                  data-testid="roll-dice-readout-btn"
                  aria-label="Tirar dados desde el marcador"
                  disabled={!rollAllowed || rollPending}
                  onClick={handleRollDice}
                >
                  <DiceAnimation
                    lastRoll={gameView.lastRoll}
                    diceAnim={anim.diceAnim}
                  />
                </button>
              ) : (
                <div className="dice-stage">
                  <DiceAnimation
                    lastRoll={gameView.lastRoll}
                    diceAnim={anim.diceAnim}
                  />
                </div>
              )}
            </div>

            {mobileHud ? (
              <button
                type="button"
                className={`btn btn-sm dice-cta-btn mobile-turn-action ${
                  gameView.phase === "PRE_ROLL" ? "btn-primary" : "btn-secondary"
                }`}
                data-testid={gameView.phase === "PRE_ROLL" ? "roll-dice-btn" : "end-turn-btn"}
                disabled={gameView.phase === "PRE_ROLL"
                  ? !rollAllowed || rollPending
                  : !mobileCanEndTurn}
                onClick={gameView.phase === "PRE_ROLL" ? handleRollDice : handleEndTurn}
              >
                {gameView.phase === "PRE_ROLL" ? "Tirar dados" : "Terminar turno"}
              </button>
            ) : isPlayPhase && gameView.phase === "PRE_ROLL" ? (
              <button
                type="button"
                className="btn btn-primary btn-sm dice-cta-btn"
                data-testid="roll-dice-btn"
                disabled={!rollAllowed || rollPending}
                onClick={handleRollDice}
              >
                Tirar dados
              </button>
            ) : isPlayPhase && gameView.phase === "MAIN" ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm dice-cta-btn"
                data-testid="end-turn-btn"
                disabled={!canEndTurn}
                onClick={handleEndTurn}
              >
                Terminar turno
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm dice-cta-btn dice-cta-locked"
                data-testid="dice-cta-locked"
                disabled
                aria-label="Acción no disponible"
              >
                {"\u00A0"}
              </button>
            )}
          </section>
        )}

        {mobileHud && (
          <button
            type="button"
            className="btn btn-outline mobile-cards-button"
            ref={cardsButtonRef}
            data-testid="open-dev-cards-btn"
            disabled={gameView?.phase === "DISCARD"}
            aria-expanded={showCards}
            aria-controls="development-hand"
            onClick={() => {
              setTradeDrawer(null);
              setShowCards((open) => !open);
            }}
          >
            Mis cartas{gameView ? ` (${gameView.myDevCards.length})` : ""}
          </button>
        )}
        <DevCardsPanel
          hidden={mobileHud && !showCards}
          onClose={mobileHud ? closeCards : undefined}
          gameView={gameView}
          isMyTurn={isMyTurn}
          onSendAction={sendGameAction}
          boardDropZoneRef={boardDropZoneRef}
          onDragStateChange={setDraggedDevCard}
        />

        {gameView && (
          <ActiveTradeOfferCard
            gameView={gameView}
            onSendAction={sendGameAction}
          />
        )}

        {gameView && (
          <ActionLogDrawer events={gameView.events} visuallyHidden />
        )}
      </aside>

      {/* 6. Centered floating bottom dock (~55% width): Expandable Trade/Discard + Resources/Bank + Build */}
      <footer className="bottom-hud-bar" data-testid="bottom-hud-bar">
        {gameView && (
          <DiscardDrawer gameView={gameView} onSendAction={sendGameAction} />
        )}

        {gameView && tradeDrawer && gameView.phase !== "DISCARD" && (
          <TradeDrawer
            gameView={gameView}
            isMyTurn={isMyTurn}
            mode={tradeDrawer}
            onChangeMode={setTradeDrawer}
            onClose={closeTrade}
            onSendAction={sendGameAction}
          />
        )}

        <section
          className="hud-resources-row"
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
                  <strong>
                    {gameView.myTotalVictoryPoints}/{gameView.victoryPointsToWin}
                  </strong>{" "}
                  PV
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
                <span>·</span>
                <span
                  className={`resource-meta-total-cards ${
                    totalResourceCards > 7 ? "is-over-limit" : ""
                  }`}
                  data-testid="my-total-cards"
                >
                  <strong>{totalResourceCards}</strong> cartas
                </span>
              </div>
            )}
          </div>

          <div className="resource-bank-grid">
            <div className="resource-cards">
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
                    <div className="resource-bar-top">
                      <ResourceIcon kind={res.key} size={22} />
                      <CounterAnimation
                        value={anim.displayedResources[res.key]}
                        pulseKey={pulseKey ?? 0}
                        badges={resBadges}
                      />
                    </div>
                    <span className="resource-bar-name">{res.label}</span>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="open-bank-trade-btn"
              disabled={!canOpenTradeDock}
              aria-pressed={tradeDrawer?.kind === "bank"}
              className={`bank-trade-tile ${
                tradeDrawer?.kind === "bank" ? "is-open" : ""
              }`}
              title="Banco / Puertos"
              onClick={(event) => toggleTrade({ kind: "bank" }, event.currentTarget)}
            >
              <AnchorIcon size={20} />
              <span className="bank-trade-label">Banco</span>
            </button>
          </div>
        </section>

        {mobileHud && (
          <button
            type="button"
            data-testid="mobile-trade-btn"
            className="btn btn-outline mobile-trade-button"
            aria-expanded={tradeDrawer?.kind === "player" && tradeDrawer.targetPlayerId === "all"}
            disabled={!canOpenTradeDock}
            onClick={(event) =>
              toggleTrade({ kind: "player", targetPlayerId: "all" }, event.currentTarget)
            }
          >
            Comercio
          </button>
        )}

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
                    {winnerPlayer?.victoryPoints ?? gameView.victoryPointsToWin}{" "}
                    / {gameView.victoryPointsToWin} PV · Turno{" "}
                    {gameView.turnNumber}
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
        awardGrants={anim.awardGrants}
        onFlightArrive={anim.onFlightArrive}
        onFlightDone={anim.onFlightDone}
        onCardDrawDone={anim.onCardDrawDone}
        onAwardArrive={anim.onAwardArrive}
        onAwardDone={anim.onAwardDone}
      />
    </div>
  );
}
