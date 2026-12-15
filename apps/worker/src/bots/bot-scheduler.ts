import type { GameEventType, GameState } from "@catan/engine";
import { BOT_OFFER_WINDOW_MS, BOT_PACE_SCALE, type BotPace } from "@catan/protocol";

type VisibleState = Pick<GameState,
  "revision" | "phase" | "pendingDiscards" | "activePlayerId" | "activeTradeOffer" |
  "goldQueue" | "events" | "lastRoll" | "lastProduction" | "turnOrder"
>;

interface BotWork {
  readonly playerId: string;
  readonly earliestAt: number;
}

// Time to read the outcome of one revision. Multiple events often describe
// one action (roll + production, building + award), so use the longest beat.
const READ_MS: Readonly<Record<GameEventType, number>> = {
  GAME_STARTED: 1_300,
  SETTLEMENT_PLACED: 1_080,
  SHIP_MOVED: 850,
  ROAD_PLACED: 850,
  CITY_BUILT: 1_480,
  INITIAL_RESOURCES_GRANTED: 1_600,
  SETUP_COMPLETED: 1_300,
  DICE_ROLLED: 1_550,
  RESOURCES_PRODUCED: 1_550,
  RESOURCES_DISCARDED: 720,
  ROBBER_MOVED: 1_180,
  RESOURCE_STOLEN: 1_250,
  DEV_CARD_BOUGHT: 1_100,
  DEV_CARD_PLAYED: 1_680,
  LONGEST_ROAD_CHANGED: 2_250,
  LARGEST_ARMY_CHANGED: 2_250,
  TRADE_PROPOSED: 1_200,
  TRADE_COMPLETED: 1_580,
  TRADE_CANCELLED: 800,
  TURN_ENDED: 1_080,
  GAME_WON: 0,
};

export function botReadingTime(state: Pick<VisibleState, "revision" | "events" | "lastRoll" | "lastProduction">, pace: BotPace): number {
  let duration = 400; // Partial decline or an update with no visible event.
  for (let i = state.events.length - 1; i >= 0; i--) {
    const event = state.events[i]!;
    if (event.revision !== state.revision) break;
    duration = Math.max(duration, READ_MS[event.type]);
    if (event.type === "DICE_ROLLED") {
      if (state.lastRoll?.total === 7) duration = Math.max(duration, 2_050);
      else if (state.lastProduction.some((record) => Object.keys(record.payouts).length > 0)) {
        duration = Math.max(duration, 2_350);
      }
    }
  }
  return Math.round(duration * BOT_PACE_SCALE[pace]);
}

/** Deadlines derive from the committed state, so reconnecting does not restart the clock. */
export function nextBotWork(
  state: VisibleState,
  botIds: readonly string[],
  committedAt: number,
  pace: BotPace = "normal",
): BotWork | undefined {
  if (state.phase === "FINISHED") return undefined;
  const earliestAt = committedAt + botReadingTime(state, pace);
  if (state.phase === "GOLD") {
    const owner = state.goldQueue?.[0]?.playerId;
    return owner && botIds.includes(owner) ? { playerId: owner, earliestAt } : undefined;
  }
  if (state.phase === "DISCARD") {
    const playerId = botIds.find((id) => (state.pendingDiscards[id] ?? 0) > 0);
    return playerId === undefined ? undefined : { playerId, earliestAt };
  }

  const offer = state.phase === "MAIN" ? state.activeTradeOffer : null;
  const playerId = state.activePlayerId;
  if (!offer) return botIds.includes(playerId) ? { playerId, earliestAt } : undefined;

  const canAnswer = (id: string) => id !== offer.fromPlayerId &&
    (offer.toPlayerId === null || offer.toPlayerId === id) && !offer.declinedBy.includes(id);
  const recipient = botIds.find(canAnswer);
  const humanPending = state.turnOrder.some((id) => !botIds.includes(id) && canAnswer(id));
  const proposed = state.events.find((event) =>
    event.type === "TRADE_PROPOSED" && offer.id === "trade-" + event.revision,
  );
  const time = proposed ? Date.parse(proposed.timestamp) : Number.NaN;
  const created = Number.isFinite(time) ? time : committedAt;
  if (recipient !== undefined) {
    // Leave room for a person to react to a public offer before a bot can take it.
    const headStart = humanPending ? Math.max(2_500, Math.round(3_500 * BOT_PACE_SCALE[pace])) : 0;
    return { playerId: recipient, earliestAt: Math.max(earliestAt, created + headStart) };
  }
  if (!botIds.includes(playerId) || offer.fromPlayerId !== playerId) return undefined;
  return { playerId, earliestAt: Math.max(earliestAt, created + BOT_OFFER_WINDOW_MS[pace]) };
}
