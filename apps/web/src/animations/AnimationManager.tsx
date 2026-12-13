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
}

export const AnimationManager = memo(function AnimationManager({
  flights, cardDraws, awardGrants,
}: AnimationManagerProps) {
  if (!flights.length && !cardDraws.length && !awardGrants.length) return null;
  return (
    <div className="animation-overlay-layer" data-testid="animation-overlay" aria-hidden="true">
      <ResourceFlightAnimation flights={flights}/>
      <CardDrawAnimation cards={cardDraws}/>
      <AwardGrantAnimation awards={awardGrants}/>
    </div>
  );
});
