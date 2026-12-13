import { useLayoutEffect, useRef } from "react";
import { systemPrefersStillness, type AnimationMode } from "./animation-prefs.js";

function positionsOf(parent: HTMLElement) {
  return new Map(Array.from(parent.querySelectorAll<HTMLElement>("[data-flow]"),
    (node) => [node, node.offsetTop] as const));
}

/**
 * For lists that cannot reserve their full height. Measure only on structural
 * changes, not on animation frames. The browser owns the actual translation.
 */
export function useLayoutMotion<T extends HTMLElement>(structure: string, mode: AnimationMode) {
  const ref = useRef<T>(null);
  const previous = useRef<Map<HTMLElement, number> | null>(null);
  const running = useRef(new Map<HTMLElement, Animation>());
  const scroll = useRef(0);

  useLayoutEffect(() => {
    const parent = ref.current!;
    const active = running.current;
    function rememberScroll() {
      scroll.current = parent.scrollTop;
    }
    function stop() {
      for (const animation of active.values()) animation.cancel();
      active.clear();
    }
    function reset() {
      stop();
      previous.current = positionsOf(parent);
      rememberScroll();
    }
    parent.addEventListener("scroll", rememberScroll, { passive: true });
    window.addEventListener("resize", reset);
    return () => {
      parent.removeEventListener("scroll", rememberScroll);
      window.removeEventListener("resize", reset);
      stop();
      previous.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const parent = ref.current!;
    const old = previous.current;
    const active = running.current;
    const positions = positionsOf(parent);
    previous.current = positions;
    const animate = mode === "full" && !systemPrefersStillness() && typeof parent.animate === "function";
    for (const [node, animation] of active) {
      if (!animate || !positions.has(node)) {
        animation.cancel();
        active.delete(node);
      }
    }
    if (!old) {
      scroll.current = parent.scrollTop;
      return;
    }

    // In a narrow scrolling room the roster can grow above the focused select.
    // Compensate its movement before paint, including when removing seats.
    const before = scroll.current;
    const anchor = document.activeElement?.closest<HTMLElement>("[data-flow]");
    if (anchor && positions.has(anchor) && old.has(anchor)) {
      const change = positions.get(anchor)! - old.get(anchor)!;
      if (change) parent.scrollTop = before + change;
    }
    scroll.current = parent.scrollTop;
    if (!animate) return;
    const scrolled = scroll.current - before;
    for (const [node, top] of positions) {
      const prior = old.get(node);
      if (prior === undefined) continue;
      let delta = prior - top + scrolled;
      if (Math.abs(delta) < 1) continue;
      const interrupted = active.get(node);
      if (interrupted) {
        const transform = getComputedStyle(node).transform;
        if (transform !== "none") delta += new DOMMatrixReadOnly(transform).m42;
        interrupted.cancel();
        active.delete(node);
        if (Math.abs(delta) < 1) continue;
      }
      const effect = node.animate([{ transform: `translateY(${delta}px)` }, { transform: "none" }],
        { duration: 180, easing: "cubic-bezier(.16,.8,.28,1)" });
      active.set(node, effect);
      effect.onfinish = () => { if (active.get(node) === effect) active.delete(node); };
    }
  }, [structure, mode]);

  return ref;
}
