import { lazy, Suspense, useRef, useState, type FormEvent } from "react";
import { normalizeRoomCode } from "@catan/protocol";
import { loadLastPlayerName, lastRoom, loadRoomSession } from "../lib/session-storage.js";
import { useRoomStore } from "../store/useRoomStore.js";
import { PlayerName } from "./MenuShell.js";
import { LineIcon } from "./icons/LineIcon.js";

const Guide = lazy(()=>import("./ExpeditionGuide.js"));

function GuideButton({ name, show }: { name:string; show:()=>void }) {
  return <button type="button" className="icon-btn guide-link" aria-label={"Manual de "+name}
    title={"Manual de "+name} aria-haspopup="dialog" onClick={show}>
    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20"/>
      <path d="M5 9Q7 8 10 10M14 10Q17 8 19 9M5 13Q7 12 10 14M14 14Q17 12 19 13"/>
    </svg>
  </button>;
}

export function HomeScreen({ onNavigateToRoom }: { onNavigateToRoom: (roomCode: string) => void }) {
  const [playerName, setPlayerName] = useState(loadLastPlayerName);
  const [guide, setGuide] = useState<"large"|"sea"|null>(null);
  const [horizons, setHorizons] = useState(false);
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [roomCode, setRoomCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [recent] = useState(lastRoom);
  const form = useRef<HTMLFormElement>(null);

  const loading = useRoomStore((s) => s.loading);
  const create = useRoomStore((s) => s.createNewRoom);
  const join = useRoomStore((s) => s.joinExistingRoom);
  const clearError = useRoomStore((s) => s.clearError);

  function switchMode(next: boolean) {
    clearError();
    setJoining(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    if (joining && loadRoomSession(roomCode)) {
      onNavigateToRoom(roomCode);
      return;
    }
    const code = joining ? await join(roomCode, playerName) : await create(playerName, maxPlayers, horizons);
    if (code) onNavigateToRoom(code);
    else if (playerName.trim().length < 2) form.current?.querySelector("input")?.focus();
  }

  return (
    <>
    <form className="menu-form" ref={form} onSubmit={submit}
      onKeyDown={(e) => { if (e.key === "Escape" && joining) switchMode(false); }}>
      <PlayerName value={playerName} onChange={setPlayerName} disabled={loading}/>
      {joining ? (
        <label className="menu-field" key="code">
          <span>Código<span className="field-long"> de sala</span></span>
          <input type="text" aria-label="Código de sala" className="menu-code" placeholder="ABC234" value={roomCode}
            onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value).slice(0, 6))}
            autoCapitalize="characters" spellCheck={false} autoComplete="off" disabled={loading} autoFocus/>
        </label>
      ) : (
        <div className="menu-field capacity-field" key="capacity">
          <label htmlFor="capacity">Plazas<span className="field-long"> de la sala</span></label>
          <GuideButton name="Mesa ampliada" show={()=>setGuide("large")}/>
          <select id="capacity" aria-label="Capacidad de la sala" name="capacity" value={maxPlayers}
            onChange={(e) => setMaxPlayers(Number(e.target.value))} disabled={loading}>
            {[3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} jugadores</option>)}
          </select>
        </div>
      )}
      {!joining && <div className="menu-expansion">
        <label><input type="checkbox" checked={horizons} disabled={loading}
          onChange={e=>setHorizons(e.target.checked)}/> Horizontes</label>
        <GuideButton name="Horizontes" show={()=>setGuide("sea")}/>
      </div>}
      <div className="menu-actions">
        <button type="submit" className="btn btn-primary" disabled={loading}
          aria-label={joining ? "Entrar en la sala" : "Crear nueva partida"}>
          <span className="text-in" key={String(joining) + loading}>
            {joining ? (loading ? "Entrando…" : "Entrar en la sala") : (loading ? "Creando…" : "Crear partida")}
          </span>
        </button>
        <button type="button" className="btn btn-outline" disabled={loading} onClick={() => switchMode(!joining)}>
          <span className="text-in" key={String(joining)}>{joining ? "Volver" : "Entrar con código"}</span>
        </button>
      </div>
      {recent && (
        <button type="button" className="resume-btn" data-testid="resume-room" disabled={loading || joining}
          style={{ visibility: joining ? "hidden" : "visible" }}
          onClick={() => onNavigateToRoom(recent.roomCode)}>
          <LineIcon kind="ship" size={22} />
          <span>Volver a <strong>{recent.roomCode}</strong> como {recent.playerName}</span>
          <LineIcon kind="next" size={18}/>
        </button>
      )}
    </form>
    {guide && <Suspense fallback={<span role="status">Abriendo manual…</span>}>
      <Guide large={guide==="large"} close={()=>setGuide(null)}/>
    </Suspense>}
    </>
  );
}
