import { useEffect, useState, useSyncExternalStore } from "react";
import {
  downloadTrace, startTrace, stopTrace, subscribeTrace, traceConnection, traceGame, tracePanel, traceStatus,
} from "../../diagnostics/performance-trace.js";
import { useRoomStore } from "../../store/useRoomStore.js";

function observeGame() {
  const initial = useRoomStore.getState();
  if (initial.gameView) traceGame(initial.gameView, null);
  traceConnection(initial.wsState === "connected");
  return useRoomStore.subscribe((state, previous) => {
    if (!state.gameView?.previewTools || state.room?.roomCode !== initial.room?.roomCode) {
      stopTrace("preview-ended");
      return;
    }
    if (state.gameView !== previous.gameView) traceGame(state.gameView, previous.gameView);
    if ((state.wsState === "connected") !== (previous.wsState === "connected")) {
      traceConnection(state.wsState === "connected");
    }
  });
}

export function PerformanceTraceControls() {
  const status = useSyncExternalStore(subscribeTrace, traceStatus);
  const [duration, setDuration] = useState("30");
  const [advanced, setAdvanced] = useState(false);
  const recording = status === "recording";

  useEffect(() => {
    tracePanel(true);
    return () => tracePanel(false);
  }, []);

  return (
    <section className="performance-trace" aria-labelledby="performance-trace-title">
      <h3 id="performance-trace-title">Traza de rendimiento</h3>
      {!recording && <>
        <label>Duración
          <select value={duration} onChange={(event) => setDuration(event.target.value)}>
            <option value="30">30 segundos</option>
            <option value="60">60 segundos</option>
            <option value="120">120 segundos</option>
            <option value="manual">Manual</option>
          </select>
        </label>
        <label className="option-toggle">Instrumentación avanzada
          <input type="checkbox" checked={advanced}
            onChange={(event) => setAdvanced(event.target.checked)}/>
        </label>
      </>}
      <p role="status">{recording ? "Grabando. Puedes cerrar este panel." :
        status === "frame-limit" ? "Captura finalizada al alcanzar el límite de muestras." :
          status === "preview-ended" ? "Captura finalizada al salir de la partida experimental." :
            status === "idle" ? "La captura se guarda en un JSON local." : "Captura finalizada."}</p>
      <div className="performance-trace-actions">
        {recording
          ? <button type="button" className="btn btn-primary" onClick={() => stopTrace()}>Detener grabación</button>
          : <button type="button" className="btn btn-primary"
            onClick={() => startTrace(duration === "manual" ? null : Number(duration) * 1000, advanced, observeGame)}>
            Iniciar grabación
          </button>}
        {!recording && status !== "idle" &&
          <button type="button" className="btn btn-outline" onClick={downloadTrace}>Descargar JSON</button>}
      </div>
    </section>
  );
}
