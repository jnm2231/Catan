import { useEffect, useState } from "react";
import { BOT_OFFER_WINDOW_MS, type BotPace, type GameActionDto, type PlayerViewDto } from "@catan/protocol";
import { covers, type Hand } from "../lib/exchange.js";
import { RESOURCES } from "../lib/resources.js";
import { ResourceIcon } from "./icons/ResourceArt.js";

function Goods({ title, hand }: { title: string; hand: Hand }) {
  return (
    <div className="offer-goods">
      <span>{title}</span>
      <div>
        {RESOURCES.filter((r) => hand[r.key] > 0).map(({ key, label }) =>
          <span key={key} title={label}>
            <ResourceIcon kind={key} size={22}/>
            {hand[key]}<span className="sr-only"> de {label}</span>
          </span>
        )}
      </div>
    </div>
  );
}

function BotNotice({ proposed, pace }: { proposed: string; pace: BotPace }) {
  const wait = BOT_OFFER_WINDOW_MS[pace];
  const expires = Date.parse(proposed) + wait;
  const [now, setNow] = useState(Date.now);
  const seconds = Math.ceil(Math.min(wait, Math.max(0, expires - now)) / 1000);
  useEffect(() => {
    if (seconds <= 0) return;
    const id = window.setTimeout(() => setNow(Date.now()), Math.min(1000, expires - now));
    return () => clearTimeout(id);
  }, [expires, now, seconds]);
  return (
    <small>{seconds > 0 ? `El bot puede retirarla en ${seconds} s` : "El bot puede retirar la oferta."}</small>
  );
}

interface TradeOfferProps {
  view: PlayerViewDto;
  onSendAction: (action: GameActionDto) => void;
  disabled: boolean;
  botPace: BotPace | null;
}

export function TradeOffer({ view, onSendAction, disabled, botPace }: TradeOfferProps) {
  const offer = view.activeTradeOffer!;
  const from = view.players.find((p) => p.playerId === offer.fromPlayerId)?.name;
  const to = view.players.find((p) => p.playerId === offer.toPlayerId)?.name;
  const proposer = offer.fromPlayerId === view.viewerPlayerId;
  const recipient = !proposer && (!offer.toPlayerId || offer.toPlayerId === view.viewerPlayerId);
  const declined = offer.declinedBy.includes(view.viewerPlayerId);
  const enough = covers(view.myResources, offer.requesting);
  const [minimized, minimize] = useState(!proposer && !recipient);
  const proposed = botPace && view.events.find((e) =>
    e.type === "TRADE_PROPOSED" && offer.id === "trade-" + e.revision)?.timestamp;
  const heading = declined ? "Oferta rechazada" : proposer ? "Tu oferta para " + (to ?? "todos")
    : recipient ? "Oferta de " + from : `${from} → ${to}`;

  return (
    <section className="live-offer" data-testid="active-trade-offer" aria-label="Oferta en curso">
      <button type="button" className="offer-heading" aria-expanded={!minimized} onClick={() => minimize(!minimized)}>
        <span aria-live="polite">{heading}</span>
        <span aria-hidden="true">{minimized ? "+" : "−"}</span>
      </button>
      {!minimized && <>
        <Goods title={recipient ? "Recibes" : proposer ? "Entregas" : "Ofrece"} hand={offer.offering}/>
        <Goods title={recipient ? "Entregas" : proposer ? "Recibes" : "Pide"} hand={offer.requesting}/>
        {recipient && !declined && !enough && <small>Te faltan recursos para aceptar.</small>}
        {proposer && offer.declinedBy.length > 0 && <small>
          Han rechazado la oferta {offer.declinedBy.length} de {view.players.length - 1} rivales.
        </small>}
        {recipient && !declined && botPace && proposed && <BotNotice pace={botPace} proposed={proposed}/>}
        {proposer && <button type="button" className="btn btn-outline" data-testid="cancel-trade-btn"
          disabled={disabled} onClick={() => onSendAction({ type: "CANCEL_TRADE", tradeId: offer.id })}>Cancelar oferta</button>}
        {recipient && !declined && <div className="offer-replies">
          <button type="button" className="btn btn-outline" data-testid="decline-trade-btn"
            disabled={disabled} onClick={() => onSendAction({ type: "DECLINE_TRADE", tradeId: offer.id })}>
            Rechazar
          </button>
          <button type="button" className="btn btn-primary" data-testid="accept-trade-btn" disabled={disabled || !enough}
            onClick={() => onSendAction({ type: "ACCEPT_TRADE", tradeId: offer.id })}>
            Aceptar
          </button>
        </div>}
      </>}
    </section>
  );
}
