import type { GameState } from "@catan/engine";

export const BOT_STEP_MS = 450;
export const BOT_OFFER_TIMEOUT_MS = 6_000;

interface BotWork {
  readonly playerId: string;
  readonly earliestAt: number;
}

/** Only choose whose observation to evaluate. The policy never sees GameState. */
export function nextBotWork(state: Pick<GameState,
  "phase" | "pendingDiscards" | "activePlayerId" | "activeTradeOffer" | "events"
>, botIds: readonly string[], now: number): BotWork | undefined {
  if (state.phase === "FINISHED") return undefined;
  if (state.phase === "DISCARD") {
    const playerId = botIds.find((id) => (state.pendingDiscards[id] ?? 0) > 0);
    return playerId === undefined ? undefined : { playerId, earliestAt: now };
  }

  const offer = state.phase === "MAIN" ? state.activeTradeOffer : null;
  if (offer) {
    const recipient = botIds.find((id) =>
      id !== offer.fromPlayerId && (offer.toPlayerId === null || offer.toPlayerId === id) &&
      !offer.declinedBy.includes(id),
    );
    if (recipient !== undefined) return { playerId: recipient, earliestAt: now };
  }

  const playerId = state.activePlayerId;
  if (!botIds.includes(playerId)) return undefined;
  if (!offer || offer.fromPlayerId !== playerId) return { playerId, earliestAt: now };

  const proposed = [...state.events].reverse().find(
    (event) => event.type === "TRADE_PROPOSED" && event.playerId === playerId &&
      offer.id === "trade-" + event.revision,
  );
  const created = proposed ? Date.parse(proposed.timestamp) : NaN;
  return {
    playerId,
    earliestAt: Number.isFinite(created) ? created + BOT_OFFER_TIMEOUT_MS : now,
  };
}
