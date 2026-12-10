import type { ResourceType } from "@catan/engine";
import type {
  PlayerColor,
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

function asPlayerColor(value: string): PlayerColor {
  switch (value) {
    case "terracotta":
    case "navy":
    case "gold":
    case "forest":
    case "plum":
    case "teal":
      return value;
    default:
      return "terracotta";
  }
}

const RESOURCES: readonly ResourceType[] = [
  "lumber",
  "brick",
  "wool",
  "grain",
  "ore",
];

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

/**
 * Expands authoritative per-hex production records into individual flying icon units.
 * Settlement = 1 unit, City = 2 staggered units, 0 units if payouts are empty.
 */
export function buildResourceFlightPlans(
  revision: number,
  production: readonly ProductionRecordDto[],
  viewerPlayerId: string,
  timings: AnimationTimings,
  baseDelayMs = 0,
): readonly PlannedFlightUnit[] {
  if (timings.mode === "off" || timings.flightMs <= 0 || production.length === 0) {
    return [];
  }

  const plans: PlannedFlightUnit[] = [];
  const curvePattern = [-18, 16, -28, 26, 0];
  let hexIndex = 0;

  for (const record of production) {
    const entries = Object.entries(record.payouts);
    if (entries.length === 0) {
      continue;
    }

    const hexDelay = baseDelayMs + hexIndex * timings.staggerHexMs;
    hexIndex += 1;

    // Sort viewer first so local hand flights feel crisp alongside opponents
    entries.sort(([idA], [idB]) => {
      if (idA === viewerPlayerId) return -1;
      if (idB === viewerPlayerId) return 1;
      return idA.localeCompare(idB);
    });

    const totalInHex = entries.reduce(
      (sum, [, qty]) => sum + Math.max(0, Math.floor(qty)),
      0,
    );
    let hexUnitIndex = 0;

    for (const [playerId, qty] of entries) {
      const count = Math.max(0, Math.floor(qty));
      for (let i = 0; i < count; i += 1) {
        const patternIdx = (plans.length + i) % curvePattern.length;
        const curveOffsetPx = curvePattern[patternIdx] ?? 0;
        const hoverOffsetX =
          totalInHex > 1
            ? Math.round((hexUnitIndex - (totalInHex - 1) / 2) * 26)
            : 0;
        hexUnitIndex += 1;
        plans.push({
          id: `flight-${revision}-${record.hexId}-${playerId}-${i}`,
          hexId: record.hexId,
          resource: record.resource,
          playerId,
          isViewer: playerId === viewerPlayerId,
          delayMs: hexDelay + i * timings.staggerUnitMs,
          holdMs: timings.resourceHoldMs,
          durationMs: timings.flightMs,
          hoverOffsetX,
          hoverOffsetY: -16,
          curveOffsetPx,
        });
      }
    }
  }

  return plans;
}

/**
 * Pure diff between two authoritative PlayerView snapshots.
 * Returns null if `prev` is null (initial mount/reconnect -> no replay)
 * or if `next.revision <= prev.revision` (duplicate or stale snapshot).
 */
export function diffGameSnapshots(
  prev: PlayerViewDto | null,
  next: PlayerViewDto,
): SnapshotDiffResult | null {
  if (!prev || next.revision <= prev.revision) {
    return null;
  }

  const prevEventIds = new Set(prev.events.map((e) => e.id));
  const newEvents = next.events.filter((e) => !prevEventIds.has(e.id));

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

  for (const res of RESOURCES) {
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
