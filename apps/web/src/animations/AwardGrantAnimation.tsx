import { AWARD_TITLES, AwardArtwork } from "../components/BoardAwardCards.js";
import { PlayerColorSymbol } from "../components/PlayerColorSymbol.js";
import type { ActiveAwardGrantAnimation } from "./animation-types.js";
import { awardMotion, useTravel } from "./travel.js";

export function formatAwardAnnouncement(
  item: Pick<
    ActiveAwardGrantAnimation,
    "kind" | "isViewer" | "recipientName" | "previousHolderId"
  >,
): string {
  const title = AWARD_TITLES[item.kind];
  const stolen = item.previousHolderId !== null;
  if (item.isViewer) {
    return stolen ? `¡Arrebatas ${title}!` : `¡Obtienes ${title}!`;
  }
  return stolen
    ? `${item.recipientName} arrebata ${title}`
    : `${item.recipientName} obtiene ${title}`;
}

function Award({ item }: { item: ActiveAwardGrantAnimation }) {
  const ref = useTravel(item, awardMotion);
  return (
    <div ref={ref} data-animation-award={item.id} data-award-kind={item.kind} className="award-flight-root">
      <AwardArtwork kind={item.kind}/>
      <div>
        <strong>{formatAwardAnnouncement(item)}</strong>
        <span><PlayerColorSymbol color={item.recipientColor} size={14}/>
          {item.count} {item.kind === "road" ? "tramos" : "caballeros"} · +2 PV
        </span>
      </div>
    </div>
  );
}

export function AwardGrantAnimation({ awards }: { awards: readonly ActiveAwardGrantAnimation[] }) {
  return awards.map((item) => <Award key={item.id} item={item}/>);
}
