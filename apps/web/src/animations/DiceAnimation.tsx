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
  useEffect(() => {
    if (!diceAnim) return;
    const ticks = [.1, .23, .38, .56, .78].map((fraction, i) =>
      window.setTimeout(() => setStep(i + 1), diceAnim.durationMs * fraction));
    return () => ticks.forEach((id) => window.clearTimeout(id));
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

  const isRolling = Boolean(diceAnim);
  const a = isRolling ? CYCLE_SEQUENCE_1[step] ?? 2 : lastRoll.die1;
  const b = isRolling ? CYCLE_SEQUENCE_2[step] ?? 6 : lastRoll.die2;

  return (
    <span className={"dice-readout" + (isRolling ? " is-rolling" : "")}
      data-testid="dice-readout" data-dice-animating={isRolling}>
      <span className="sr-only">{isRolling ? "Tirando" : lastRoll.die1 + " + " + lastRoll.die2}</span>
      <span className="die-anim-slot die-slot-a"><PipDieFace value={a} hideSrText/></span>
      <span className="die-anim-slot die-slot-b"><PipDieFace value={b} hideSrText/></span>
      <span className="dice-equals">=</span>
      <span className={`dice-total-box${lastRoll.total === 7 ? " is-seven" : ""}${isRolling ? " is-concealed" : ""}`}>
        {isRolling ? "—" : lastRoll.total}
      </span>
    </span>
  );
}
