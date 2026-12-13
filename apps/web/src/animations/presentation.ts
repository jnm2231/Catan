import type { ResourceType } from "@catan/engine";
import type { PlayerViewDto } from "@catan/protocol";
import type { AwardKind } from "../components/BoardAwardCards.js";
import type { AnimationTimings } from "../lib/animation-prefs.js";
import { RESOURCES } from "../lib/resources.js";
import type {
  ActiveAwardGrantAnimation, ActiveResourceFlight, CardDrawAnimationItem, ScreenPoint,
  SnapshotDiffResult, SpendBadgeItem, VpPopupItem,
} from "./animation-types.js";
import { buildResourceFlightPlans } from "./animation-utils.js";

export interface Anchors {
  hex: (id: string) => ScreenPoint | null;
  seat: (id: string) => ScreenPoint | null;
  inventory: (key: ResourceType) => ScreenPoint | null;
  control: (testId: string) => ScreenPoint | null;
  stage: () => ScreenPoint;
}

function planFlights(diff: SnapshotDiffResult, me: string, timing: AnimationTimings, at: Anchors) {
  const flights: ActiveResourceFlight[] = [];
  if (!timing.flightMs) return flights;
  const plans = buildResourceFlightPlans(diff.revision, diff.productionRecords, me, timing,
    diff.roll ? timing.diceMs : timing.staggerMs * 2);
  for (const plan of plans) {
    const startPoint = at.hex(plan.hexId);
    const endPoint = plan.isViewer && plan.resource ? at.inventory(plan.resource) : at.seat(plan.playerId);
    if (startPoint && endPoint) flights.push({ ...plan, startPoint, endPoint });
  }
  const stolen = diff.stolenRecord;
  if (stolen) {
    const { thiefPlayerId, victimPlayerId, resource } = stolen;
    const isViewer = thiefPlayerId === me;
    const startPoint = at.seat(victimPlayerId);
    const endPoint = isViewer && resource ? at.inventory(resource) : at.seat(thiefPlayerId);
    if (startPoint && endPoint) flights.push({
      id: "steal-" + diff.revision, resource, playerId: thiefPlayerId, isViewer, quantity: 1,
      hexId: "", startPoint, endPoint, delayMs: 0, holdMs: timing.staggerMs * 2, durationMs: timing.flightMs,
      hoverOffsetX: 0, hoverOffsetY: 22, curveOffsetPx: 0, arcDownward: !isViewer,
    });
  }
  return flights;
}

function planDraws(diff: SnapshotDiffResult, me: string, timing: AnimationTimings, at: Anchors) {
  const cards: CardDrawAnimationItem[] = [];
  if (!timing.cardDrawMs) return cards;
  for (const playerId of diff.devCardBuyerPlayerIds) {
    const own = playerId === me;
    const startPoint = own ? at.control("open-build-btn") : at.control("dev-deck-count") ?? at.stage();
    const endPoint = own ? at.control("open-dev-cards-btn") ?? at.control("dev-hand") : at.seat(playerId);
    if (startPoint && endPoint) cards.push({
      id: `card-${diff.revision}-${playerId}`, startPoint, endPoint, durationMs: timing.cardDrawMs,
    });
  }
  return cards;
}

function planAwards(diff: SnapshotDiffResult, timing: AnimationTimings, at: Anchors) {
  const awards: ActiveAwardGrantAnimation[] = [];
  if (!timing.awardFlightMs) return awards;
  for (const [index, grant] of diff.awardGrants.entries()) {
    const targetPoint = at.control(`player-award-${grant.recipientPlayerId}-${grant.kind}`) ?? at.seat(grant.recipientPlayerId);
    if (!targetPoint) continue;
    const stage = at.stage();
    awards.push({
      ...grant, id: `award-${diff.revision}-${grant.kind}`,
      originPoint: grant.previousHolderId ? at.seat(grant.previousHolderId) : null,
      showcasePoint: { x: stage.x, y: stage.y + (index - (diff.awardGrants.length - 1) / 2) * 90 },
      targetPoint, delayMs: index * timing.staggerMs,
      enterMs: timing.awardEnterMs, holdMs: timing.awardHoldMs, flightMs: timing.awardFlightMs,
    });
  }
  return awards;
}

/** All transient state belongs to one accepted revision. No game actions depend on this timeline. */
export function planPresentation(view: PlayerViewDto, diff: SnapshotDiffResult, timing: AnimationTimings, at: Anchors) {
  if (timing.mode === "off" || view.phase === "FINISHED") return null;
  const { viewerPlayerId: me, revision } = view;
  const flights = planFlights(diff, me, timing, at);
  const cards = planDraws(diff, me, timing, at);
  const awards = planAwards(diff, timing, at);
  const dice = diff.roll && timing.diceMs ? { ...diff.roll, key: revision, durationMs: timing.diceMs } : null;
  const hasPieces = diff.addedRoadEdgeIds.length || diff.addedSettlementVertexIds.length || diff.upgradedCityVertexIds.length;
  const placedPieces = hasPieces && timing.pieceMs ? {
    key: revision, roadEdgeIds: diff.addedRoadEdgeIds, settlementVertexIds: diff.addedSettlementVertexIds,
    cityVertexIds: diff.upgradedCityVertexIds, durationMs: timing.pieceMs,
  } : null;
  const robberAnim = diff.robberMoved && timing.robberMs
    ? { ...diff.robberMoved, key: revision, durationMs: timing.robberMs } : null;

  const badges: SpendBadgeItem[] = [];
  const vpPopups: VpPopupItem[] = [];
  const awardKinds: Record<string, Set<AwardKind>> = {};
  const playerPulses: Record<string, number> = {};
  const heldByPlayer: Record<string, number> = {};
  const heldByResource: Partial<Record<ResourceType, number>> = {};
  const deltas: Partial<Record<ResourceType, number>> = {};
  const previous = { ...view.myResources };

  for (const flight of flights) {
    const { playerId, quantity, resource } = flight;
    heldByPlayer[playerId] = (heldByPlayer[playerId] ?? 0) + quantity;
    if (resource && flight.isViewer) {
      previous[resource] = Math.max(0, previous[resource] - quantity);
      heldByResource[resource] = (heldByResource[resource] ?? 0) + quantity;
    }
  }
  for (const record of diff.productionRecords) {
    for (const [id, count] of Object.entries(record.payouts)) {
      if (count > 0) playerPulses[id] = revision;
      if (id === me) deltas[record.resource] = (deltas[record.resource] ?? 0) + count;
    }
  }
  if (diff.stolenRecord) {
    const { resource, thiefPlayerId } = diff.stolenRecord;
    playerPulses[thiefPlayerId] = revision;
    if (resource && thiefPlayerId === me) deltas[resource] = (deltas[resource] ?? 0) + 1;
  }
  for (const { key } of RESOURCES) {
    const delta = (deltas[key] ?? 0) + (diff.gainedResourcesWithoutProduction[key] ?? 0) - (diff.spentResources[key] ?? 0);
    if (delta) badges.push({ id: `change-${revision}-${key}`, resource: key, delta });
  }
  for (const [playerId, delta] of Object.entries(diff.publicVpGains)) {
    if (delta) vpPopups.push({ id: `vp-${revision}-${playerId}`, playerId, isLocalHidden: false, delta });
  }
  if (diff.localHiddenVpGain) vpPopups.push({
    id: "private-" + revision, playerId: me, isLocalHidden: true, delta: diff.localHiddenVpGain,
  });
  for (const { recipientPlayerId: id, kind } of awards) (awardKinds[id] ??= new Set()).add(kind);

  const reveal = dice?.durationMs ?? 0;
  const delivered = Math.max(0, ...flights.map((f) => f.delayMs + f.holdMs + f.durationMs));
  const awarded = Math.max(0, ...awards.map((a) => a.delayMs + a.enterMs + a.holdMs + a.flightMs));
  const end = Math.max(
    reveal + (dice ? timing.staggerMs * 3 : 0), placedPieces?.durationMs ?? 0, robberAnim?.durationMs ?? 0,
    cards.length ? timing.cardDrawMs : 0, awarded ? awarded + timing.pieceMs : 0,
    delivered + (badges.length || vpPopups.length || delivered ? timing.feedbackMs : 0),
  );
  if (!end) return null;
  return { revision, flights, cards, awards, dice, placedPieces, robberAnim, badges, vpPopups,
    awardKinds, playerPulses, previous, heldByPlayer, heldByResource, reveal, delivered, awarded, end };
}

export type Presentation = NonNullable<ReturnType<typeof planPresentation>>;

export function currentFrame(view: PlayerViewDto, plan: Presentation | null, elapsed: number) {
  const active = plan?.revision === view.revision && elapsed < plan.end ? plan : null;
  const rolling = Boolean(active && elapsed < active.reveal);
  const moving = Boolean(active && elapsed < active.delivered);
  const awarding = Boolean(active && elapsed < active.awarded);
  const roll = view.lastRoll;
  const highlightedNumber = !rolling && view.phase !== "FINISHED" && roll?.turnNumber === view.turnNumber &&
    roll.total !== 7 ? roll.total : null;
  const spendBadges = active?.badges.filter((badge) => !moving || !active.heldByResource[badge.resource]) ?? [];
  const resourcePulses: Partial<Record<ResourceType, number>> = {};
  for (const badge of spendBadges) resourcePulses[badge.resource] = view.revision;
  return {
    diceAnim: rolling ? active!.dice : null, highlightedNumber,
    flights: moving ? active!.flights : [], cardDraws: active?.cards ?? [],
    awardGrants: awarding ? active!.awards : [],
    placedPieces: active?.placedPieces ?? null, robberAnim: active?.robberAnim ?? null,
    isAnimatingResources: moving,
    displayedResources: moving ? active!.previous : view.myResources,
    getDisplayedPlayerCardCount: (id: string, total: number) => moving ? Math.max(0, total - (active!.heldByPlayer[id] ?? 0)) : total,
    spendBadges, resourcePulses, vpPopups: active?.vpPopups ?? [],
    playerCardPulses: moving ? {} : active?.playerPulses ?? {},
    pendingAwardsByPlayer: awarding ? active!.awardKinds : {},
    recentlyLandedAwardsByPlayer: awarding ? {} : active?.awardKinds ?? {},
  };
}
