import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ResourceType } from "@catan/engine";
import type { PlayerViewDto, ResourceHandDto } from "@catan/protocol";
import type { AwardKind } from "../components/BoardAwardCards.js";
import {
  type AnimationMode,
  getAnimationTimings,
} from "../lib/animation-prefs.js";
import {
  playAwardSound,
  playBuildSound,
  playCardDrawSound,
  playDiceSound,
  playResourceTickSound,
  playRobberSound,
  playTradeSound,
  playTurnSound,
  playVictorySound,
} from "../lib/sound.js";
import type {
  ActiveAwardGrantAnimation,
  ActiveResourceFlight,
  CardDrawAnimationItem,
  DiceAnimationState,
  HexScreenBridge,
  PlacedPiecesAnimState,
  RobberGlideState,
  ScreenPoint,
  SpendBadgeItem,
  VpPopupItem,
} from "./animation-types.js";
import {
  buildResourceFlightPlans,
  diffGameSnapshots,
} from "./animation-utils.js";

const RESOURCES: readonly ResourceType[] = [
  "lumber",
  "brick",
  "wool",
  "grain",
  "ore",
];

function getElementCenter(selector: string): ScreenPoint | null {
  if (typeof document === "undefined") {
    return null;
  }
  const el = document.querySelector(selector);
  if (!el) {
    return null;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export interface AnimationManagerResult {
  readonly diceAnim: DiceAnimationState | null;
  readonly highlightedNumber: number | null;
  readonly flights: readonly ActiveResourceFlight[];
  readonly cardDraws: readonly CardDrawAnimationItem[];
  readonly robberAnim: RobberGlideState | null;
  readonly placedPieces: PlacedPiecesAnimState | null;
  readonly resourcePulses: Readonly<Partial<Record<ResourceType, number>>>;
  readonly spendBadges: readonly SpendBadgeItem[];
  readonly playerCardPulses: Readonly<Record<string, number>>;
  readonly vpPopups: readonly VpPopupItem[];
  readonly awardGrants: readonly ActiveAwardGrantAnimation[];
  readonly pendingAwardsByPlayer: Readonly<Record<string, ReadonlySet<AwardKind>>>;
  readonly recentlyLandedAwardsByPlayer: Readonly<
    Record<string, ReadonlySet<AwardKind>>
  >;
  readonly playerAwardPulses: Readonly<Record<string, number>>;
  readonly displayedResources: ResourceHandDto;
  readonly isAnimatingResources: boolean;
  readonly getDisplayedPlayerCardCount: (playerId: string, authoritative: number) => number;
  readonly onFlightArrive: (flight: ActiveResourceFlight) => void;
  readonly onFlightDone: (flightId: string) => void;
  readonly onCardDrawDone: (cardId: string) => void;
  readonly onAwardArrive: (award: ActiveAwardGrantAnimation) => void;
  readonly onAwardDone: (awardId: string) => void;
}

export function useAnimationManager(
  gameView: PlayerViewDto | null,
  mode: AnimationMode,
  hexBridgeRef: React.MutableRefObject<HexScreenBridge | null>,
): AnimationManagerResult {
  const prevViewRef = useRef<PlayerViewDto | null>(null);
  const lastRevisionRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);
  const seqRef = useRef(0);
  const lastTickAudioAtRef = useRef(0);

  const [diceAnim, setDiceAnim] = useState<DiceAnimationState | null>(null);
  const [highlightedNumber, setHighlightedNumber] = useState<number | null>(
    null,
  );
  const [flights, setFlights] = useState<readonly ActiveResourceFlight[]>([]);
  const [cardDraws, setCardDraws] = useState<readonly CardDrawAnimationItem[]>(
    [],
  );
  const [robberAnim, setRobberAnim] = useState<RobberGlideState | null>(null);
  const [placedPieces, setPlacedPieces] =
    useState<PlacedPiecesAnimState | null>(null);
  const [resourcePulses, setResourcePulses] = useState<
    Partial<Record<ResourceType, number>>
  >({});
  const [spendBadges, setSpendBadges] = useState<readonly SpendBadgeItem[]>([]);
  const [playerCardPulses, setPlayerCardPulses] = useState<
    Record<string, number>
  >({});
  const [vpPopups, setVpPopups] = useState<readonly VpPopupItem[]>([]);
  const [awardGrants, setAwardGrants] = useState<
    readonly ActiveAwardGrantAnimation[]
  >([]);
  const [pendingAwardsByPlayer, setPendingAwardsByPlayer] = useState<
    Record<string, ReadonlySet<AwardKind>>
  >({});
  const [recentlyLandedAwardsByPlayer, setRecentlyLandedAwardsByPlayer] =
    useState<Record<string, ReadonlySet<AwardKind>>>({});
  const [playerAwardPulses, setPlayerAwardPulses] = useState<
    Record<string, number>
  >({});

  const [pendingViewerDelta, setPendingViewerDelta] = useState<
    Partial<Record<ResourceType, number>>
  >({});
  const [pendingPlayerDelta, setPendingPlayerDelta] = useState<
    Record<string, number>
  >({});

  const clearScheduledTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const resetVisualOverlay = useCallback(
    (clearHighlightedNumber = false) => {
      clearScheduledTimers();
      setDiceAnim(null);
      setFlights([]);
      setCardDraws([]);
      setRobberAnim(null);
      setPlacedPieces(null);
      setSpendBadges([]);
      setVpPopups([]);
      setAwardGrants([]);
      setPendingAwardsByPlayer({});
      setRecentlyLandedAwardsByPlayer({});
      setPlayerAwardPulses({});
      setPendingViewerDelta({});
      setPendingPlayerDelta({});
      if (clearHighlightedNumber) {
        setHighlightedNumber(null);
      }
    },
    [clearScheduledTimers],
  );

  // Clear timers on unmount or if user switches animations off
  useEffect(() => {
    if (mode === "off") {
      resetVisualOverlay();
    }
    return () => {
      clearScheduledTimers();
    };
  }, [mode, resetVisualOverlay, clearScheduledTimers]);

  useEffect(() => {
    if (!gameView) {
      prevViewRef.current = null;
      lastRevisionRef.current = null;
      resetVisualOverlay(true);
      return;
    }

    const prevView = prevViewRef.current;
    const prevRev = lastRevisionRef.current;

    // Initial mount / reconnect: establish baseline without replaying animations
    if (!prevView || prevRev === null) {
      prevViewRef.current = gameView;
      lastRevisionRef.current = gameView.revision;
      if (
        gameView.lastRoll &&
        gameView.lastRoll.total !== 7 &&
        gameView.phase !== "SETUP_FORWARD" &&
        gameView.phase !== "SETUP_REVERSE" &&
        gameView.phase !== "FINISHED"
      ) {
        setHighlightedNumber(gameView.lastRoll.total);
      }
      return;
    }

    if (
      gameView.phase === "SETUP_FORWARD" ||
      gameView.phase === "SETUP_REVERSE" ||
      gameView.phase === "FINISHED"
    ) {
      setHighlightedNumber(null);
    }

    if (gameView.revision <= prevRev) {
      return;
    }

    const diff = diffGameSnapshots(prevView, gameView);
    prevViewRef.current = gameView;
    lastRevisionRef.current = gameView.revision;

    if (!diff) {
      return;
    }

    // Play concise audio cues regardless of animation mode (sound.ts checks isSoundEnabled())
    const latestEvent = gameView.events[gameView.events.length - 1];
    if (gameView.phase === "FINISHED") {
      playVictorySound();
    } else if (diff.awardGrants.length > 0) {
      playAwardSound();
    } else if (diff.rolledNewDice) {
      playDiceSound();
    } else if (
      diff.addedRoadEdgeIds.length > 0 ||
      diff.addedSettlementVertexIds.length > 0 ||
      diff.upgradedCityVertexIds.length > 0
    ) {
      playBuildSound();
    } else if (diff.robberMoved) {
      playRobberSound();
    } else if (diff.viewerBoughtDevCard || diff.devCardBuyerPlayerIds.length > 0) {
      playCardDrawSound();
    } else if (latestEvent?.type === "TRADE_COMPLETED") {
      playTradeSound();
    } else if (latestEvent?.type === "TURN_ENDED") {
      playTurnSound();
    }

    const timings = getAnimationTimings(mode);
    if (timings.mode === "off") {
      resetVisualOverlay();
      if (diff.rolledNewDice && diff.roll) {
        setHighlightedNumber(diff.roll.total === 7 ? null : diff.roll.total);
      }
      return;
    }

    // Flush any in-flight deltas from an earlier revision so counters never fall out of sync
    setPendingViewerDelta({});
    setPendingPlayerDelta({});

    const nextSeq = () => {
      seqRef.current += 1;
      return seqRef.current;
    };

    // 1. Clear previous highlighted number smoothly as dice tumble, then highlight new roll
    if (diff.rolledNewDice && diff.roll) {
      setHighlightedNumber(null);
      const diceKey = nextSeq();
      setDiceAnim({
        key: diceKey,
        die1: diff.roll.die1,
        die2: diff.roll.die2,
        total: diff.roll.total,
        durationMs: timings.diceMs,
      });
      scheduleTimer(() => {
        setDiceAnim((curr) => (curr?.key === diceKey ? null : curr));
      }, timings.diceMs);
    }

    // 2. Highlight rolled number persistently once dice settle & queue resource flights
    const afterDiceDelay = diff.rolledNewDice ? timings.diceMs : 0;

    if (diff.rolledNewDice && diff.roll && diff.roll.total !== 7) {
      const rolledNum = diff.roll.total;
      scheduleTimer(() => {
        setHighlightedNumber(rolledNum);
      }, afterDiceDelay);
    }

    const flightPlans = buildResourceFlightPlans(
      diff.revision,
      diff.productionRecords,
      gameView.viewerPlayerId,
      timings,
      0,
    );

    if (flightPlans.length > 0) {
      // Hold back visual increments until each flying resource icon reaches its target
      const viewerHold: Partial<Record<ResourceType, number>> = {};
      const playerHold: Record<string, number> = {};
      for (const plan of flightPlans) {
        if (plan.isViewer && plan.resource) {
          viewerHold[plan.resource] = (viewerHold[plan.resource] ?? 0) - 1;
        } else {
          playerHold[plan.playerId] = (playerHold[plan.playerId] ?? 0) - 1;
        }
      }
      setPendingViewerDelta(viewerHold);
      setPendingPlayerDelta(playerHold);

      const launchFlights = () => {
        const now = performance.now();
        const launched: ActiveResourceFlight[] = [];
        const fallbackViewerAdjust: Partial<Record<ResourceType, number>> = {};
        const fallbackPlayerAdjust: Record<string, number> = {};

        for (const plan of flightPlans) {
          const startPoint =
            hexBridgeRef.current?.hexToScreen(plan.hexId) ?? null;
          const targetSelector = plan.isViewer
            ? `[data-testid="my-resource-${plan.resource}"]`
            : `[data-player-id="${plan.playerId}"]`;
          const endPoint = getElementCenter(targetSelector);

          if (!startPoint || !endPoint) {
            if (plan.isViewer && plan.resource) {
              fallbackViewerAdjust[plan.resource] =
                (fallbackViewerAdjust[plan.resource] ?? 0) + 1;
            } else {
              fallbackPlayerAdjust[plan.playerId] =
                (fallbackPlayerAdjust[plan.playerId] ?? 0) + 1;
            }
            continue;
          }

          launched.push({
            ...plan,
            startPoint,
            endPoint,
            startedAt: now,
          });
        }

        // Release any flights whose DOM coordinates were unavailable
        if (Object.keys(fallbackViewerAdjust).length > 0) {
          setPendingViewerDelta((prev) => {
            const next = { ...prev };
            for (const [res, add] of Object.entries(fallbackViewerAdjust)) {
              const r = res as ResourceType;
              const sum = (next[r] ?? 0) + (add ?? 0);
              if (sum >= 0) delete next[r];
              else next[r] = sum;
            }
            return next;
          });
        }
        if (Object.keys(fallbackPlayerAdjust).length > 0) {
          setPendingPlayerDelta((prev) => {
            const next = { ...prev };
            for (const [pId, add] of Object.entries(fallbackPlayerAdjust)) {
              const sum = (next[pId] ?? 0) + add;
              if (sum >= 0) delete next[pId];
              else next[pId] = sum;
            }
            return next;
          });
        }

        if (launched.length > 0) {
          setFlights((prev) => [...prev, ...launched]);
        }
      };

      const setupFlightDelay =
        afterDiceDelay > 0
          ? afterDiceDelay
          : timings.mode === "reduced"
            ? 90
            : 180;

      if (setupFlightDelay > 0) {
        scheduleTimer(launchFlights, setupFlightDelay);
      } else {
        launchFlights();
      }
    }

    // 2b. Robber steal flight (victim top banner -> thief resource bar or top banner)
    if (diff.stolenRecord && timings.flightMs > 0) {
      const stolen = diff.stolenRecord;
      const isViewerThief =
        stolen.thiefPlayerId === gameView.viewerPlayerId &&
        stolen.resource !== null;
      const startPoint = getElementCenter(
        `[data-player-id="${stolen.victimPlayerId}"]`,
      );
      const endPoint = isViewerThief
        ? getElementCenter(`[data-testid="my-resource-${stolen.resource}"]`)
        : getElementCenter(`[data-player-id="${stolen.thiefPlayerId}"]`);

      if (startPoint && endPoint) {
        if (isViewerThief && stolen.resource) {
          const stolenRes = stolen.resource;
          setPendingViewerDelta((prev) => ({
            ...prev,
            [stolenRes]: (prev[stolenRes] ?? 0) - 1,
          }));
        } else if (!isViewerThief) {
          setPendingPlayerDelta((prev) => ({
            ...prev,
            [stolen.thiefPlayerId]: (prev[stolen.thiefPlayerId] ?? 0) - 1,
          }));
        }

        const stealFlight: ActiveResourceFlight = {
          id: `steal-${diff.revision}-${nextSeq()}`,
          hexId: "",
          resource: stolen.resource,
          playerId: stolen.thiefPlayerId,
          isViewer: isViewerThief,
          delayMs: 0,
          holdMs: timings.resourceHoldMs,
          durationMs: timings.flightMs,
          hoverOffsetX: 0,
          hoverOffsetY: 28,
          curveOffsetPx: 0,
          arcDownward: !isViewerThief,
          startPoint,
          endPoint,
          startedAt: performance.now(),
        };
        setFlights((prev) => [...prev, stealFlight]);
      }
    }

    // 3. Spend / direct gain feedback on resource counters
    const newSpendBadges: SpendBadgeItem[] = [];
    for (const res of RESOURCES) {
      const spent = diff.spentResources[res];
      if (spent && spent > 0) {
        newSpendBadges.push({
          id: `spend-${diff.revision}-${res}-${nextSeq()}`,
          resource: res,
          delta: -spent,
        });
        setResourcePulses((prev) => ({ ...prev, [res]: nextSeq() }));
      }
      const directGain = diff.gainedResourcesWithoutProduction[res];
      if (directGain && directGain > 0) {
        newSpendBadges.push({
          id: `gain-${diff.revision}-${res}-${nextSeq()}`,
          resource: res,
          delta: directGain,
        });
        setResourcePulses((prev) => ({ ...prev, [res]: nextSeq() }));
      }
    }
    if (newSpendBadges.length > 0) {
      setSpendBadges((prev) => [...prev, ...newSpendBadges]);
      const badgeIds = new Set(newSpendBadges.map((b) => b.id));
      scheduleTimer(() => {
        setSpendBadges((prev) => prev.filter((b) => !badgeIds.has(b.id)));
      }, 750);
    }

    // 4. Placed roads, settlements, cities
    if (
      diff.addedRoadEdgeIds.length > 0 ||
      diff.addedSettlementVertexIds.length > 0 ||
      diff.upgradedCityVertexIds.length > 0
    ) {
      const pieceKey = nextSeq();
      setPlacedPieces({
        key: pieceKey,
        roadEdgeIds: diff.addedRoadEdgeIds,
        settlementVertexIds: diff.addedSettlementVertexIds,
        cityVertexIds: diff.upgradedCityVertexIds,
        durationMs: timings.pieceMs,
      });
      scheduleTimer(() => {
        setPlacedPieces((curr) => (curr?.key === pieceKey ? null : curr));
      }, timings.pieceMs + 80);
    }

    // 5. Robber glide
    if (diff.robberMoved) {
      const robberKey = nextSeq();
      setRobberAnim({
        key: robberKey,
        fromHexId: diff.robberMoved.fromHexId,
        toHexId: diff.robberMoved.toHexId,
        durationMs: timings.robberMs,
      });
      scheduleTimer(() => {
        setRobberAnim((curr) => (curr?.key === robberKey ? null : curr));
      }, timings.robberMs + 40);
    }

    // 6. Development card draw flight (cost deck -> local hand) & opponent pulse
    if (diff.viewerBoughtDevCard) {
      const startPoint = getElementCenter('[data-testid="buy-dev-card-btn"]');
      const endPoint =
        getElementCenter('[data-testid="dev-cards-panel"]') ??
        getElementCenter('[data-testid="open-dev-cards-btn"]');
      if (startPoint && endPoint) {
        const cardId = `card-draw-${diff.revision}-${nextSeq()}`;
        setCardDraws((prev) => [
          ...prev,
          {
            id: cardId,
            startPoint,
            endPoint,
            durationMs: timings.cardDrawMs,
          },
        ]);
      }
    }
    for (const buyerId of diff.devCardBuyerPlayerIds) {
      if (buyerId !== gameView.viewerPlayerId) {
        setPlayerCardPulses((prev) => ({ ...prev, [buyerId]: nextSeq() }));
      }
    }

    // 7. Victory Point +PV floating indicators
    const newPopups: VpPopupItem[] = [];
    for (const [playerId, delta] of Object.entries(diff.publicVpGains)) {
      if (delta > 0) {
        newPopups.push({
          id: `vp-${diff.revision}-${playerId}-${nextSeq()}`,
          playerId,
          isLocalHidden: false,
          delta,
        });
      }
    }
    if (diff.localHiddenVpGain > 0) {
      newPopups.push({
        id: `vp-hidden-${diff.revision}-${nextSeq()}`,
        playerId: gameView.viewerPlayerId,
        isLocalHidden: true,
        delta: diff.localHiddenVpGain,
      });
    }
    if (newPopups.length > 0) {
      setVpPopups((prev) => [...prev, ...newPopups]);
      const popupIds = new Set(newPopups.map((p) => p.id));
      scheduleTimer(() => {
        setVpPopups((prev) => prev.filter((p) => !popupIds.has(p.id)));
      }, timings.vpPopupMs);
    }

    // 8. Public award grants (Gran Ruta / Gran Ejército) visible to all players
    if (diff.awardGrants.length > 0 && timings.awardFlightMs > 0) {
      const showcasePoint: ScreenPoint = {
        x: Math.round(window.innerWidth * 0.44),
        y: Math.round(window.innerHeight * 0.38),
      };
      const queuedAwards: ActiveAwardGrantAnimation[] = [];
      const pendingByPlayer: Record<string, AwardKind[]> = {};

      diff.awardGrants.forEach((grant, idx) => {
        const targetPoint =
          getElementCenter(
            `[data-testid="player-award-${grant.recipientPlayerId}-${grant.kind}"]`,
          ) ??
          getElementCenter(`[data-player-id="${grant.recipientPlayerId}"]`);

        if (!targetPoint) {
          return;
        }

        const originPoint = grant.previousHolderId
          ? getElementCenter(`[data-player-id="${grant.previousHolderId}"]`)
          : null;

        const list = pendingByPlayer[grant.recipientPlayerId] ?? [];
        list.push(grant.kind);
        pendingByPlayer[grant.recipientPlayerId] = list;

        queuedAwards.push({
          ...grant,
          id: `award-${diff.revision}-${grant.kind}-${nextSeq()}`,
          originPoint,
          showcasePoint,
          targetPoint,
          delayMs: idx * 320,
          enterMs: timings.awardEnterMs,
          holdMs: timings.awardHoldMs,
          flightMs: timings.awardFlightMs,
        });
      });

      if (Object.keys(pendingByPlayer).length > 0) {
        setPendingAwardsByPlayer((prev) => {
          const next = { ...prev };
          for (const [pId, kinds] of Object.entries(pendingByPlayer)) {
            const nextSet = new Set(next[pId]);
            for (const kind of kinds) {
              nextSet.add(kind);
            }
            next[pId] = nextSet;
          }
          return next;
        });
      }

      if (queuedAwards.length > 0) {
        setAwardGrants((prev) => [...prev, ...queuedAwards]);
      }
    }
  }, [gameView, mode, hexBridgeRef, resetVisualOverlay, scheduleTimer]);

  const onFlightArrive = useCallback((flight: ActiveResourceFlight) => {
    const now = performance.now();
    if (now - lastTickAudioAtRef.current > 55) {
      lastTickAudioAtRef.current = now;
      playResourceTickSound();
    }

    seqRef.current += 1;
    const pulseSeq = seqRef.current;

    if (flight.isViewer && flight.resource) {
      const arrivedRes = flight.resource;
      setPendingViewerDelta((prev) => {
        const next = { ...prev };
        const sum = (next[arrivedRes] ?? 0) + 1;
        if (sum >= 0) delete next[arrivedRes];
        else next[arrivedRes] = sum;
        return next;
      });
      setResourcePulses((prev) => ({ ...prev, [arrivedRes]: pulseSeq }));
      const arrivalBadgeId = `arrive-${flight.id}-${pulseSeq}`;
      setSpendBadges((prev) => [
        ...prev,
        { id: arrivalBadgeId, resource: arrivedRes, delta: 1 },
      ]);
      scheduleTimer(() => {
        setSpendBadges((prev) => prev.filter((b) => b.id !== arrivalBadgeId));
      }, 900);
    } else {
      setPendingPlayerDelta((prev) => {
        const next = { ...prev };
        const sum = (next[flight.playerId] ?? 0) + 1;
        if (sum >= 0) delete next[flight.playerId];
        else next[flight.playerId] = sum;
        return next;
      });
      setPlayerCardPulses((prev) => ({ ...prev, [flight.playerId]: pulseSeq }));
    }
  }, [scheduleTimer]);

  const onFlightDone = useCallback((flightId: string) => {
    setFlights((prev) => prev.filter((f) => f.id !== flightId));
  }, []);

  const onCardDrawDone = useCallback((cardId: string) => {
    setCardDraws((prev) => prev.filter((c) => c.id !== cardId));
  }, []);

  const onAwardArrive = useCallback(
    (grant: ActiveAwardGrantAnimation) => {
      const pId = grant.recipientPlayerId;
      setPendingAwardsByPlayer((prev) => {
        const currentSet = prev[pId];
        if (!currentSet?.has(grant.kind)) return prev;
        const nextSet = new Set(currentSet);
        nextSet.delete(grant.kind);
        const next = { ...prev };
        if (nextSet.size === 0) {
          delete next[pId];
        } else {
          next[pId] = nextSet;
        }
        return next;
      });
      setRecentlyLandedAwardsByPlayer((prev) => {
        const nextSet = new Set(prev[pId]);
        nextSet.add(grant.kind);
        return { ...prev, [pId]: nextSet };
      });
      scheduleTimer(() => {
        setRecentlyLandedAwardsByPlayer((prev) => {
          const currentSet = prev[pId];
          if (!currentSet?.has(grant.kind)) return prev;
          const nextSet = new Set(currentSet);
          nextSet.delete(grant.kind);
          const next = { ...prev };
          if (nextSet.size === 0) {
            delete next[pId];
          } else {
            next[pId] = nextSet;
          }
          return next;
        });
      }, 650);

      seqRef.current += 1;
      const pulseSeq = seqRef.current;
      setPlayerAwardPulses((prev) => ({
        ...prev,
        [pId]: pulseSeq,
      }));
      scheduleTimer(() => {
        setPlayerAwardPulses((prev) => {
          if (prev[pId] !== pulseSeq) return prev;
          const next = { ...prev };
          delete next[pId];
          return next;
        });
      }, 1250);
    },
    [scheduleTimer],
  );

  const onAwardDone = useCallback((awardId: string) => {
    setAwardGrants((prev) => prev.filter((a) => a.id !== awardId));
  }, []);

  const hasPendingHold = useMemo(
    () =>
      Object.values(pendingViewerDelta).some((v) => v !== undefined && v < 0) ||
      Object.values(pendingPlayerDelta).some((v) => v < 0),
    [pendingViewerDelta, pendingPlayerDelta],
  );

  // Guarantee convergence if no flights are active (e.g. flights finished before render)
  const isAnimatingResources = flights.length > 0 || hasPendingHold;

  const displayedResources: ResourceHandDto = useMemo(() => {
    if (!gameView) {
      return { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
    }
    return {
      lumber: Math.max(
        0,
        gameView.myResources.lumber + (pendingViewerDelta.lumber ?? 0),
      ),
      brick: Math.max(
        0,
        gameView.myResources.brick + (pendingViewerDelta.brick ?? 0),
      ),
      wool: Math.max(
        0,
        gameView.myResources.wool + (pendingViewerDelta.wool ?? 0),
      ),
      grain: Math.max(
        0,
        gameView.myResources.grain + (pendingViewerDelta.grain ?? 0),
      ),
      ore: Math.max(
        0,
        gameView.myResources.ore + (pendingViewerDelta.ore ?? 0),
      ),
    };
  }, [gameView, pendingViewerDelta]);

  const getDisplayedPlayerCardCount = useCallback(
    (playerId: string, authoritative: number) =>
      Math.max(0, authoritative + (pendingPlayerDelta[playerId] ?? 0)),
    [pendingPlayerDelta],
  );

  return {
    diceAnim,
    highlightedNumber,
    flights,
    cardDraws,
    robberAnim,
    placedPieces,
    resourcePulses,
    spendBadges,
    playerCardPulses,
    vpPopups,
    awardGrants,
    pendingAwardsByPlayer,
    recentlyLandedAwardsByPlayer,
    playerAwardPulses,
    displayedResources,
    isAnimatingResources,
    getDisplayedPlayerCardCount,
    onFlightArrive,
    onFlightDone,
    onCardDrawDone,
    onAwardArrive,
    onAwardDone,
  };
}
