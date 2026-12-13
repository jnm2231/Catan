import { useState } from "react";
import { useLayoutMotion } from "../lib/use-layout-motion.js";
import { botGameMinimum, type RoomInfo } from "@catan/protocol";
import type { StoredRoomSession } from "../lib/session-storage.js";
import { useRoomStore } from "../store/useRoomStore.js";
import { ConfirmDialog } from "./Dialog.js";
import { LobbyConfigPanel } from "./LobbyConfigPanel.js";
import { Preferences, usePreferences } from "./Preferences.js";
import { RoomInvite } from "./RoomInvite.js";
import { RoomPlayers } from "./RoomPlayers.js";
import { LineIcon } from "./icons/LineIcon.js";

type RoomIntent = { kind: "kick" | "transfer"; target: string } | { kind: "start" | "exit" };

export function RoomScreen({ room, session }: { room: RoomInfo; session: StoredRoomSession }) {
  const [intent, setIntent] = useState<RoomIntent | null>(null);
  const [settings, setSettings] = useState(false);
  const preferences = usePreferences();

  const wsState = useRoomStore((s) => s.wsState);
  const toggleReady = useRoomStore((s) => s.toggleReady);
  const start = useRoomStore((s) => s.startGame);
  const connected = wsState === "connected";
  const me = room.players.find((p) => p.playerId === session.playerId);
  const isHost = room.hostPlayerId === session.playerId;
  const hasBots = room.players.some((p) => p.isBot);
  const minimum = botGameMinimum(room.maxPlayers);
  const needsPlayers = hasBots && room.players.length < minimum;
  const alone = room.players.length === 1;
  const offline = room.players.some((p) => !p.connected);
  const target = intent && "target" in intent ? room.players.find((p) => p.playerId === intent.target) : null;

  const status = needsPlayers
    ? `Con bots, este tablero necesita al menos ${minimum} jugadores.`
    : alone ? "Comparte el código o el enlace para invitar a tu grupo."
    : !isHost ? "El anfitrión iniciará la partida."
    : offline ? "Hay jugadores sin conexión."
    : `${room.players.filter((p) => p.isReady).length} de ${room.players.length} listos · Tú decides cuándo empezar.`;
  const layout = useLayoutMotion<HTMLDivElement>(
    room.players.map((p) => p.playerId + (p.isHost ? "!" : "") + (p.connected ? "+" : "-")).join(","),
    preferences.mode,
  );

  function confirm() {
    const store = useRoomStore.getState();
    if (connected) {
      switch (intent?.kind) {
        case "kick": if (target) store.kickPlayer(target.playerId); break;
        case "transfer": if (target) store.transferHost(target.playerId); break;
        case "start": if (!needsPlayers && isHost) start(); break;
        case "exit": store.leaveRoomPermanently(); break;
      }
    }
    setIntent(null);
  }

  return (
    <div className="waiting-room">
      <div ref={layout} className="room-scroll">
        <header data-flow="" className="room-bar">
          <span className="brand-word">Hexia</span>
          <span className="room-connection" role="status" data-testid="ws-status" data-live={connected}>
            <span className="status-dot" aria-hidden="true"/>
            <span className="text-in" key={wsState}>{connected ? "En vivo" : wsState === "connecting" ? "Conectando…" : "Reconectando…"}</span>
          </span>
          <button type="button" className="plain-btn" aria-label="Ajustes" onClick={() => setSettings(true)}>
            <LineIcon kind="settings" /><span>Ajustes</span>
          </button>
          <button type="button" className="plain-btn" aria-label="Abandonar sala" onClick={() => setIntent({ kind: "exit" })} disabled={!connected}>
            <LineIcon kind="leave"/><span>Salir</span>
          </button>
        </header>
        <RoomInvite code={room.roomCode} />
        <div className="waiting-body">
          <RoomPlayers room={room} me={me} onManage={(target, kind) => setIntent({ target, kind })} />
          <LobbyConfigPanel room={room} isHost={isHost}/>
        </div>
      </div>
      <footer className="room-foot">
        <p role="status"><span key={status} className="text-in">{status}</span></p>
        <div className="room-start">
          <button type="button" className={`btn ${isHost ? "btn-outline" : "btn-primary"}`}
            aria-pressed={Boolean(me?.isReady)} data-testid="ready-toggle-btn" onClick={toggleReady} disabled={!connected}>
            {me?.isReady && <LineIcon kind="check" size={17} />}
            <span className="text-in" key={String(me?.isReady)}>{me?.isReady ? "Listo" : "Estoy listo"}</span>
          </button>
          {isHost && (
            <button type="button" className="btn btn-primary" data-testid="start-game-btn"
              disabled={!connected || needsPlayers}
              onClick={() => alone || offline ? setIntent({ kind: "start" }) : start()}>
              Iniciar partida
            </button>
          )}
        </div>
      </footer>

      {settings && <Preferences value={preferences} onClose={() => setSettings(false)}/>}
      {intent && (
        <ConfirmDialog onClose={() => setIntent(null)} onConfirm={confirm}
          title={intent.kind === "exit" ? "¿Abandonar la sala?" : intent.kind === "start" ? "¿Iniciar la partida?" :
            intent.kind === "kick" ? "¿Expulsar al jugador?" : "¿Ceder el control de la sala?"}
          confirm={intent.kind === "exit" ? "Abandonar" : intent.kind === "start" ? "Iniciar" :
            intent.kind === "kick" ? "Expulsar" : "Transferir"}>
          {intent.kind === "exit" ? (isHost && room.players.every((p) => p.isBot || p.isHost)
            ? "Eres la última persona en la sala. Si sales, se cerrará."
            : "Tu plaza quedará libre. Para volver, tendrás que entrar de nuevo.")
            : intent.kind === "start" ? (alone ? "Estás a solas. Cuando empieces ya no podrá entrar nadie más."
              : "Hay jugadores sin conexión. La partida esperará a que regresen cuando les toque.")
            : !target ? "Esa persona ya ha salido." : intent.kind === "kick"
              ? `${target.name} perderá su plaza en esta sala.`
              : `${target.name} podrá cambiar las reglas, gestionar las plazas e iniciar la partida.`}
        </ConfirmDialog>
      )}
    </div>
  );
}
