import type { SpendBadgeItem } from "./animation-types.js";

interface CounterAnimationProps {
  value: number;
  pulseKey?: number;
  badges?: readonly SpendBadgeItem[];
}

/**
 * Displays a resource counter with pop animation on change and transient +N/-N badges.
 * Preserves `.resource-qty` plain numeric textContent for DOM queries and E2E selectors.
 */
export function CounterAnimation({
  value,
  pulseKey = 0,
  badges = [],
}: CounterAnimationProps) {
  return (
    <span className="counter-anim-wrap">
      <span
        key={pulseKey}
        className={`resource-qty ${pulseKey > 0 ? "is-counter-pop" : ""}`}
      >
        {value}
      </span>
      {badges.map((badge) => (
        <span
          key={badge.id}
          aria-hidden="true"
          className={`counter-delta-badge ${badge.delta < 0 ? "is-spend" : "is-gain"}`}
        >
          {badge.delta > 0 ? `+${badge.delta}` : badge.delta}
        </span>
      ))}
    </span>
  );
}
