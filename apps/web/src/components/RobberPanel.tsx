import { useState } from "react";
import type { GameActionDto, PlayerViewDto } from "@catan/protocol";
import { covers, emptyHand, handSize } from "../lib/exchange.js";
import { asPlayerColor } from "../lib/player-colors.js";
import { Dialog } from "./Dialog.js";
import { PlayerColorSymbol } from "./PlayerColorSymbol.js";
import { ResourceSelection } from "./ResourceSelection.js";
import { RobberMark } from "./icons/PieceMarks.js";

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
  if (view.phase !== "DISCARD" && view.phase !== "MOVE_ROBBER" && view.phase !== "STEAL_ROBBER") return null;
  const waiting = Object.keys(view.pendingDiscards).length;
  const active = view.players.find((p) => p.playerId === view.activePlayerId);
  const instruction = view.phase === "DISCARD"
    ? (waiting === 1 ? "Falta un descarte" : `Faltan ${waiting} descartes`)
    : view.phase === "STEAL_ROBBER" ? `${active?.name} elige a quién robar`
      : isMyTurn ? "Mueve el ladrón" : `${active?.name} mueve el ladrón`;
  return (
    <section className="robber-top-banner" data-testid="robber-panel" aria-live="polite">
      <svg width="22" height="28" viewBox="-16 -23 32 46" aria-hidden="true"><RobberMark/></svg>
      <div className="robber-banner-body">
        <strong className="robber-banner-title">Ladrón activo</strong>
        <p className="robber-banner-sub">{instruction}</p>
      </div>
    </section>
  );
}
