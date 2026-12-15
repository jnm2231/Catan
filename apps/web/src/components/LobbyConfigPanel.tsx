import { useEffect, useState } from "react";
import {
  BoardGenerationModeSchema, BotPaceSchema, MAX_LOBBY_BOTS,
  type BoardGenerationMode, type RoomInfo, lobbyBotLimit,
} from "@catan/protocol";
import { useRoomStore } from "../store/useRoomStore.js";

const MODES = {
  classic_random: "Aleatorio clásico",
  balanced_random: "Aleatorio equilibrado",
  fixed: "Mapa fijo",
} satisfies Record<BoardGenerationMode, string>;

export function LobbyConfigPanel({ room, isHost }: { room: RoomInfo; isHost: boolean }) {
  const update = useRoomStore((s) => s.updateConfig);
  const setBots = useRoomStore((s) => s.setBotCount);
  const config = useRoomStore((s) => s.configDraft) ?? room.config;
  const horizons = config.enabledModules.includes("horizons");
  const connected = useRoomStore((s) => s.wsState === "connected");
  const [seed, setSeed] = useState(config.seed);
  const bots = room.players.filter((p) => p.isBot).length;
  const limit = lobbyBotLimit(config.maxPlayers, room.players.length - bots);

  useEffect(() => {
    setSeed(config.seed);
  }, [config.seed]);

  function commitSeed() {
    const trimmed = seed.trim();
    if (trimmed !== config.seed) update({ seed: trimmed });
    setSeed(trimmed);
  }

  return (
    <section className="room-config" data-flow="" aria-labelledby="rules-heading" data-testid="lobby-config-panel">
      <div className="room-heading">
        <h2 id="rules-heading">Partida</h2>
        <span>{isHost ? horizons ? "Horizontes" : "Juego base" : "Configura el anfitrión"}</span>
      </div>
      <fieldset className="rules" disabled={!isHost || !connected}>
        {room.botsEnabled && <>
          <label>
            Cantidad de bots
            <select value={bots} disabled={limit === 0} onChange={(e) => setBots(Number(e.target.value))}>
              {Array.from({ length: MAX_LOBBY_BOTS + 1 }, (_, n) =>
                <option key={n} value={n} disabled={n > limit}>{n === 0 ? "Sin bots" : n === 1 ? "1 bot" : `${n} bots`}</option>
              )}
            </select>
          </label>
          <label>
            Ritmo de los bots
            <select disabled={bots === 0} value={config.botPace} onChange={(e) => update({ botPace: BotPaceSchema.parse(e.target.value) })}>
              <option value="calm">Pausado</option>
              <option value="normal">Normal</option>
              <option value="fast">Rápido</option>
            </select>
          </label>
        </>}
        <label>
          Número de jugadores
          <select value={config.maxPlayers} onChange={(e) => update({ maxPlayers: Number(e.target.value) })}>
            {[3, 4, 5, 6].map((n) => (
              <option key={n} value={n} disabled={n < room.players.length}>Hasta {n}</option>
            ))}
          </select>
        </label>
        <label>
          Puntos para la victoria
          <select value={config.victoryPointsToWin} onChange={(e) => update({ victoryPointsToWin: Number(e.target.value) })}>
            {[8, 9, 10, 11, 12, 13, 14, 15, 16].map((vp) => <option key={vp} value={vp}>{vp} PV</option>)}
          </select>
        </label>
        <label className="option-toggle" style={{gridColumn:"1 / -1"}}>
          Horizontes
          <input type="checkbox" checked={horizons} onChange={e=>update({
            enabledModules:e.target.checked ? ["base","horizons"] : ["base"],
            victoryPointsToWin:e.target.checked ? 14 : 10,
          })}/>
        </label>
        {horizons && <>
          <label>Islas menores
            <select value={config.islands} onChange={e=>update({islands:Number(e.target.value)})}>
              {[0,2,3,4,5].map(n=><option key={n} value={n}>{n || "Aleatorio"}</option>)}
            </select>
          </label>
          <label>Extensión marítima
            <select value={config.extent} onChange={e=>update({extent:e.target.value as typeof config.extent})}>
              <option value="random">Aleatoria</option><option value="small">Reducida</option>
              <option value="normal">Normal</option><option value="large">Amplia</option>
            </select>
          </label>
        </>}
        <label className="map-mode">
          Generación del tablero
          <select value={config.boardGenerationMode} onChange={(e) =>
            update({ boardGenerationMode: BoardGenerationModeSchema.parse(e.target.value) })}>
            {Object.entries(MODES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="map-seed">
          Semilla opcional
          <input type="text" maxLength={32} placeholder="Automática" value={seed} spellCheck={false}
            onChange={(e) => setSeed(e.target.value)}
            onBlur={commitSeed}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitSeed();
              if (e.key === "Escape") setSeed(config.seed);
            }}/>
        </label>
        <label className="option-toggle">
          Orden inicial aleatorio
          <input type="checkbox" checked={config.randomTurnOrder} onChange={(e) =>
            update({ randomTurnOrder: e.target.checked })}/>
        </label>
        <label className="option-toggle" title="Evita los poblados de rivales con dos puntos visibles o menos cuando hay otra casilla legal.">
          Ladrón amigable
          <input type="checkbox" checked={config.friendlyRobber} onChange={(e) =>
            update({ friendlyRobber: e.target.checked })}/>
        </label>
      </fieldset>
      <div className="rule-hints" aria-live="polite">
        <p className="rule-hint" aria-hidden={config.maxPlayers < 5}>
          <span className={config.maxPlayers >= 5 ? "text-in" : undefined}>{horizons ? "Continente de 30 terrenos." : "Tablero ampliado a 30 losetas."} Turnos del juego base.</span>
        </p>
        <p className="rule-hint" aria-hidden={!config.friendlyRobber}>
          <span className={config.friendlyRobber ? "text-in" : undefined}>El ladrón evita a quien tenga 2 PV visibles o menos si puede.</span>
        </p>
      </div>
    </section>
  );
}
