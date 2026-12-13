import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { getAnimationMode, setAnimationMode, systemPrefersStillness, type AnimationMode } from "../lib/animation-prefs.js";
import { getHudScale, setHudScale, type HudScalePreset } from "../lib/hud-prefs.js";
import { isSoundEnabled, setSoundEnabled } from "../lib/sound.js";
import { Dialog } from "./Dialog.js";
import { LineIcon } from "./icons/LineIcon.js";

export function usePreferences() {
  const [mode, setMode] = useState(getAnimationMode);
  const [systemReduced, setSystemReduced] = useState(systemPrefersStillness);
  const [scale, setScale] = useState(getHudScale);
  const [sound, setSound] = useState(isSoundEnabled);

  useLayoutEffect(() => {
    document.documentElement.dataset.motion = mode;
  }, [mode]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      setSystemReduced(media.matches);
      setMode(getAnimationMode());
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);

  return {
    mode, scale, sound, systemReduced,
    changeMode: (next: AnimationMode) => { setAnimationMode(next); setMode(next); },
    changeScale: (next: HudScalePreset) => { setHudScale(next); setScale(next); },
    toggleSound: () => { setSoundEnabled(!sound); setSound(!sound); },
  };
}

const modes = [["full", "Completas"], ["reduced", "Reducidas"], ["off", "Sin animación"]] as const;
const scales = [["compact", "Pequeño"], ["normal", "Normal"], ["large", "Grande"], ["xlarge", "Muy grande"]] as const;

export function Preferences({ value, onClose, children }: {
  value: ReturnType<typeof usePreferences>;
  onClose: () => void;
  children?: ReactNode;
}) {
  const [fullscreen, setFullscreen] = useState(() => Boolean(document.fullscreenElement));
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    const change = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setDenied(false);
    } catch {
      setDenied(true);
    }
  }

  return (
    <Dialog title="Ajustes" testId="settings-popover" onClose={onClose} className="preferences">
      <fieldset>
        <legend>Animaciones</legend>
        <div className="choice-row">
          {modes.map(([id, label]) => (
            <button key={id} type="button" data-testid={`anim-mode-${id}`}
              disabled={value.systemReduced && id === "full"}
              aria-pressed={id === value.mode} onClick={() => value.changeMode(id)}>{label}</button>
          ))}
        </div>
        {value.systemReduced && <p className="motion-note">El sistema tiene activado el movimiento reducido.</p>}
      </fieldset>
      <fieldset>
        <legend>Tamaño de la interfaz</legend>
        <div className="choice-row">
          {scales.map(([id, label]) => (
            <button key={id} type="button" data-testid={`hud-scale-${id}`}
              aria-pressed={id === value.scale} onClick={() => value.changeScale(id)}>{label}</button>
          ))}
        </div>
      </fieldset>
      <label className="option-toggle">
        <LineIcon kind={value.sound ? "sound" : "muted"} />
        Efectos de sonido
        <input type="checkbox" checked={value.sound} onChange={value.toggleSound} data-testid="sound-toggle-btn"/>
      </label>
      {document.fullscreenEnabled && (
        <button type="button" className="btn btn-outline" onClick={() => void toggleFullscreen()}>
          <LineIcon kind={fullscreen ? "shrink" : "expand"} />
          {fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
        </button>
      )}
      {denied && <p role="status">El navegador no ha permitido la pantalla completa.</p>}
      {children}
    </Dialog>
  );
}
