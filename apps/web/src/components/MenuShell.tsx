import { useState, type ReactNode } from "react";
import { useRoomStore } from "../store/useRoomStore.js";
import { Preferences, usePreferences } from "./Preferences.js";
import { Harbour } from "./art/Harbour.js";
import { LineIcon } from "./icons/LineIcon.js";

export function MenuShell({ children }: { children: ReactNode }) {
  const online = useRoomStore((s) => s.serverOnline);
  const retry = useRoomStore((s) => s.checkServerHealth);
  const preferences = usePreferences();
  const [settings, setSettings] = useState(false);

  return (
    <div className="menu">
      <header className="menu-tools">
        <span className="menu-status" data-testid="server-status" data-online={online} role="status">
          <span className="status-dot" aria-hidden="true"/>
          {online === null ? "Conectando…" : online ? "Servidor activo" : "Sin conexión"}
          {online === false && <button type="button" onClick={() => void retry()}>Reintentar</button>}
        </span>
        <button type="button" className="plain-btn" onClick={() => setSettings(true)} aria-haspopup="dialog">
          <LineIcon kind="settings" /> Ajustes
        </button>
      </header>
      <div className="menu-body">
        <section className="menu-panel">
          <h1 className="wordmark">Hexia</h1>
          {children}
        </section>
        <Harbour />
      </div>
      {settings && <Preferences value={preferences} onClose={() => setSettings(false)}/>}
    </div>
  );
}

export function PlayerName({ value, onChange, disabled, joining = false }: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  joining?: boolean;
}) {
  return (
    <label className="menu-name">
      <input type="text" name="playerName" maxLength={24} placeholder="Tu nombre"
        aria-label={joining ? "Elige tu nombre para entrar" : "Tu nombre en la partida"}
        value={value} onChange={(e) => onChange(e.target.value)}
        autoComplete="nickname" autoCapitalize="words" disabled={disabled}/>
      <LineIcon kind="edit" size={18} />
    </label>
  );
}
