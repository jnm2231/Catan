import { useState } from "react";
import type { ResourceType } from "@catan/engine";
import type { GameActionDto, PlayerViewDto } from "@catan/protocol";
import { RESOURCES } from "../../lib/resources.js";
import { Dialog } from "../Dialog.js";
import { PerformanceTraceControls } from "./PerformanceTraceControls.js";

export function PreviewTools({ view, disabled, close, send }: {
  view: PlayerViewDto;
  disabled: boolean;
  close: () => void;
  send: (action: GameActionDto) => void;
}) {
  const [resource, select] = useState<ResourceType>("lumber");
  const [amount, setAmount] = useState(1);
  if (!view.previewTools) return null;
  const maximum = Math.min(10, view.bank[resource]);
  const canGrant = !disabled && (view.phase === "PRE_ROLL" || view.phase === "MAIN") &&
    Number.isInteger(amount) && amount >= 1 && amount <= maximum;
  return (
    <Dialog title="Herramientas de prueba" className="preview-tools" testId="preview-tools" onClose={close}>
      {view.phase !== "FINISHED" && <>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (canGrant) send({ type: "PREVIEW_GRANT_RESOURCE", resource, amount });
        }}>
          <label>Recurso
            <select value={resource} onChange={(event) => {
              const next = RESOURCES.find((r) => r.key === event.target.value);
              if (next) select(next.key);
            }}>
              {RESOURCES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
          </label>
          <label>Cantidad
            <input type="number" value={amount || ""} min={1} max={maximum} required
              onChange={(event) => setAmount(Number(event.target.value))}/>
          </label>
          <button type="submit" className="btn btn-primary" disabled={!canGrant}>Añadir a mi mano</button>
        </form>
        <p>Quedan {view.bank[resource]} en el banco.</p>
        <label className="option-toggle">Construir gratis
          <input type="checkbox" checked={view.previewTools.freeBuild} disabled={disabled}
            onChange={(event) => send({ type: "PREVIEW_FREE_BUILD", enabled: event.target.checked })}/>
        </label>
      </>}
      <PerformanceTraceControls/>
    </Dialog>
  );
}
