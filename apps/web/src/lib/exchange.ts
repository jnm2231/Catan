import type { ResourceType } from "@catan/engine";
import type { PlayerViewDto, ResourceHandDto } from "@catan/protocol";
import { RESOURCES } from "./resources.js";

export type Hand = ResourceHandDto;
export const emptyHand = (): Hand => ({ lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 });
export const handSize = (hand: Hand) => RESOURCES.reduce((n, r) => n + hand[r.key], 0);
export const covers = (available: Hand, cost: Hand) => RESOURCES.every((r) => available[r.key] >= cost[r.key]);

export type Exchange = { offering: Hand; requesting: Hand };
export const emptyExchange = (): Exchange => ({ offering: emptyHand(), requesting: emptyHand() });

export function adjustExchange(
  draft: Exchange, side: keyof Exchange, kind: ResourceType, delta: number, limit: number,
): Exchange {
  const opposite = side === "offering" ? "requesting" : "offering";
  const value = Math.max(0, Math.min(limit, draft[side][kind] + delta));
  return {
    ...draft,
    [side]: { ...draft[side], [kind]: value },
    [opposite]: value > 0 ? { ...draft[opposite], [kind]: 0 } : draft[opposite],
  };
}

export function alternativeResource(exclude: ResourceType, bank: Hand) {
  const others = RESOURCES.filter((r) => r.key !== exclude);
  return (others.find((r) => bank[r.key] > 0) ?? others[0]!).key;
}

export function suggestedBankPair(view: Pick<PlayerViewDto, "myResources" | "bank" | "tradeRates">) {
  const available = RESOURCES.filter(({ key }) =>
    view.myResources[key] >= view.tradeRates[key] && view.bank[alternativeResource(key, view.bank)] > 0);
  const give = available.sort((a, b) => view.tradeRates[a.key] - view.tradeRates[b.key])[0]?.key ?? "lumber";
  return { give, receive: alternativeResource(give, view.bank) };
}

/** A bounded draft for discarding from the hand or taking resources from the bank. */
export function adjustSelection(
  draft: Hand, available: Hand, required: number, kind: ResourceType, delta: number,
): Hand {
  const capacity = Math.min(available[kind], required - handSize(draft) + draft[kind]);
  return { ...draft, [kind]: Math.max(0, Math.min(capacity, draft[kind] + delta)) };
}
