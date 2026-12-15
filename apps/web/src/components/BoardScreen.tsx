import "../styles/board.css";
import "../styles/exchange.css";
import "../styles/resource-selection.css";
import "../styles/development.css";
import "../styles/game.css";
import "../styles/game-dialogs.css";
import "../styles/mobile-game.css";
import "../styles/motion.css";
import {
  type CSSProperties, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore,
} from "react";
import type { PlayerViewDto, RoomInfo } from "@catan/protocol";
import { AnimationManager } from "../animations/AnimationManager.js";
import type { HexScreenBridge } from "../animations/animation-types.js";
import { useAnimationManager } from "../animations/useAnimationManager.js";
import { HUD_SCALE_VALUES } from "../lib/hud-prefs.js";
import { projectIsland } from "../lib/island-projection.js";
import { PLACEMENT_NAMES, type BoardSelection, type BuildMode } from "../lib/placements.js";
import { useRollGuard } from "../lib/roll-guard.js";
import { useRoomStore } from "../store/useRoomStore.js";
import { ActionLogDrawer } from "./ActionLogDrawer.js";
import { BuildingCostsPanel } from "./BuildingCostsPanel.js";
import { DevCardsPanel, type DraggedDevCardState } from "./DevCardsPanel.js";
import { ConfirmDialog } from "./Dialog.js";
import { Preferences, usePreferences } from "./Preferences.js";
import { RobberPanel } from "./RobberPanel.js";
import { TradeDrawer, type TradeDrawerState } from "./TradePanel.js";
import { TradeOffer } from "./TradeOffer.js";
import { HexBoard } from "./board/HexBoard.js";
import { usePlacement } from "./board/usePlacement.js";
import { BoardDetails } from "./game/BoardDetails.js";
import { Commands } from "./game/Commands.js";
import { GameHeader, type HeaderPanel } from "./game/GameHeader.js";
import { Inventory } from "./game/Inventory.js";
import { PlayerDetails, Players } from "./game/Players.js";
import { PreviewTools } from "./game/PreviewTools.js";
import { Results } from "./game/Results.js";
import { Turn } from "./game/Turn.js";
import { LineIcon } from "./icons/LineIcon.js";

type Panel = TradeDrawerState | HeaderPanel | "cards" | "build" | "leave" | "lobby"
  | { kind: "profile"; id: string };

const MOBILE = "(max-width: 940px), (max-height: 600px), (orientation: portrait) and (max-width: 1280px)";
function subscribe(listener: () => void) {
  const media = window.matchMedia(MOBILE);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function compactScreen() {
  return window.matchMedia(MOBILE).matches;
}

export function BoardScreen({ room, view, leave }: {
  room: RoomInfo;
  view: PlayerViewDto;
  leave: () => void;
}) {
  const mobile = useSyncExternalStore(subscribe, compactScreen);
  const preferences = usePreferences();
  const [panel, open] = useState<Panel>(null);
  const [resultsHidden, hideResults] = useState(false);
  const [mode, build] = useState<BuildMode>("none");
  const [selection, select] = useState<BoardSelection>(null);
  const [dragged, drag] = useState<DraggedDevCardState | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  const bridge = useRef<HexScreenBridge | null>(null);
  const register = useCallback((next: HexScreenBridge | null) => { bridge.current = next; }, []);
  const guardRoll = useRollGuard();
  const send = useRoomStore((s) => s.sendGameAction);
  const returnToLobby = useRoomStore((s) => s.returnToLobby);
  const offline = useRoomStore((s) => s.wsState !== "connected");
  const pending = useRoomStore((s) => Boolean(s.pendingActionId));
  const error = useRoomStore((s) => s.error);
  const disabled = pending || offline;
  const { viewerPlayerId, phase, board, activeTradeOffer: offer } = view;
  const own = view.activePlayerId === viewerPlayerId;
  const host = viewerPlayerId === room.hostPlayerId;
  const preview = Boolean(host && view.previewTools);
  const finished = phase === "FINISHED";
  const required = view.navigation?.goldPlayer === viewerPlayerId || (phase === "DISCARD" && Boolean(view.pendingDiscards[viewerPlayerId])) ||
    (phase === "STEAL_ROBBER" && own);
  const incoming = offer && offer.fromPlayerId !== viewerPlayerId &&
    (!offer.toPlayerId || offer.toPlayerId === viewerPlayerId) && !offer.declinedBy.includes(viewerPlayerId) ? offer.id : null;
  const activeOfferBot = offer && room.players.some((p) => p.isBot && p.playerId === offer.fromPlayerId);
  const island = useMemo(() => projectIsland(board.hexes, board.ports), [board.hexes, board.ports]);
  const pace = room.players.some((player) => player.isBot) ? room.config.botPace : "normal";
  const anim = useAnimationManager(view, preferences.mode, bridge, pace, !offline, preferences.sound, preferences.scale);
  const placement = usePlacement(view, mode, !disabled, send, build);
  const close = useCallback(() => open(null), []);
  const profile = panel && typeof panel === "object" && panel.kind === "profile"
    ? view.players.find((p) => p.playerId === panel.id) : undefined;
  const trade = panel && typeof panel === "object" && panel.kind !== "profile" ? panel : null;
  const roll = () => send({ type: "ROLL_DICE" });

  useEffect(() => {
    if (!own || phase !== "MAIN") build(own && view.navigation?.sites.length && (
      phase === "ROAD_BUILDING" && !view.legalRoadEdges.length ||
      view.setupSubStep === "PLACE_ROAD" && !view.legalEdges.length) ? "ship" : "none");
  }, [phase, own, view.revision, view.navigation, view.setupSubStep, view.legalEdges, view.legalRoadEdges]);

  useEffect(() => {
    if (required || finished || incoming) {
      open((current) => !required && !finished && (current === "leave" || current === "lobby") ? current : null);
    }
  }, [required, finished, incoming]);

  useEffect(() => {
    if (!mobile && panel === "cards") close();
  }, [mobile, panel, close]);

  function keydown(event: React.KeyboardEvent) {
    if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
    if (placement.action) placement.cancel();
    else if (mode !== "none") build("none");
    else select(null);
  }

  const freeRoute = own && (phase === "ROAD_BUILDING" || view.setupSubStep === "PLACE_ROAD");
  const roadAvailable = phase === "ROAD_BUILDING" ? view.legalRoadEdges.length : view.legalEdges.length;
  return (
    <div className={"board-page" + (mobile ? " is-mobile-hud" : "")} data-testid="board-screen"
      data-pace={pace} data-hud-scale={preferences.scale} data-many={view.players.length > 4}
      style={{
        "--hud-scale": HUD_SCALE_VALUES[preferences.scale],
        "--piece-ms": anim.placedPieces ? anim.placedPieces.durationMs + "ms" : undefined,
      } as CSSProperties}
      onClickCapture={guardRoll} onKeyDown={keydown}>
      <div className="board-stage-wrapper" ref={zone} data-testid="board-drop-zone">
        <HexBoard board={board} gameView={view} island={island} selection={selection} onSelect={select}
          targets={placement.targets} aimed={placement.aimed} choose={placement.choose}
          highlightedNumber={anim.highlightedNumber} placedPieces={anim.placedPieces} robberAnim={anim.robberAnim}
          onRegisterBridge={register} mobileHud={mobile}/>
        {dragged && <div className="board-drop-overlay" data-over={dragged.isOverBoard} aria-hidden="true">
          {dragged.isOverBoard ? "Suelta para jugar" : "Lleva la carta a la isla"} · {dragged.title}
        </div>}
      </div>
      <GameHeader roomCode={room.roomCode} preview={preview} offline={offline} pending={pending}
        selected={Boolean(selection)} open={open}/>
      <Players view={view} room={room} anim={anim} mode={preferences.mode} inspect={(id) => open({ kind: "profile", id })}/>
      <aside className="board-sidebar" data-testid="board-sidebar">
        <Turn view={view} mode={mode} dice={anim.diceAnim} disabled={disabled} roll={roll} history={() => open("history")}/>
        <DevCardsPanel key={incoming ?? "hand"} hidden={mobile && panel !== "cards"} onClose={mobile ? close : undefined}
          gameView={view} isMyTurn={own} disabled={disabled} onSendAction={send}
          boardDropZoneRef={zone} onDragStateChange={drag} dragged={dragged}/>
      </aside>

      <footer className="bottom-hud-bar" data-testid="bottom-hud-bar">
        <Inventory view={view} anim={anim} bank={(give) => open({ kind: "bank", give })}/>
        <Commands threat={own && phase === "MOVE_ROBBER" && view.navigation ? {
          pirate: mode === "pirate", toggle: () => build(mode === "pirate" ? "none" : "pirate"),
          retire: board.pirateHexId ? () => send({ type:"RETIRE_PIRATE" }) : undefined,
        } : undefined} routeToggle={freeRoute && view.navigation?.sites.length && roadAvailable
          ? { ship: mode === "ship", toggle: () => build(mode === "ship" ? "none" : "ship") } : undefined} mobile={mobile} view={view} disabled={disabled} building={!freeRoute && mode !== "none"}
          cards={() => open("cards")} roll={roll} results={() => hideResults(false)}
          build={() => freeRoute || mode === "none" ? open("build") : build("none")}
          exchange={() => open({ kind: "player", targetPlayerId: "all" })}
          endTurn={() => { build("none"); send({ type: "END_TURN" }); }}/>
      </footer>

      {placement.action && (
        <div className="placement-confirm" role="region" aria-label="Confirmar posición">
          <button type="button" className="btn btn-outline" onClick={placement.cancel}>Cancelar</button>
          <button type="button" className="btn btn-primary" onClick={placement.confirm} data-testid="confirm-placement">
            {mode === "pirate" ? "Mover pirata" : "ship" in placement.action && placement.action.ship ? "Colocar barco" : PLACEMENT_NAMES[placement.action.type]}
          </button>
        </div>
      )}
      {offer && <TradeOffer key={offer.id} view={view} onSendAction={send} disabled={disabled}
        botPace={activeOfferBot ? room.config.botPace : null}/>}
      <RobberPanel gameView={view} isMyTurn={own} onSendAction={send} pending={pending} offline={offline} error={error}/>
      {panel === "settings" && (
        <Preferences value={preferences} onClose={close}>
          <div className="settings-room-actions">
            {host && <button type="button" className="btn btn-outline" disabled={disabled}
              onClick={() => open("lobby")}>Volver a la sala</button>}
            <button type="button" className="plain-btn" data-testid="leave-game"
              onClick={() => open("leave")}><LineIcon kind="leave"/>Salir de la partida</button>
          </div>
        </Preferences>
      )}
      {panel === "leave" && <ConfirmDialog title="¿Salir de la partida?" confirm="Salir" onClose={close} onConfirm={leave}>
        Tu plaza se conserva mientras exista la sala. Puedes volver desde el inicio en este navegador.
      </ConfirmDialog>}
      {panel === "lobby" && host && <ConfirmDialog title="¿Volver a la sala?" confirm="Volver a la sala"
        onClose={close} onConfirm={() => { close(); returnToLobby(); }}>
        {finished ? "Todos volveréis a la sala para preparar otra partida." :
          "La partida terminará para todos los jugadores y se perderá el progreso."}
      </ConfirmDialog>}
      {panel === "history" && <ActionLogDrawer view={view} close={close}/>}
      {panel === "info" && <BoardDetails board={board} island={island} selection={selection}
        roomCode={room.roomCode} target={view.victoryPointsToWin} close={() => { select(null); close(); }}/>}
      {panel === "preview" && preview && <PreviewTools view={view} disabled={disabled} close={close}
        send={(action) => { build("none"); send(action); }}/>}
      {profile && <PlayerDetails player={profile} room={room} view={view} close={close}
        trade={(targetPlayerId) => open({ kind: "player", targetPlayerId })}/>}
      {trade && <TradeDrawer gameView={view} isMyTurn={own} mode={trade} disabled={disabled}
        onChangeMode={open} onClose={close} onSendAction={send}/>}
      {panel === "build" && <BuildingCostsPanel view={view} close={close} disabled={disabled}
        choose={(key) => {
          close();
          select(null);
          if (key === "dev_card") send({ type: "BUY_DEV_CARD" });
          else build(key);
        }}/>}
      {finished && !resultsHidden && !panel && <Results view={view} host={host}
        close={() => hideResults(true)} lobby={() => open("lobby")} leave={() => open("leave")}/>}

      <AnimationManager flights={anim.flights} cardDraws={anim.cardDraws} awardGrants={anim.awardGrants}/>
    </div>
  );
}
