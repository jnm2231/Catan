import { RESOURCES } from "../lib/resources.js";
import { ResourceIcon } from "./icons/GameIcons.js";
import { useState } from "react";
import type { GameActionDto, PlayerViewDto } from "@catan/protocol";
import { covers, emptyHand, handSize } from "../lib/exchange.js";
import { asPlayerColor } from "../lib/player-colors.js";
import { Dialog } from "./Dialog.js";
import { PlayerColorSymbol } from "./PlayerColorSymbol.js";
import { ResourceSelection } from "./ResourceSelection.js";

interface RobberPanelProps {
  gameView: PlayerViewDto;
  isMyTurn: boolean;
  onSendAction: (action: GameActionDto) => void;
  offline: boolean;
  pending: boolean;
  error: string | null;
}

function DiscardDialog({ gameView, required, onSendAction, offline, pending, error }:
  RobberPanelProps & { required: number }) {
  // A rival's simultaneous discard changes the revision, not this turn's selection.
  const [draft, setDraft] = useState(emptyHand);
  const selected = handSize(draft);
  const ready = selected === required && covers(gameView.myResources, draft);
  return (
    <Dialog testId="robber-panel" title="Descartar recursos" className="discard-dialog" footer={<>
      <span role="status" data-testid="discard-count">
        {offline ? "Reconectando…" : pending ? "Enviando…" : `${selected} de ${required}`}
      </span>
      <button type="button" className="btn btn-primary" data-testid="confirm-discard-btn"
        disabled={!ready || offline || pending}
        onClick={() => onSendAction({ type: "DISCARD_RESOURCES", resources: draft })}>
        Confirmar descarte
      </button>
    </>}>
      <p>Ha salido un 7. Elige <strong>{required}</strong> de tus {handSize(gameView.myResources)} cartas.</p>
      {error && <p role="alert">{error}</p>}
      <ResourceSelection source="discard" available={gameView.myResources} required={required}
        draft={draft} setDraft={setDraft}/>
    </Dialog>
  );
}

export function RobberPanel(props: RobberPanelProps) {
  const { gameView: view, isMyTurn, onSendAction, offline, pending, error } = props;
  if (view.phase === "GOLD" && view.navigation?.goldPlayer === view.viewerPlayerId) {
    return <Dialog title="Mina de oro" testId="gold-panel">
      <p>Elige un recurso. Te quedan {view.navigation.goldRemaining} por recibir.</p>
      <div className="gold-options">{RESOURCES.map(({key,label}) =>
        <button key={key} className="btn btn-outline" disabled={pending || offline || !view.bank[key]}
          onClick={()=>onSendAction({type:"TAKE_GOLD",resource:key})}>
          <ResourceIcon kind={key} size={32}/>{label} · {view.bank[key]}
        </button>)}</div>
      {error && <p role="alert">{error}</p>}
    </Dialog>;
  }
  const required = view.pendingDiscards[view.viewerPlayerId];
  if (view.phase === "DISCARD" && required !== undefined) {
    return <DiscardDialog key={view.turnNumber} {...props} required={required}/>;
  }
  if (view.phase === "STEAL_ROBBER" && isMyTurn) {
    return (
      <Dialog title="Elige a quién robar" testId="robber-panel" className="steal-dialog">
        <p>Recibirás una carta al azar.</p>
        {offline && <p role="status">Reconectando…</p>}
        {error && <p role="alert">{error}</p>}
        <div className="victim-options">
          {view.players.filter((p) => view.robberVictimIds.includes(p.playerId)).map((p) => (
            <button type="button" className="btn btn-outline" key={p.playerId}
              data-testid={`steal-victim-${p.name}`} disabled={offline || pending}
              onClick={() => onSendAction({ type: "STEAL_RESOURCE", targetPlayerId: p.playerId })}>
              <PlayerColorSymbol color={asPlayerColor(p.color)} />
              <b>{p.name}</b>
              <span>{p.resourceCount} {p.resourceCount === 1 ? "carta" : "cartas"}</span>
            </button>
          ))}
        </div>
      </Dialog>
    );
  }
  return null;
}
