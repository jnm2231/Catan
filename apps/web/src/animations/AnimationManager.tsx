import { memo } from "react";
import { AwardGrantAnimation } from "./AwardGrantAnimation.js";
import { CardDrawAnimation } from "./CardDrawAnimation.js";
import { ResourceFlightAnimation } from "./ResourceFlightAnimation.js";
import type {
  ActiveAwardGrantAnimation,
  ActiveResourceFlight,
  CardDrawAnimationItem,
} from "./animation-types.js";

interface AnimationManagerProps {
  flights: readonly ActiveResourceFlight[];
  cardDraws: readonly CardDrawAnimationItem[];
  awardGrants: readonly ActiveAwardGrantAnimation[];
  onFlightArrive: (flight: ActiveResourceFlight) => void;
  onFlightDone: (flightId: string) => void;
  onCardDrawDone: (cardId: string) => void;
  onAwardArrive: (award: ActiveAwardGrantAnimation) => void;
  onAwardDone: (awardId: string) => void;
}

/**
 * Full-viewport non-blocking overlay layer hosting flying SVG->HTML tokens
 * (produced resources, drawn cards, and public awards). Mounts nothing when idle.
 */
export const AnimationManager = memo(function AnimationManager({
  flights,
  cardDraws,
  awardGrants,
  onFlightArrive,
  onFlightDone,
  onCardDrawDone,
  onAwardArrive,
  onAwardDone,
}: AnimationManagerProps) {
  if (flights.length === 0 && cardDraws.length === 0 && awardGrants.length === 0) {
    return null;
  }

  return (
    <div
      className="animation-overlay-layer"
      data-testid="animation-overlay"
      aria-hidden="true"
    >
      <ResourceFlightAnimation
        flights={flights}
        onArrive={onFlightArrive}
        onDone={onFlightDone}
      />
      <CardDrawAnimation cards={cardDraws} onDone={onCardDrawDone} />
      <AwardGrantAnimation
        awards={awardGrants}
        onArrive={onAwardArrive}
        onDone={onAwardDone}
      />
    </div>
  );
});
