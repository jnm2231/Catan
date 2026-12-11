import { useEffect, useId, useState } from "react";
import type {
  GameActionDto,
  PlayerViewDto,
  ResourceHandDto,
} from "@catan/protocol";
import { AnchorIcon, ResourceIcon, SectionIcon } from "./icons/GameIcons.js";

export type TradeDrawerState =
  | null
  | { readonly kind: "bank" }
  | { readonly kind: "player"; readonly targetPlayerId: string | "all" };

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

function coversHand(
  available: ResourceHandDto,
  required: ResourceHandDto,
): boolean {
  return RESOURCE_META.every((r) => available[r.key] >= required[r.key]);
}

function firstDistinctResource(exclude: ResourceKey): ResourceKey {
  return RESOURCE_META.find((r) => r.key !== exclude)?.key ?? "brick";
}

interface ActiveTradeOfferCardProps {
  gameView: PlayerViewDto;
  onSendAction: (action: GameActionDto) => void;
}

/**
 * Compact floating card shown in the right dock while a player trade offer is open.
 */
export function ActiveTradeOfferCard({
  gameView,
  onSendAction,
}: ActiveTradeOfferCardProps) {
  const activeOffer = gameView.activeTradeOffer;
  if (!activeOffer) {
    return null;
  }

  const viewerId = gameView.viewerPlayerId;
  const offerFromPlayer = gameView.players.find(
    (p) => p.playerId === activeOffer.fromPlayerId,
  );
  const offerToPlayer = activeOffer.toPlayerId
    ? gameView.players.find((p) => p.playerId === activeOffer.toPlayerId)
    : undefined;

  const isProposer = activeOffer.fromPlayerId === viewerId;
  const isEligibleRecipient =
    !isProposer &&
    (activeOffer.toPlayerId === null || activeOffer.toPlayerId === viewerId);
  const alreadyDeclined = activeOffer.declinedBy.includes(viewerId);
  const canAcceptOffer =
    isEligibleRecipient &&
    !alreadyDeclined &&
    gameView.phase === "MAIN" &&
    coversHand(gameView.myResources, activeOffer.requesting);

  return (
    <section
      className="hud-side-card active-offer-card"
      data-testid="active-trade-offer"
    >
      <div className="hud-side-head">
        <span className="panel-heading-row">
          <SectionIcon kind="trade" size={16} />
          <h3 className="panel-section-title">
            {offerFromPlayer?.name ?? "Jugador"} →{" "}
            {offerToPlayer ? offerToPlayer.name : "Todos"}
          </h3>
        </span>
      </div>

      <div className="active-offer-visual-row">
        <span className="active-offer-side-label">Ofrece</span>
        <div className="active-offer-icons">
          {RESOURCE_META.filter((r) => activeOffer.offering[r.key] > 0).map(
            (r) => (
              <span key={`off-${r.key}`} className="active-offer-res-pill">
                <ResourceIcon kind={r.key} size={16} />
                <strong>{activeOffer.offering[r.key]}</strong>
              </span>
            ),
          )}
        </div>
      </div>

      <div className="active-offer-visual-row">
        <span className="active-offer-side-label">Pide</span>
        <div className="active-offer-icons">
          {RESOURCE_META.filter((r) => activeOffer.requesting[r.key] > 0).map(
            (r) => (
              <span key={`req-${r.key}`} className="active-offer-res-pill">
                <ResourceIcon kind={r.key} size={16} />
                <strong>{activeOffer.requesting[r.key]}</strong>
              </span>
            ),
          )}
        </div>
      </div>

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
            Cancelar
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
    </section>
  );
}

interface TradeDrawerProps {
  gameView: PlayerViewDto;
  isMyTurn: boolean;
  mode: Exclude<TradeDrawerState, null>;
  onChangeMode: (next: Exclude<TradeDrawerState, null>) => void;
  onClose: () => void;
  onSendAction: (action: GameActionDto) => void;
}

/**
 * Expandable visual card-based trade panel rendered inside the bottom floating dock.
 */
export function TradeDrawer({
  gameView,
  isMyTurn,
  mode,
  onChangeMode,
  onClose,
  onSendAction,
}: TradeDrawerProps) {
  const titleId = useId();
  const [giveRes, setGiveRes] = useState<ResourceKey>("lumber");
  const [receiveRes, setReceiveRes] = useState<ResourceKey>("brick");
  const [offering, setOffering] = useState<ResourceHandDto>(emptyHand);
  const [requesting, setRequesting] = useState<ResourceHandDto>(emptyHand);

  useEffect(() => {
    if (!isMyTurn || gameView.phase !== "MAIN") {
      setOffering(emptyHand());
      setRequesting(emptyHand());
    }
  }, [isMyTurn, gameView.phase, gameView.activePlayerId]);

  const viewerId = gameView.viewerPlayerId;
  const opponents = gameView.players.filter((p) => p.playerId !== viewerId);
  const activeOffer = gameView.activeTradeOffer;
  const canTradeNow = gameView.phase === "MAIN" && isMyTurn;

  const rate = gameView.tradeRates[giveRes];
  const bankHasReceive = gameView.bank[receiveRes] >= 1;
  const hasEnoughForBank = gameView.myResources[giveRes] >= rate;
  const canBankTrade =
    canTradeNow &&
    giveRes !== receiveRes &&
    hasEnoughForBank &&
    bankHasReceive;

  const canPropose =
    canTradeNow &&
    activeOffer === null &&
    sumHand(offering) > 0 &&
    sumHand(requesting) > 0 &&
    coversHand(gameView.myResources, offering);

  const selectBankGive = (key: ResourceKey) => {
    setGiveRes(key);
    if (key === receiveRes) {
      setReceiveRes(firstDistinctResource(key));
    }
  };

  const selectBankReceive = (key: ResourceKey) => {
    if (key === giveRes || gameView.bank[key] <= 0) {
      return;
    }
    setReceiveRes(key);
  };

  const handleSwapBank = () => {
    if (gameView.bank[giveRes] <= 0) {
      return;
    }
    const prevGive = giveRes;
    setGiveRes(receiveRes);
    setReceiveRes(prevGive);
  };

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
    if (!canPropose || mode.kind !== "player") {
      return;
    }
    onSendAction({
      type: "PROPOSE_TRADE",
      toPlayerId: mode.targetPlayerId === "all" ? null : mode.targetPlayerId,
      offering,
      requesting,
    });
    setOffering(emptyHand());
    setRequesting(emptyHand());
    onClose();
  };

  const targetPlayer =
    mode.kind === "player" && mode.targetPlayerId !== "all"
      ? opponents.find((p) => p.playerId === mode.targetPlayerId)
      : undefined;

  const giveLabel =
    RESOURCE_META.find((r) => r.key === giveRes)?.label ?? "Recurso";
  const receiveLabel =
    RESOURCE_META.find((r) => r.key === receiveRes)?.label ?? "Recurso";

  let bankHint: string | null = null;
  if (!canTradeNow) {
    bankHint = "Solo en tu fase principal.";
  } else if (!hasEnoughForBank) {
    bankHint = "Recursos insuficientes.";
  } else if (!bankHasReceive) {
    bankHint = "Sin stock en banco.";
  }

  let playerHint: string | null = null;
  if (!canTradeNow) {
    playerHint = "Solo en tu fase principal.";
  } else if (activeOffer !== null) {
    playerHint = "Hay una oferta activa.";
  }

  return (
    <section className="trade-drawer" aria-labelledby={titleId} data-testid="trade-panel">
      <div className="trade-drawer-head">
        <div className="trade-drawer-title-group">
          {mode.kind === "bank" ? (
            <>
              <AnchorIcon size={16} />
              <strong id={titleId} className="trade-drawer-title">Banco y puertos</strong>
            </>
          ) : (
            <>
              <SectionIcon kind="trade" size={16} />
              <strong id={titleId} className="trade-drawer-title">
                {targetPlayer ? `Comercio · ${targetPlayer.name}` : "Oferta general"}
              </strong>
              <div className="trade-target-pills">
                <button
                  type="button"
                  className={`trade-tab-btn ${mode.targetPlayerId === "all" ? "is-active" : ""}`}
                  onClick={() =>
                    onChangeMode({ kind: "player", targetPlayerId: "all" })
                  }
                >
                  Todos
                </button>
                {opponents.map((opp) => (
                  <button
                    key={opp.playerId}
                    type="button"
                    className={`trade-tab-btn ${
                      mode.targetPlayerId === opp.playerId ? "is-active" : ""
                    }`}
                    onClick={() =>
                      onChangeMode({
                        kind: "player",
                        targetPlayerId: opp.playerId,
                      })
                    }
                  >
                    {opp.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          className="trade-drawer-close"
          aria-label="Cerrar comercio"
          data-testid="close-trade-drawer-btn"
          onClick={onClose}
        >
          ×
        </button>
      </div>

      {mode.kind === "bank" ? (
        <div className="trade-drawer-body">
          <div className="trade-drawer-fields" data-testid="trade-drawer-fields">
            <div className="trade-section-label">Ofreces</div>
            <div className="trade-cards-row">
              {RESOURCE_META.map((r) => {
                const rRate = gameView.tradeRates[r.key];
                const isSelected = giveRes === r.key;
                return (
                  <button
                    key={`give-${r.key}`}
                    type="button"
                    data-testid={`trade-rate-${r.key}`}
                    className={`trade-res-card res-${r.key} ${
                      isSelected ? "is-selected" : ""
                    } ${rRate < 4 ? "has-port" : ""}`}
                    onClick={() => selectBankGive(r.key)}
                  >
                    <ResourceIcon kind={r.key} size={22} />
                    <span className="trade-res-name">{r.label}</span>
                    <strong className="trade-res-qty">
                      {gameView.myResources[r.key]}
                    </strong>
                    <span className="trade-res-rate">{rRate}:1</span>
                  </button>
                );
              })}
            </div>

            <div className="trade-swap-divider">
              <button
                type="button"
                className="trade-swap-btn"
                title="Invertir intercambio"
                onClick={handleSwapBank}
              >
                ⇅
              </button>
            </div>

            <div className="trade-section-label">Recibes</div>
            <div className="trade-cards-row">
              {RESOURCE_META.map((r) => {
                const isBlocked = giveRes === r.key || gameView.bank[r.key] <= 0;
                const isSelected = !isBlocked && receiveRes === r.key;
                return (
                  <button
                    key={`recv-${r.key}`}
                    type="button"
                    disabled={isBlocked}
                    data-testid={`trade-receive-${r.key}`}
                    className={`trade-res-card res-${r.key} ${
                      isSelected ? "is-selected" : ""
                    } ${isBlocked ? "is-muted" : ""}`}
                    onClick={() => selectBankReceive(r.key)}
                  >
                    <ResourceIcon kind={r.key} size={22} />
                    <span className="trade-res-name">{r.label}</span>
                    <strong className="trade-res-qty">
                      {isBlocked ? "—" : isSelected ? "1" : "+"}
                    </strong>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="trade-drawer-footer">
            <div className="trade-summary-equation">
              <span className="trade-eq-item">
                <ResourceIcon kind={giveRes} size={18} />
                <strong>{rate}</strong> {giveLabel}
              </span>
              <span className="trade-eq-arrow">→</span>
              <span className="trade-eq-item">
                <ResourceIcon kind={receiveRes} size={18} />
                <strong>1</strong> {receiveLabel}
              </span>
              {bankHint && <span className="trade-status-warn">{bankHint}</span>}
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm trade-submit-btn"
              data-testid="trade-bank-btn"
              disabled={!canBankTrade}
              onClick={handleBankTrade}
            >
              Realizar intercambio
            </button>
          </div>
        </div>
      ) : (
        <div className="trade-drawer-body">
          <div className="trade-drawer-fields" data-testid="trade-drawer-fields">
            <div className="trade-section-label">Ofreces</div>
            <div className="trade-cards-row">
              {RESOURCE_META.map((r) => {
                const qty = offering[r.key];
                const maxOwned = gameView.myResources[r.key];
                return (
                  <div
                    key={`p-give-${r.key}`}
                    className={`trade-res-card trade-stepper-card res-${r.key} ${
                      qty > 0 ? "is-selected" : ""
                    }`}
                  >
                    <ResourceIcon kind={r.key} size={20} />
                    <span className="trade-res-name">
                      {r.short} ({maxOwned})
                    </span>
                    <div className="trade-stepper">
                      <button
                        type="button"
                        aria-label={`Ofrecer menos ${r.label}`}
                        data-testid={`trade-offer-minus-${r.key}`}
                        disabled={!canTradeNow || qty <= 0}
                        onClick={() => adjustOffer(r.key, -1)}
                      >
                        −
                      </button>
                      <span>{qty}</span>
                      <button
                        type="button"
                        aria-label={`Ofrecer más ${r.label}`}
                        data-testid={`trade-offer-plus-${r.key}`}
                        disabled={!canTradeNow || qty >= maxOwned}
                        onClick={() => adjustOffer(r.key, 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="trade-section-label">Recibes</div>
            <div className="trade-cards-row">
              {RESOURCE_META.map((r) => {
                const qty = requesting[r.key];
                return (
                  <div
                    key={`p-req-${r.key}`}
                    className={`trade-res-card trade-stepper-card res-${r.key} ${
                      qty > 0 ? "is-selected" : ""
                    }`}
                  >
                    <ResourceIcon kind={r.key} size={20} />
                    <span className="trade-res-name">{r.short}</span>
                    <div className="trade-stepper">
                      <button
                        type="button"
                        aria-label={`Pedir menos ${r.label}`}
                        data-testid={`trade-request-minus-${r.key}`}
                        disabled={!canTradeNow || qty <= 0}
                        onClick={() => adjustRequest(r.key, -1)}
                      >
                        −
                      </button>
                      <span>{qty}</span>
                      <button
                        type="button"
                        aria-label={`Pedir más ${r.label}`}
                        data-testid={`trade-request-plus-${r.key}`}
                        disabled={!canTradeNow}
                        onClick={() => adjustRequest(r.key, 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="trade-drawer-footer">
            <div className="trade-summary-equation">
              <span className="trade-eq-item">
                Ofreces <strong>{sumHand(offering)}</strong>
              </span>
              <span className="trade-eq-arrow">⇄</span>
              <span className="trade-eq-item">
                Pides <strong>{sumHand(requesting)}</strong>
              </span>
              {playerHint && (
                <span className="trade-status-warn">{playerHint}</span>
              )}
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm trade-submit-btn"
              data-testid="propose-trade-btn"
              disabled={!canPropose}
              onClick={handlePropose}
            >
              Enviar oferta
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
