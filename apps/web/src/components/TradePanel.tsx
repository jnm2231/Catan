import { useEffect, useState } from "react";
import type {
  GameActionDto,
  PlayerViewDto,
  ResourceHandDto,
} from "@catan/protocol";
import { SectionIcon } from "./icons/GameIcons.js";

interface TradePanelProps {
  gameView: PlayerViewDto;
  isMyTurn: boolean;
  onSendAction: (action: GameActionDto) => void;
}

type ResourceKey = keyof ResourceHandDto;

const RESOURCE_META: readonly {
  readonly key: ResourceKey;
  readonly short: string;
  readonly label: string;
}[] = [
  { key: "lumber", short: "Mad", label: "Madera" },
  { key: "brick", short: "Arc", label: "Arcilla" },
  { key: "wool", short: "Lan", label: "Lana" },
  { key: "grain", short: "Tri", label: "Trigo" },
  { key: "ore", short: "Min", label: "Mineral" },
];

function emptyHand(): ResourceHandDto {
  return { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
}

function sumHand(hand: ResourceHandDto): number {
  return hand.lumber + hand.brick + hand.wool + hand.grain + hand.ore;
}

function formatHandList(hand: ResourceHandDto): string {
  return RESOURCE_META.filter((r) => hand[r.key] > 0)
    .map((r) => `${hand[r.key]} ${r.short}`)
    .join(" · ");
}

function coversHand(
  available: ResourceHandDto,
  required: ResourceHandDto,
): boolean {
  return RESOURCE_META.every((r) => available[r.key] >= required[r.key]);
}

export function TradePanel({
  gameView,
  isMyTurn,
  onSendAction,
}: TradePanelProps) {
  const [tab, setTab] = useState<"bank" | "players">("bank");
  const [giveRes, setGiveRes] = useState<ResourceKey>("lumber");
  const [receiveRes, setReceiveRes] = useState<ResourceKey>("brick");
  const [targetPlayerId, setTargetPlayerId] = useState<string>("all");
  const [offering, setOffering] = useState<ResourceHandDto>(emptyHand);
  const [requesting, setRequesting] = useState<ResourceHandDto>(emptyHand);

  useEffect(() => {
    if (!isMyTurn || gameView.phase !== "MAIN") {
      setOffering(emptyHand());
      setRequesting(emptyHand());
    }
  }, [isMyTurn, gameView.phase, gameView.activePlayerId]);

  const activeOffer = gameView.activeTradeOffer;
  const viewerId = gameView.viewerPlayerId;
  const canShowControls = gameView.phase === "MAIN" && isMyTurn;
  const isVisiblePhase =
    gameView.phase === "PRE_ROLL" ||
    gameView.phase === "MAIN" ||
    activeOffer !== null;

  if (!isVisiblePhase) {
    return null;
  }

  const showTradeForms = canShowControls || activeOffer === null;

  const rate = gameView.tradeRates[giveRes];
  const canBankTrade =
    canShowControls &&
    giveRes !== receiveRes &&
    gameView.myResources[giveRes] >= rate &&
    gameView.bank[receiveRes] >= 1;

  const opponents = gameView.players.filter((p) => p.playerId !== viewerId);

  const canPropose =
    canShowControls &&
    activeOffer === null &&
    sumHand(offering) > 0 &&
    sumHand(requesting) > 0 &&
    coversHand(gameView.myResources, offering);

  const offerFromPlayer = activeOffer
    ? gameView.players.find((p) => p.playerId === activeOffer.fromPlayerId)
    : undefined;
  const offerToPlayer = activeOffer?.toPlayerId
    ? gameView.players.find((p) => p.playerId === activeOffer.toPlayerId)
    : undefined;

  const isProposer = activeOffer?.fromPlayerId === viewerId;
  const isEligibleRecipient =
    Boolean(activeOffer) &&
    !isProposer &&
    (activeOffer!.toPlayerId === null || activeOffer!.toPlayerId === viewerId);
  const alreadyDeclined =
    Boolean(activeOffer) && activeOffer!.declinedBy.includes(viewerId);
  const canAcceptOffer =
    isEligibleRecipient &&
    !alreadyDeclined &&
    gameView.phase === "MAIN" &&
    coversHand(gameView.myResources, activeOffer!.requesting);

  const adjustOffer = (key: ResourceKey, delta: number) => {
    setOffering((prev) => {
      const nextVal = Math.max(
        0,
        Math.min(gameView.myResources[key], prev[key] + delta),
      );
      if (nextVal > 0 && requesting[key] > 0) {
        setRequesting((req) => ({ ...req, [key]: 0 }));
      }
      return { ...prev, [key]: nextVal };
    });
  };

  const adjustRequest = (key: ResourceKey, delta: number) => {
    setRequesting((prev) => {
      const nextVal = Math.max(0, Math.min(8, prev[key] + delta));
      if (nextVal > 0 && offering[key] > 0) {
        setOffering((off) => ({ ...off, [key]: 0 }));
      }
      return { ...prev, [key]: nextVal };
    });
  };

  const handleBankTrade = () => {
    if (!canBankTrade) {
      return;
    }
    onSendAction({
      type: "TRADE_BANK",
      give: giveRes,
      receive: receiveRes,
    });
  };

  const handlePropose = () => {
    if (!canPropose) {
      return;
    }
    onSendAction({
      type: "PROPOSE_TRADE",
      toPlayerId: targetPlayerId === "all" ? null : targetPlayerId,
      offering,
      requesting,
    });
    setOffering(emptyHand());
    setRequesting(emptyHand());
  };

  return (
    <section className="lobby-card compact-card" data-testid="trade-panel">
      <div
        className="room-title-row"
        style={{ justifyContent: "space-between", marginBottom: "0.5rem" }}
      >
        <span className="panel-heading-row">
          <SectionIcon kind="trade" size={18} />
          <h3 className="panel-section-title">Comercio</h3>
        </span>
        {showTradeForms && (
          <div className="trade-tabs">
            <button
              type="button"
              className={`trade-tab-btn ${tab === "bank" ? "is-active" : ""}`}
              data-testid="trade-tab-bank"
              onClick={() => setTab("bank")}
            >
              Banco / Puertos
            </button>
            <button
              type="button"
              className={`trade-tab-btn ${tab === "players" ? "is-active" : ""}`}
              data-testid="trade-tab-players"
              onClick={() => setTab("players")}
            >
              Jugadores
            </button>
          </div>
        )}
      </div>

      {activeOffer && (
        <div className="active-offer-card" data-testid="active-trade-offer">
          <p className="active-offer-title">
            <strong>{offerFromPlayer?.name ?? "Jugador"}</strong> →{" "}
            {offerToPlayer ? offerToPlayer.name : "Todos"}
          </p>
          <p className="active-offer-line">
            <span>Ofrece:</span> {formatHandList(activeOffer.offering)}
          </p>
          <p className="active-offer-line">
            <span>Pide:</span> {formatHandList(activeOffer.requesting)}
          </p>
          <div className="active-offer-actions">
            {isProposer && (
              <button
                type="button"
                className="btn btn-outline btn-xs"
                data-testid="cancel-trade-btn"
                onClick={() =>
                  onSendAction({
                    type: "CANCEL_TRADE",
                    tradeId: activeOffer.id,
                  })
                }
              >
                Cancelar oferta
              </button>
            )}
            {isEligibleRecipient && !alreadyDeclined && (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-xs"
                  data-testid="accept-trade-btn"
                  disabled={!canAcceptOffer}
                  onClick={() =>
                    onSendAction({
                      type: "ACCEPT_TRADE",
                      tradeId: activeOffer.id,
                    })
                  }
                >
                  Aceptar
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  data-testid="decline-trade-btn"
                  onClick={() =>
                    onSendAction({
                      type: "DECLINE_TRADE",
                      tradeId: activeOffer.id,
                    })
                  }
                >
                  Rechazar
                </button>
              </>
            )}
            {isEligibleRecipient && alreadyDeclined && (
              <span className="field-hint">Oferta rechazada</span>
            )}
          </div>
        </div>
      )}

      {showTradeForms && tab === "bank" && (
        <div className="trade-bank-body">
          <div className="trade-rates-row">
            {RESOURCE_META.map((r) => {
              const rRate = gameView.tradeRates[r.key];
              return (
                <span
                  key={r.key}
                  data-testid={`trade-rate-${r.key}`}
                  className={`trade-rate-pill ${rRate < 4 ? "has-port" : ""}`}
                >
                  {r.short} {rRate}:1
                </span>
              );
            })}
          </div>

          <div className="trade-select-grid">
            <label className="trade-select-label">
              <span>Entregas ({rate})</span>
              <select
                value={giveRes}
                data-testid="trade-bank-give"
                disabled={!canShowControls}
                onChange={(e) => setGiveRes(e.target.value as ResourceKey)}
              >
                {RESOURCE_META.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label} ({gameView.tradeRates[r.key]}:1)
                  </option>
                ))}
              </select>
            </label>

            <label className="trade-select-label">
              <span>Recibes (1)</span>
              <select
                value={receiveRes}
                data-testid="trade-bank-receive"
                disabled={!canShowControls}
                onChange={(e) => setReceiveRes(e.target.value as ResourceKey)}
              >
                {RESOURCE_META.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label} (banco {gameView.bank[r.key]})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            data-testid="trade-bank-btn"
            disabled={!canBankTrade}
            onClick={handleBankTrade}
          >
            Intercambiar {rate}:1
          </button>
        </div>
      )}

      {showTradeForms && tab === "players" && (
        <div className="trade-players-body">
          <label className="trade-select-label">
            <span>Destinatario</span>
            <select
              value={targetPlayerId}
              data-testid="trade-target-select"
              disabled={!canShowControls}
              onChange={(e) => setTargetPlayerId(e.target.value)}
            >
              <option value="all">Cualquier jugador</option>
              {opponents.map((p) => (
                <option key={p.playerId} value={p.playerId}>
                  {p.name} ({p.resourceCount} cartas)
                </option>
              ))}
            </select>
          </label>

          <div className="trade-counters-table">
            {RESOURCE_META.map((r) => (
              <div key={r.key} className="trade-counter-row">
                <span className="trade-counter-res">{r.short}</span>
                <div className="trade-stepper">
                  <button
                    type="button"
                    aria-label={`Ofrecer menos ${r.label}`}
                    data-testid={`trade-offer-minus-${r.key}`}
                    disabled={!canShowControls || offering[r.key] <= 0}
                    onClick={() => adjustOffer(r.key, -1)}
                  >
                    −
                  </button>
                  <span>{offering[r.key]}</span>
                  <button
                    type="button"
                    aria-label={`Ofrecer más ${r.label}`}
                    data-testid={`trade-offer-plus-${r.key}`}
                    disabled={
                      !canShowControls ||
                      offering[r.key] >= gameView.myResources[r.key]
                    }
                    onClick={() => adjustOffer(r.key, 1)}
                  >
                    +
                  </button>
                </div>
                <span className="trade-counter-arrow">⇄</span>
                <div className="trade-stepper">
                  <button
                    type="button"
                    aria-label={`Pedir menos ${r.label}`}
                    data-testid={`trade-request-minus-${r.key}`}
                    disabled={!canShowControls || requesting[r.key] <= 0}
                    onClick={() => adjustRequest(r.key, -1)}
                  >
                    −
                  </button>
                  <span>{requesting[r.key]}</span>
                  <button
                    type="button"
                    aria-label={`Pedir más ${r.label}`}
                    data-testid={`trade-request-plus-${r.key}`}
                    disabled={!canShowControls}
                    onClick={() => adjustRequest(r.key, 1)}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            data-testid="propose-trade-btn"
            disabled={!canPropose}
            onClick={handlePropose}
          >
            Enviar oferta
          </button>
        </div>
      )}
    </section>
  );
}
