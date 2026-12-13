import type { ResourceType } from "@catan/engine";
import type {
  PlayerViewDto,
  ProductionRecordDto,
} from "@catan/protocol";
import type { AnimationTimings } from "../lib/animation-prefs.js";
import type {
  AwardGrantDiff,
  PlannedFlightUnit,
  ScreenPoint,
  SnapshotDiffResult,
} from "./animation-types.js";

import { asPlayerColor } from "../lib/player-colors.js";
import { RESOURCES } from "../lib/resources.js";

export function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

export function evalQuadraticBezier(
  p0: ScreenPoint,
  p1: ScreenPoint,
  p2: ScreenPoint,
  t: number,
): ScreenPoint {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

export function computeArcControlPoint(
  start: ScreenPoint,
  end: ScreenPoint,
  curveOffsetPx = 0,
  arcDownward = false,
): ScreenPoint {
  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;
  const dist = Math.hypot(end.x - start.x, end.y - start.y);
  const lift = Math.min(110, Math.max(42, dist * 0.24));
  return {
    x: midX + curveOffsetPx,
    y: arcDownward ? midY + lift : midY - lift,
  };
}

/** Only merge payouts from the same tile to the same seat. */
export function buildResourceFlightPlans(
  revision: number,
  production: readonly ProductionRecordDto[],
  viewerPlayerId: string,
  timings: AnimationTimings,
  baseDelayMs = 0,
  spacing = 48,
): readonly PlannedFlightUnit[] {
  if (!timings.flightMs) return [];
  const groups = new Map<string, { playerId: string; record: ProductionRecordDto; quantity: number }>();
  for (const record of production) {
    for (const [playerId, amount] of Object.entries(record.payouts)) {
      if (amount <= 0) continue;
      // A city can pay twice, but a second producing hex needs its own origin.
      const key = record.hexId + ":" + record.resource + ":" + playerId;
      const group = groups.get(key);
      if (group) group.quantity += amount;
      else groups.set(key, { playerId, record, quantity: amount });
    }
  }

  const counts = new Map<string, number>();
  for (const { record } of groups.values()) counts.set(record.hexId, (counts.get(record.hexId) ?? 0) + 1);
  const offsets = new Map<string, number>();
  return [...groups.values()]
    .sort((a, b) => Number(b.playerId === viewerPlayerId) - Number(a.playerId === viewerPlayerId))
    .map(({ playerId, record: { hexId, resource }, quantity }, index) => {
      const row = offsets.get(hexId) ?? 0;
      offsets.set(hexId, row + 1);
      const slot = row - (counts.get(hexId)! - 1) / 2;
      return {
        id: `flight-${revision}-${hexId}-${resource}-${playerId}`, hexId, resource, playerId, quantity,
        isViewer: playerId === viewerPlayerId,
        delayMs: baseDelayMs + Math.min(index, 3) * timings.staggerMs,
        holdMs: timings.resourceHoldMs,
        durationMs: timings.flightMs,
        hoverOffsetX: slot * spacing, hoverOffsetY: -18,
        curveOffsetPx: slot * 25,
      };
    });
}

/**
 * Pure diff between two authoritative PlayerView snapshots.
 * Reconnects, missing revisions and viewer changes establish a fresh baseline.
 */
export function diffGameSnapshots(
  prev: PlayerViewDto | null,
  next: PlayerViewDto,
): SnapshotDiffResult | null {
  if (!prev || next.viewerPlayerId !== prev.viewerPlayerId || next.revision !== prev.revision + 1) {
    return null;
  }

  const newEvents = next.events.filter((event) => event.revision === next.revision);

  const rolledNewDice =
    newEvents.some((e) => e.type === "DICE_ROLLED") && next.lastRoll !== null;

  const producedByRollOrSetup = newEvents.some(
    (e) =>
      e.type === "RESOURCES_PRODUCED" || e.type === "INITIAL_RESOURCES_GRANTED",
  );
  const productionRecords = producedByRollOrSetup ? next.lastProduction : [];

  const stoleByEvent = newEvents.some((e) => e.type === "RESOURCE_STOLEN");
  const stolenRecord =
    stoleByEvent &&
    next.lastSteal &&
    next.lastSteal.revision === next.revision
      ? next.lastSteal
      : null;

  const spentResources: Partial<Record<ResourceType, number>> = {};
  const gainedResourcesWithoutProduction: Partial<Record<ResourceType, number>> =
    {};

  // Compute expected viewer production gains + steal gains so arrivals aren't double-badged
  const viewerProduced: Partial<Record<ResourceType, number>> = {};
  for (const rec of productionRecords) {
    const qty = rec.payouts[next.viewerPlayerId];
    if (qty && qty > 0) {
      viewerProduced[rec.resource] = (viewerProduced[rec.resource] ?? 0) + qty;
    }
  }
  if (
    stolenRecord &&
    stolenRecord.thiefPlayerId === next.viewerPlayerId &&
    stolenRecord.resource
  ) {
    viewerProduced[stolenRecord.resource] =
      (viewerProduced[stolenRecord.resource] ?? 0) + 1;
  }

  for (const { key: res } of RESOURCES) {
    const delta =
      next.myResources[res] -
      prev.myResources[res] -
      (viewerProduced[res] ?? 0);
    if (delta < 0) {
      spentResources[res] = Math.abs(delta);
    } else if (delta > 0) {
      gainedResourcesWithoutProduction[res] = delta;
    }
  }

  const addedRoadEdgeIds: string[] = [];
  for (const edgeId of Object.keys(next.edgePieces)) {
    if (!prev.edgePieces[edgeId]) {
      addedRoadEdgeIds.push(edgeId);
    }
  }

  const addedSettlementVertexIds: string[] = [];
  const upgradedCityVertexIds: string[] = [];
  for (const [vertexId, piece] of Object.entries(next.vertexPieces)) {
    const prevPiece = prev.vertexPieces[vertexId];
    if (!prevPiece) {
      if (piece.kind === "settlement") {
        addedSettlementVertexIds.push(vertexId);
      } else {
        upgradedCityVertexIds.push(vertexId);
      }
    } else if (prevPiece.kind === "settlement" && piece.kind === "city") {
      upgradedCityVertexIds.push(vertexId);
    }
  }

  const robberMoved =
    prev.board.robberHexId !== null &&
    next.board.robberHexId !== null &&
    prev.board.robberHexId !== next.board.robberHexId
      ? {
          fromHexId: prev.board.robberHexId,
          toHexId: next.board.robberHexId,
        }
      : null;

  const prevCardIds = new Set(prev.myDevCards.map((c) => c.id));
  const viewerBoughtDevCard = next.myDevCards.some(
    (c) => !prevCardIds.has(c.id),
  );

  const devCardBuyerPlayerIds = newEvents
    .filter((e) => e.type === "DEV_CARD_BOUGHT" && e.playerId !== null)
    .map((e) => e.playerId!)
    .filter((id, idx, arr) => arr.indexOf(id) === idx);

  const prevPlayersById = new Map(prev.players.map((p) => [p.playerId, p]));
  const publicVpGains: Record<string, number> = {};
  for (const p of next.players) {
    const prevPlayer = prevPlayersById.get(p.playerId);
    if (prevPlayer && p.victoryPoints > prevPlayer.victoryPoints) {
      publicVpGains[p.playerId] = p.victoryPoints - prevPlayer.victoryPoints;
    }
  }

  const viewerPublicGain = publicVpGains[next.viewerPlayerId] ?? 0;
  const totalLocalVpDelta = Math.max(
    0,
    next.myTotalVictoryPoints - prev.myTotalVictoryPoints,
  );
  const localHiddenVpGain = Math.max(0, totalLocalVpDelta - viewerPublicGain);

  const awardGrants: AwardGrantDiff[] = [];
  const nextPlayersById = new Map(next.players.map((p) => [p.playerId, p]));

  if (
    next.longestRoadHolderId !== null &&
    next.longestRoadHolderId !== prev.longestRoadHolderId
  ) {
    const recipient = nextPlayersById.get(next.longestRoadHolderId);
    if (recipient) {
      awardGrants.push({
        kind: "road",
        recipientPlayerId: recipient.playerId,
        previousHolderId: prev.longestRoadHolderId,
        recipientName: recipient.name,
        recipientColor: asPlayerColor(recipient.color),
        count: next.longestRoadLength,
        isViewer: recipient.playerId === next.viewerPlayerId,
      });
    }
  }

  if (
    next.largestArmyHolderId !== null &&
    next.largestArmyHolderId !== prev.largestArmyHolderId
  ) {
    const recipient = nextPlayersById.get(next.largestArmyHolderId);
    if (recipient) {
      awardGrants.push({
        kind: "army",
        recipientPlayerId: recipient.playerId,
        previousHolderId: prev.largestArmyHolderId,
        recipientName: recipient.name,
        recipientColor: asPlayerColor(recipient.color),
        count: next.largestArmySize,
        isViewer: recipient.playerId === next.viewerPlayerId,
      });
    }
  }

  return {
    revision: next.revision,
    roll: rolledNewDice ? next.lastRoll : null,
    rolledNewDice,
    productionRecords,
    stolenRecord,
    spentResources,
    gainedResourcesWithoutProduction,
    addedRoadEdgeIds,
    addedSettlementVertexIds,
    upgradedCityVertexIds,
    robberMoved,
    viewerBoughtDevCard,
    devCardBuyerPlayerIds,
    publicVpGains,
    localHiddenVpGain,
    awardGrants,
  };
}
