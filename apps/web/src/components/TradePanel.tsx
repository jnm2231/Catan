import { useState } from "react";
import { createInitialBank, RESOURCE_LABELS_ES, type ResourceType } from "@catan/engine";
import type { GameActionDto, PlayerViewDto } from "@catan/protocol";
import { adjustExchange, alternativeResource, covers, emptyExchange, handSize, suggestedBankPair } from "../lib/exchange.js";
import { RESOURCES } from "../lib/resources.js";
import { Dialog } from "./Dialog.js";
import { Quantity } from "./Quantity.js";
import { ResourceIcon } from "./icons/ResourceArt.js";
import { LineIcon } from "./icons/LineIcon.js";

export type TradeDrawerState =
  | null
  | { readonly kind: "bank"; readonly give?: ResourceType }
  | { readonly kind: "player"; readonly targetPlayerId: string };

interface TradeDrawerProps {
  gameView: PlayerViewDto;
  isMyTurn: boolean;
  mode: NonNullable<TradeDrawerState>;
  onChangeMode: (next: NonNullable<TradeDrawerState>) => void;
  onClose: () => void;
  onSendAction: (action: GameActionDto) => void;
  disabled: boolean;
}

export function TradeDrawer({ gameView: view, isMyTurn, mode, onChangeMode, onClose, onSendAction, disabled }: TradeDrawerProps) {
  const [{ give, receive }, setPair] = useState(() =>
    mode.kind === "bank" && mode.give
      ? { give: mode.give, receive: alternativeResource(mode.give, view.bank) }
      : suggestedBankPair(view));
  const [draft, setDraft] = useState(emptyExchange);
  const supply = createInitialBank(view.board.layoutId);
  const opponents = view.players.filter((p) => p.playerId !== view.viewerPlayerId);
  const recipient = mode.kind === "player" && mode.targetPlayerId !== "all"
    ? opponents.find((p) => p.playerId === mode.targetPlayerId) : undefined;
  const bank = mode.kind === "bank";
  const title = bank ? "Banco y puertos" : recipient ? "Comercio · " + recipient.name : "Oferta general";
  const rate = view.tradeRates[give];
  const enough = view.myResources[give] >= rate;
  const inStock = view.bank[receive] > 0;
  const mine = handSize(draft.offering);
  const theirs = handSize(draft.requesting);
  const canAct = isMyTurn && view.phase === "MAIN";
  const valid = bank ? enough && inStock && give !== receive
    : !view.activeTradeOffer && mine > 0 && theirs > 0 && covers(view.myResources, draft.offering) && opponents.length > 0;
  const canSubmit = canAct && valid && !disabled;

  function selectPayment(next: ResourceType) {
    setPair({ give: next, receive: next === receive ? alternativeResource(next, view.bank) : receive });
  }

  function submit() {
    if (!canSubmit) return;
    if (bank) {
      onSendAction({ type: "TRADE_BANK", give, receive });
    } else {
      onSendAction({ type: "PROPOSE_TRADE", toPlayerId: recipient?.playerId ?? null, ...draft });
      onClose();
    }
  }

  function hint() {
    if (!canAct) return "Podrás comerciar tras tirar en tu turno.";
    if (bank) {
      if (!enough) return `Te faltan ${rate - view.myResources[give]} de ${RESOURCE_LABELS_ES[give].toLowerCase()}.`;
      if (!inStock) return "La reserva de ese recurso está agotada.";
      return `${rate} de ${RESOURCE_LABELS_ES[give].toLowerCase()} por 1 de ${RESOURCE_LABELS_ES[receive].toLowerCase()}`;
    }
    if (view.activeTradeOffer) return "Ya hay una oferta en curso.";
    if (!opponents.length) return "No hay otros jugadores.";
    if (!mine || !theirs) return "Elige qué entregas y qué pides.";
    if (!covers(view.myResources, draft.offering)) return "Revisa las cartas que tienes.";
    return `Entregas ${mine} ${mine === 1 ? "carta" : "cartas"} y pides ${theirs}.`;
  }

  return (
    <Dialog title={title} className="exchange" testId="trade-panel" contentTestId="trade-drawer-fields"
      closeTestId="close-trade-drawer-btn" onClose={onClose} footer={<>
        <span className="trade-summary" role="status">{hint()}</span>
        <button type="button" className="btn btn-primary" data-testid={bank ? "trade-bank-btn" : "propose-trade-btn"}
          disabled={!canSubmit} onClick={submit}>{bank ? "Intercambiar" : "Enviar oferta"}</button>
      </>}>
      <div className="exchange-modes choice-row" role="group" aria-label="Tipo de comercio">
        <button type="button" data-testid="trade-tab-players" aria-pressed={!bank}
          disabled={!opponents.length} onClick={() => onChangeMode({ kind: "player", targetPlayerId: "all" })}>
          <LineIcon kind="player" size={18}/> Jugadores
        </button>
        <button type="button" data-testid="trade-tab-bank" aria-pressed={bank}
          onClick={() => onChangeMode({ kind: "bank" })}>
          <LineIcon kind="anchor" size={18}/> Banco
        </button>
      </div>
      {bank ? (
        <div className="maritime">
          <div className="exchange-label"><h3>Entregas</h3><span>En tu mano · tarifa</span></div>
          <div className="bank-piles">
            {RESOURCES.map(({ key, label }) => (
              <button key={key} type="button" data-testid={`trade-rate-${key}`}
                onClick={() => selectPayment(key)} aria-pressed={key === give}
                aria-label={`${label}, tienes ${view.myResources[key]}, tarifa ${view.tradeRates[key]} por uno`}>
                <span><ResourceIcon kind={key} size={27}/>{view.myResources[key]}</span>
                {label}
                <strong data-port={view.tradeRates[key] < 4}>{view.tradeRates[key]}:1</strong>
              </button>
            ))}
          </div>
          <div className="exchange-label"><h3>Recibes</h3><span>En el banco</span>
            <button type="button" className="plain-btn" disabled={view.bank[give] === 0}
              onClick={() => setPair({ give: receive, receive: give })}>
              <LineIcon kind="trade" size={16}/> Invertir
            </button>
          </div>
          <div className="bank-piles">
            {RESOURCES.map(({ key, label }) => (
              <button key={key} type="button" data-testid={`trade-receive-${key}`} aria-pressed={key === receive}
                onClick={() => setPair({ give, receive: key })} disabled={key === give || !view.bank[key]}
                aria-label={`${label}, quedan ${view.bank[key]} en el banco`}>
                <ResourceIcon kind={key} size={26}/>{label}
                <strong>{view.bank[key]}</strong>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <label className="exchange-recipient">
            <span>Para</span>
            <select value={mode.targetPlayerId} data-testid="trade-recipient"
              onChange={(event) => onChangeMode({ kind: "player", targetPlayerId: event.target.value })}>
              <option value="all">Todos los jugadores</option>
              {opponents.map((p) => <option value={p.playerId} key={p.playerId}>{p.name}</option>)}
            </select>
          </label>
          <div className="exchange-grid">
            <div className="exchange-columns"><span>En mano</span><strong>Entregas</strong><strong>Pides</strong></div>
            {RESOURCES.map(({ key, label }) => (
              <div key={key} className="exchange-row">
                <span className="pile-name" title={label}>
                  <ResourceIcon kind={key} size={26}/><span>{label}</span> <b>{view.myResources[key]}</b>
                </span>
                <Quantity value={draft.offering[key]} limit={view.myResources[key]} label={"Entregas " + label}
                  plusId={`trade-offer-plus-${key}`} minusId={`trade-offer-minus-${key}`}
                  change={(delta) => setDraft((d) => adjustExchange(d, "offering", key, delta, view.myResources[key]))}/>
                <Quantity value={draft.requesting[key]} limit={supply[key]} label={"Pides " + label}
                  plusId={`trade-request-plus-${key}`} minusId={`trade-request-minus-${key}`}
                  change={(delta) => setDraft((d) => adjustExchange(d, "requesting", key, delta, supply[key]))}/>
              </div>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
