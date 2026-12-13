import { useRef, type MouseEvent } from "react";

export const ROLL_GUARD_MS = 400;
interface Tap { clientX: number; clientY: number; timeStamp: number; detail: number }

export function repeatsRoll(roll: Tap | null, click: Tap): boolean {
  if (!roll || !click.detail || !roll.detail) return false;
  const elapsed = click.timeStamp - roll.timeStamp;
  return elapsed >= 0 && elapsed < ROLL_GUARD_MS &&
    Math.hypot(click.clientX - roll.clientX, click.clientY - roll.clientY) <= 22;
}

/** A server response can put a different control (even a native dialog) under a second tap. */
export function useRollGuard() {
  const last = useRef<Tap | null>(null);
  return (event: MouseEvent<HTMLElement>) => {
    if (repeatsRoll(last.current, event)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const { clientX, clientY, timeStamp, detail } = event;
    last.current = event.target instanceof Element && event.target.closest("[data-roll-trigger]")
      ? { clientX, clientY, timeStamp, detail } : null;
  };
}
