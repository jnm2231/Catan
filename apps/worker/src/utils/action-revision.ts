import type { GameState } from "@catan/engine";
import type { GameActionDto } from "@catan/protocol";

/**
 * An old decision is safe only when it names the same live offer or belongs to
 * the same discard round. Hand ownership and costs are still checked by the engine.
 */
export function acceptsRevision(
  state: Pick<GameState, "revision" | "phase" | "activeTradeOffer" | "events" | "pendingDiscards">,
  playerId: string,
  expected: number,
  action: GameActionDto,
): boolean {
  if (expected === state.revision) return true;
  if (expected > state.revision) return false;

  if (action.type === "DISCARD_RESOURCES" && state.phase === "DISCARD" && state.pendingDiscards[playerId]) {
    const roll = [...state.events].reverse().find((event) => event.type === "DICE_ROLLED");
    return roll !== undefined && expected >= roll.revision;
  }

  if (action.type === "ACCEPT_TRADE" || action.type === "DECLINE_TRADE" || action.type === "CANCEL_TRADE") {
    const offer = state.activeTradeOffer;
    return state.phase === "MAIN" && offer?.id === action.tradeId &&
      state.events.some((event) => event.type === "TRADE_PROPOSED" &&
        offer.id === `trade-${event.revision}` && expected >= event.revision);
  }
  return false;
}
