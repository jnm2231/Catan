import type { Dispatch, SetStateAction } from "react";
import { adjustSelection, handSize, type Hand } from "../lib/exchange.js";
import { RESOURCES } from "../lib/resources.js";
import { Quantity } from "./Quantity.js";
import { ResourceIcon } from "./icons/ResourceArt.js";

export function ResourceSelection({ source, available, required, draft, setDraft }: {
  source: "discard" | "plenty";
  available: Hand;
  required: number;
  draft: Hand;
  setDraft: Dispatch<SetStateAction<Hand>>;
}) {
  const left = required - handSize(draft);
  return (
    <div className="resource-selection">
      {RESOURCES.map(({ key, label }) => (
        <div className="selection-row" key={key} data-picked={draft[key] > 0}>
          <div className="selection-pile">
            <ResourceIcon kind={key} size={29}/>
            <span>{label}</span>
            <b>{available[key]}</b>
          </div>
          <Quantity label={`${label} · ${available[key]} disponibles`}
            plusId={source + "-plus-" + key} minusId={source + "-minus-" + key}
            value={draft[key]} limit={Math.min(available[key], draft[key] + left)}
            change={(delta) => setDraft((current) => adjustSelection(current, available, required, key, delta))}/>
        </div>
      ))}
    </div>
  );
}
