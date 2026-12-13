import type { ResourceType } from "@catan/engine";
import type { GameActionDto, PlayerViewDto } from "@catan/protocol";
import { useState } from "react";
import { cardAction } from "../lib/card-action.js";
import type { DevCardStack } from "../lib/dev-card-stacks.js";
import { emptyHand, handSize } from "../lib/exchange.js";
import { RESOURCES } from "../lib/resources.js";
import { Dialog } from "./Dialog.js";
import { ResourceSelection } from "./ResourceSelection.js";
import { DevCardArt } from "./icons/DevCardArt.js";
import { ResourceIcon } from "./icons/ResourceArt.js";

export function DevCardDetails({ stack, view, disabled, close, play }: {
  stack: DevCardStack;
  view: PlayerViewDto;
  disabled: boolean;
  close: () => void;
  play: (action: GameActionDto) => void;
}) {
  const [resource, setResource] = useState<ResourceType | null>(null);
  const [draft, setDraft] = useState(emptyHand);
  const { kind, meta, status } = stack;
  const action = status.playable ? cardAction(kind, view.bank, draft, resource) : null;
  const plenty = kind === "year_of_plenty" && status.playable;
  const monopoly = kind === "monopoly" && status.playable;
  const actionId = `play-${kind.replaceAll("_", "-")}-btn`;

  return (
    <Dialog className={`card-detail${plenty ? " is-plenty" : ""}`} title={meta.title} onClose={close}
      footer={status.playable && <>
        {plenty && <span role="status">{handSize(draft)} de 2</span>}
        <button type="button" className="btn btn-primary" data-testid={actionId}
          disabled={!action || disabled} onClick={() => action && play(action)}>
          Jugar {meta.shortTitle}
        </button>
      </>}>
      <div className="card-summary">
        <DevCardArt kind={kind} size={86}/>
        <div>
          <strong>{stack.count > 1 && `×${stack.count} · `}{status.pillLabel}</strong>
          <p>{meta.description}</p>
          {!status.playable && kind !== "victory_point" && <p>{status.reason}</p>}
        </div>
      </div>
      {plenty && <ResourceSelection source="plenty" available={view.bank} required={2}
        draft={draft} setDraft={setDraft}/>}
      {monopoly && <div className="monopoly-options" role="group" aria-label="Recurso de Monopolio">
        {RESOURCES.map(({ key, label }) => (
          <button type="button" aria-pressed={key === resource} key={key} onClick={() => setResource(key)}>
            <ResourceIcon kind={key} size={30}/>{label}
          </button>
        ))}
      </div>}
    </Dialog>
  );
}
