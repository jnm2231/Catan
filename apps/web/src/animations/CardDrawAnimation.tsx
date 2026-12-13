import type { CardDrawAnimationItem } from "./animation-types.js";
import { cardMotion, useTravel } from "./travel.js";

function CardBack({ card }: { card: CardDrawAnimationItem }) {
  const ref = useTravel(card, cardMotion);
  // Every seat sees the same printed back. Only the buyer's hand knows its face.
  return (
    <div ref={ref} data-animation-card={card.id} className="flight-dev-card">
      <svg width="40" height="56" viewBox="0 0 40 56" fill="none" aria-hidden="true">
        <rect width="40" height="56" rx="3" fill="#fff6df"/>
        <rect x="3" y="3" width="34" height="50" fill="#13434a" stroke="#ad7625"/>
        <path d="M20 15 31 21.5V34.5L20 41 9 34.5V21.5Z" stroke="#e7b961"/>
        <path d="m20 11 2.5 14.5L33 28l-10.5 2.5L20 45l-2.5-14.5L7 28l10.5-2.5Z" fill="#fff6df"/>
        <circle cx="20" cy="28" r="3" fill="#e7b961"/>
      </svg>
    </div>
  );
}

export function CardDrawAnimation({ cards }: { cards: readonly CardDrawAnimationItem[] }) {
  return cards.map((card) => <CardBack key={card.id} card={card}/>);
}
