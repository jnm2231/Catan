import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { BotPace, PlayerViewDto } from "@catan/protocol";
import { getAnimationTimings, type AnimationMode } from "../lib/animation-prefs.js";
import {
  playAwardSound, playBuildSound, playCardDrawSound, playDiceSound, playResourceTickSound,
  playRobberSound, playTradeSound, playTurnSound, playVictorySound,
} from "../lib/sound.js";
import type { HexScreenBridge, ScreenPoint, SnapshotDiffResult } from "./animation-types.js";
import { diffGameSnapshots } from "./animation-utils.js";
import { currentFrame, planPresentation, type Anchors, type Presentation } from "./presentation.js";

export type AnimationManagerResult = ReturnType<typeof currentFrame>;

function center(selector: string): ScreenPoint | null {
  const box = document.querySelector(selector)?.getBoundingClientRect();
  if (!box?.width || !box.height) return null;
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

function measure(bridge: HexScreenBridge | null): Anchors {
  const control = (id: string) => center('[data-testid="' + CSS.escape(id) + '"]');
  return {
    control,
    seat: (id) => center('[data-player-id="' + CSS.escape(id) + '"]'),
    inventory: (key) => control("my-resource-" + key),
    hex: (id) => bridge?.hexToScreen(id) ?? null,
    boardBounds: () => {
      const frame = document.querySelector(".board-fit")?.getBoundingClientRect();
      if (!frame?.width || !frame.height) return null;
      const diameter = Math.min(40, Math.max(27, Math.min(innerWidth, innerHeight) * .052));
      return { left: frame.left, top: frame.top, right: frame.right, bottom: frame.bottom, spacing: diameter + 8 };
    },
    stage: () => center(".board-fit") ?? { x: innerWidth / 2, y: innerHeight / 2 },
  };
}

function playCue(view: PlayerViewDto, diff: SnapshotDiffResult, diceMs: number) {
  const last = view.events.at(-1);
  if (view.phase === "FINISHED") playVictorySound();
  else if (diff.awardGrants.length) playAwardSound();
  else if (diff.rolledNewDice) playDiceSound(diceMs);
  else if (diff.addedRoadEdgeIds.length || diff.addedSettlementVertexIds.length || diff.upgradedCityVertexIds.length) {
    playBuildSound();
  } else if (diff.robberMoved) playRobberSound();
  else if (diff.devCardBuyerPlayerIds.length) playCardDrawSound();
  else if (last?.revision === view.revision) {
    if (last.type === "TRADE_COMPLETED") playTradeSound();
    if (last.type === "TURN_ENDED") playTurnSound();
  }
}

export function useAnimationManager(
  view: PlayerViewDto,
  mode: AnimationMode,
  bridge: RefObject<HexScreenBridge | null>,
  pace: BotPace,
  online: boolean,
  sound: boolean,
  scale: string,
) {
  const baseline = useRef({ view, mode, pace, online, scale });
  const soundOn = useRef(sound);
  const [plan, present] = useState<Presentation | null>(null);
  const [elapsed, setElapsed] = useState(0);

  // A presence-only snapshot need not restart or interrupt an effect in progress.
  useLayoutEffect(() => {
    soundOn.current = sound;
    const prev = baseline.current;
    baseline.current = { view, mode, pace, online, scale };
    if (!online || !prev.online || document.hidden || mode !== prev.mode || pace !== prev.pace ||
      prev.scale !== scale || prev.view.viewerPlayerId !== view.viewerPlayerId) {
      present(null);
      return;
    }
    if (view.revision === prev.view.revision) return;
    const diff = diffGameSnapshots(prev.view, view);
    const fallback = mode === "full" && typeof Element.prototype.animate !== "function";
    const timing = getAnimationTimings(fallback ? "reduced" : mode, pace);
    setElapsed(0);
    present(diff ? planPresentation(view, diff, timing, measure(bridge.current)) : null);
    if (diff && sound) playCue(view, diff, timing.diceMs);
  }, [view, mode, bridge, pace, online, sound, scale]);

  // A bounded set of deadlines drives the labels. The compositor owns the motion
  // between them. Never retain timers or screen positions across revisions.
  useLayoutEffect(() => {
    if (!plan) return;
    const cancel = () => present(null);
    const hide = () => { if (document.hidden) cancel(); };
    const deadlines = new Set([plan.reveal, plan.delivered, plan.awarded, plan.end]);
    const timers = [...deadlines].filter((ms) => ms > 0).map((ms) => window.setTimeout(() => {
      if (ms === plan.end) cancel();
      else setElapsed(ms);
      if (ms === plan.delivered && soundOn.current && !document.hidden) playResourceTickSound();
    }, ms));
    window.addEventListener("resize", cancel);
    document.addEventListener("visibilitychange", hide);
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener("resize", cancel);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [plan]);

  return currentFrame(view, plan, elapsed);
}
