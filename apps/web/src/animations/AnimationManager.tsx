import { memo } from "react";
import { CardDrawAnimation } from "./CardDrawAnimation.js";
import { ResourceFlightAnimation } from "./ResourceFlightAnimation.js";
import type {
  ActiveResourceFlight,
  CardDrawAnimationItem,
} from "./animation-types.js";

interface AnimationManagerProps {
  flights: readonly ActiveResourceFlight[];
  cardDraws: readonly CardDrawAnimationItem[];
  onFlightArrive: (flight: ActiveResourceFlight) => void;
  onFlightDone: (flightId: string) => void;
  onCardDrawDone: (cardId: string) => void;
}

/**
 * Full-viewport non-blocking overlay layer hosting flying SVG->HTML tokens
 * (produced resources and drawn cards). Mounts nothing when idle.
 */
export const AnimationManager = memo(function AnimationManager({
  flights,
  cardDraws,
  onFlightArrive,
  onFlightDone,
  onCardDrawDone,
}: AnimationManagerProps) {
  if (flights.length === 0 && cardDraws.length === 0) {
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
    </div>
  );
});
