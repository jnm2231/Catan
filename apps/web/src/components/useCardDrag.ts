import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { DevCardTypeDto } from "@catan/protocol";
import type { DevCardStack } from "../lib/dev-card-stacks.js";

export interface DraggedDevCardState {
  kind: DevCardTypeDto;
  title: string;
  isOverBoard: boolean;
}

interface Drag {
  stack: DevCardStack;
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
  over: boolean;
  frame: number;
}

type Pointer = ReactPointerEvent<HTMLButtonElement>;

/** Only the start, crossing a boundary and the end affect React. Motion stays on the ghost. */
export function useCardDrag(
  zone: RefObject<HTMLDivElement | null>,
  report: (drag: DraggedDevCardState | null) => void,
  drop: (stack: DevCardStack) => void,
) {
  const ghost = useRef<HTMLDivElement>(null);
  const current = useRef<Drag | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    function stop() {
      if (!current.current) return;
      cancelAnimationFrame(current.current.frame);
      current.current = null;
      report(null);
    }
    function cancel(event: KeyboardEvent) {
      if (event.key === "Escape") stop();
    }
    window.addEventListener("keydown", cancel);
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("keydown", cancel);
      window.removeEventListener("blur", stop);
      stop();
    };
  }, [report]);

  function overBoard(x: number, y: number) {
    const target = document.elementFromPoint(x, y);
    return Boolean(target && zone.current?.contains(target));
  }

  function start(event: Pointer, stack: DevCardStack, enabled: boolean) {
    suppressClick.current = false;
    if (!enabled || event.button !== 0 || !event.isPrimary || event.pointerType !== "mouse") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    current.current = {
      stack, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      moved: false, over: false, frame: 0,
    };
  }

  function move({ clientX: x, clientY: y, pointerId }: Pointer) {
    const drag = current.current;
    if (!drag || drag.pointerId !== pointerId) return;
    if (!drag.moved && Math.hypot(x - drag.startX, y - drag.startY) < 8) return;
    suppressClick.current = true;
    cancelAnimationFrame(drag.frame);
    drag.frame = requestAnimationFrame(() => {
      const over = overBoard(x, y);
      if (!drag.moved || over !== drag.over) {
        report({ kind: drag.stack.kind, title: drag.stack.meta.title, isOverBoard: over });
        drag.moved = true;
        drag.over = over;
      }
      if (ghost.current) ghost.current.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(-5deg)`;
    });
  }

  function end(event: Pointer) {
    const drag = current.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    cancelAnimationFrame(drag.frame);
    current.current = null;
    report(null);
    if (event.type === "pointerup" && suppressClick.current && overBoard(event.clientX, event.clientY)) drop(drag.stack);
  }

  return { ghost, suppressClick, start, move, end };
}
