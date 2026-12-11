import { useEffect, useState } from "react";
import type { DiceRollRecordDto } from "@catan/protocol";
import { PipDieFace } from "../components/icons/GameIcons.js";
import type { DiceAnimationState } from "./animation-types.js";

interface DiceAnimationProps {
  lastRoll: DiceRollRecordDto | null;
  diceAnim: DiceAnimationState | null;
}

const CYCLE_SEQUENCE_1 = [2, 5, 1, 6, 3, 4] as const;
const CYCLE_SEQUENCE_2 = [6, 3, 4, 2, 5, 1] as const;

export function DiceAnimation({ lastRoll, diceAnim }: DiceAnimationProps) {
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<"idle" | "rolling" | "settled">("idle");

  useEffect(() => {
    if (!diceAnim || diceAnim.durationMs <= 0) {
      setPhase("idle");
      return;
    }

    setStep(0);
    setPhase("rolling");

    const timers: number[] = [];
    const settleAt = Math.round(diceAnim.durationMs * 0.72);
    const frameTimes = [0, 75, 155, 245, 345, 455].filter(
      (ms) => ms < settleAt,
    );

    frameTimes.forEach((ms, idx) => {
      if (ms === 0) return;
      timers.push(
        window.setTimeout(() => {
          setStep(idx);
        }, ms),
      );
    });

    timers.push(
      window.setTimeout(() => {
        setPhase("settled");
      }, settleAt),
    );

    timers.push(
      window.setTimeout(() => {
        setPhase("idle");
      }, diceAnim.durationMs),
    );

    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
    };
  }, [diceAnim]);

  if (!lastRoll) {
    return (
      <span
        className="dice-readout is-unrolled"
        data-testid="dice-readout"
        data-dice-animating="false"
      >
        <span className="die-anim-slot">
          <PipDieFace value={1} muted hideSrText />
        </span>
        <span className="die-anim-slot">
          <PipDieFace value={1} muted hideSrText />
        </span>
        <span className="dice-equals dice-equals-unrolled" aria-hidden="true" />
        <span className="dice-total-box is-unrolled">—</span>
      </span>
    );
  }

  const isRolling = phase === "rolling" && diceAnim !== null;
  const isSettled = phase === "settled" && diceAnim !== null;
  const displayDie1 = isRolling
    ? (CYCLE_SEQUENCE_1[step % CYCLE_SEQUENCE_1.length] ?? lastRoll.die1)
    : lastRoll.die1;
  const displayDie2 = isRolling
    ? (CYCLE_SEQUENCE_2[step % CYCLE_SEQUENCE_2.length] ?? lastRoll.die2)
    : lastRoll.die2;

  return (
    <span
      className={`dice-readout ${isRolling ? "is-rolling" : ""} ${
        isSettled ? "is-settled" : ""
      }`}
      data-testid="dice-readout"
      data-dice-animating={isRolling ? "true" : "false"}
    >
      <span className="sr-only">
        {lastRoll.die1}
        {lastRoll.die2}
      </span>

      <span className="die-anim-slot die-slot-a">
        <PipDieFace value={displayDie1} hideSrText />
      </span>
      <span className="die-anim-slot die-slot-b">
        <PipDieFace value={displayDie2} hideSrText />
      </span>

      <span className="dice-equals">=</span>

      <span
        className={`dice-total-box ${
          lastRoll.total === 7 ? "is-seven" : ""
        } ${isRolling ? "is-concealed" : ""} ${isSettled ? "is-pop" : ""}`}
      >
        {lastRoll.total}
      </span>
    </span>
  );
}
