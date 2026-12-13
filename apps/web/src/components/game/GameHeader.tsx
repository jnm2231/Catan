import { LineIcon } from "../icons/LineIcon.js";

export type HeaderPanel = "info" | "settings" | "preview" | "history";

export function GameHeader({ roomCode, preview, offline, pending, selected, open }: {
  roomCode: string;
  preview: boolean;
  offline: boolean;
  pending: boolean;
  selected: boolean;
  open: (panel: HeaderPanel) => void;
}) {
  return (
    <header className="game-topbar" data-testid="game-topbar">
      <div className="game-identity">
        <span className="game-wordmark">HEXIA</span>
        <span className="table-code">Sala <b>{roomCode}</b></span>
        <span className="table-status" data-testid="ws-status" data-offline={offline}
          data-pending={pending} role="status" title={offline ? "Reconectando…" : pending ? "Enviando…" : "En vivo"}>
          <span>{offline ? "Reconectando…" : "En vivo"}</span>
          {pending && !offline && <span className="sr-only">Enviando jugada</span>}
        </span>
      </div>
      <nav className="table-tools" aria-label="Menú de partida">
        {preview && <button type="button" className="icon-btn preview-button" aria-label="Herramientas de prueba"
          title="Herramientas de prueba" data-testid="devtools-toggle-btn" onClick={() => open("preview")}>
          <LineIcon kind="tools" size={18}/></button>}
        <button type="button" className="plain-btn" data-testid="history-btn" aria-label="Historial" title="Historial"
          onClick={() => open("history")}><LineIcon kind="history" size={19}/><span>Historial</span></button>
        <button type="button" className="icon-btn" data-selected={selected} title="Información del tablero"
          data-testid="info-toggle-btn" aria-label="Información del tablero" onClick={() => open("info")}>
          <LineIcon kind="info" size={20}/></button>
        <button type="button" className="plain-btn" data-testid="settings-toggle-btn" title="Ajustes"
          aria-label="Ajustes" onClick={() => open("settings")}><LineIcon kind="settings" size={19}/><span>Ajustes</span></button>
      </nav>
      {offline && <div className="reconnect-notice" role="status">Reconectando con la sala…</div>}
    </header>
  );
}
