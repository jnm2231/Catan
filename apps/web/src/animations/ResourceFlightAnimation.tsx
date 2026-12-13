import { memo, type CSSProperties } from "react";
import { PlayerColorSymbol } from "../components/PlayerColorSymbol.js";
import { PLAYER_COLOR_META } from "../lib/player-colors.js";
import { ResourceIcon } from "../components/icons/ResourceArt.js";
import type { ActiveResourceFlight } from "./animation-types.js";
import { resourceMotion, useTravel } from "./travel.js";

function Resource({ flight }: { flight: ActiveResourceFlight }) {
  const ref = useTravel(flight, resourceMotion);
  const recipient = PLAYER_COLOR_META[flight.recipientColor];
  return (
    <div ref={ref} data-animation-flight={flight.resource ?? "mystery"} className="flight-resource-token"
      data-recipient={flight.playerId} data-origin={flight.hexId || "steal"}
      style={{ "--recipient": recipient.hex } as CSSProperties}>
      {flight.resource ? <ResourceIcon kind={flight.resource} size={30}/> : <span>?</span>}
      <span className="token-owner"><PlayerColorSymbol color={flight.recipientColor} size={16}/></span>
      {flight.quantity > 1 && <b>×{flight.quantity}</b>}
    </div>
  );
}

export const ResourceFlightAnimation = memo(function ResourceFlightAnimation({
  flights,
}: { flights: readonly ActiveResourceFlight[] }) {
  return flights.map((item) => <Resource key={item.id} flight={item}/>);
});
