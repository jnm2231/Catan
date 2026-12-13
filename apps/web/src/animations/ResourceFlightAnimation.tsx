import { memo } from "react";
import { ResourceIcon } from "../components/icons/ResourceArt.js";
import type { ActiveResourceFlight } from "./animation-types.js";
import { resourceMotion, useTravel } from "./travel.js";

function Resource({ flight }: { flight: ActiveResourceFlight }) {
  const ref = useTravel(flight, resourceMotion);
  return (
    <div ref={ref} data-animation-flight={flight.resource ?? "mystery"} className="flight-resource-token">
      {flight.resource ? <ResourceIcon kind={flight.resource} size={30}/> : <span>?</span>}
      {flight.quantity > 1 && <b>×{flight.quantity}</b>}
    </div>
  );
}

export const ResourceFlightAnimation = memo(function ResourceFlightAnimation({
  flights,
}: { flights: readonly ActiveResourceFlight[] }) {
  return flights.map((item) => <Resource key={item.id} flight={item}/>);
});
