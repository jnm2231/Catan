import type { RoomInfo, RoomPlayerSummary } from "@catan/protocol";
import { PLAYER_COLORS } from "@catan/protocol";
import { PLAYER_COLOR_META } from "../lib/player-colors.js";
import { useRoomStore } from "../store/useRoomStore.js";
import { PlayerColorSymbol } from "./PlayerColorSymbol.js";
import { LineIcon } from "./icons/LineIcon.js";

export function RoomPlayers({ room, me, onManage }: {
  room: RoomInfo;
  me: RoomPlayerSummary | undefined;
  onManage: (targetPlayerId: string, action: "kick" | "transfer") => void;
}) {
  const connected = useRoomStore((s) => s.wsState === "connected");
  const selectColor = useRoomStore((s) => s.selectColor);

  return (
    <section className="room-players" aria-labelledby="crew-heading">
      <div className="room-heading" data-flow="">
        <h2 id="crew-heading">Jugadores</h2>
        <span>{room.players.length} de {room.maxPlayers}</span>
      </div>
      <div className="crew-colors" data-flow="">
        <h3>Tu color</h3>
        <div className="seat-colors" role="radiogroup" aria-label="Tu color">
          {PLAYER_COLORS.map((color) => {
            const owner = room.players.find((p) => p.color === color);
            const mine = me?.color === color;
            const label = PLAYER_COLOR_META[color].label;
            const description = owner && !mine ? `${label} · ${owner.name}` : label;
            return (
              <button key={color} type="button" role="radio" aria-checked={mine}
                tabIndex={mine ? 0 : -1} aria-label={description} title={description} data-testid={`color-option-${color}`}
                disabled={Boolean(owner && !mine) || !connected}
                onClick={() => selectColor(color)}
                onKeyDown={(e) => {
                  const backwards = e.key === "ArrowLeft" || e.key === "ArrowUp";
                  if (!backwards && e.key !== "ArrowRight" && e.key !== "ArrowDown") return;
                  e.preventDefault();
                  const controls = Array.from(e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>("button:enabled"));
                  const next = controls[(controls.indexOf(e.currentTarget) + (backwards ? -1 : 1) + controls.length) % controls.length];
                  next?.focus();
                  next?.click();
                }}>
                <PlayerColorSymbol color={color} size={26}/>
                <span className="sr-only">{description}</span>
              </button>
            );
          })}
        </div>
      </div>
      <ul className="crew-list" data-testid="players-list">
        {room.players.map((p) => {
          const self = p.playerId === me?.playerId;
          const status = p.isBot ? "Bot" : p.isHost ? "Anfitrión" : "Jugador";
          return (
            <li key={p.playerId} data-flow="" data-testid={`player-row-${p.name}`} className={self ? "is-self" : ""}>
              <PlayerColorSymbol color={p.color} />
              <div className="crew-identity">
                <strong>{p.name}</strong>
                <span><span>{status}</span>{self && " · Tú"}</span>
              </div>
              <span className="crew-presence text-in" key={String(p.isReady) + p.connected} data-ready={p.isReady && p.connected}>
                {p.connected && p.isReady && <LineIcon kind="check" size={16}/>}
                {p.connected ? p.isReady ? "Listo" : "En línea" : "Desconectado"}
              </span>
              {me?.isHost && !self && !p.isBot && (
                <div className="crew-manage">
                  <button type="button" className="icon-btn" aria-label="Hacer anfitrión" title="Hacer anfitrión"
                    disabled={!connected} onClick={() => onManage(p.playerId, "transfer")}>
                    <LineIcon kind="crown" size={18}/>
                  </button>
                  <button type="button" className="icon-btn" aria-label="Expulsar" title="Expulsar de la sala"
                    disabled={!connected} onClick={() => onManage(p.playerId, "kick")}>
                    <LineIcon kind="close" size={17}/>
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
