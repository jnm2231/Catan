import { memo } from "react";
import { NUMBER_PIPS } from "@catan/engine";

export const TileHighlight = memo(function TileHighlight({ numberToken, isHighlighted, compact, blocked }: {
  numberToken: number;
  isHighlighted: boolean;
  compact: boolean;
  blocked: boolean;
}) {
  const color = numberToken === 6 || numberToken === 8 ? "#b03525" : "#14383c";
  const pips = NUMBER_PIPS[numberToken] ?? 0;
  return (
    <g transform={blocked ? "translate(0 21) scale(.74)" : compact ? "scale(1.09)" : undefined}>
      <g className={`number-token-chit ${isHighlighted ? "is-highlighted" : ""}`}
        data-number-highlighted={isHighlighted || undefined}>
        {isHighlighted && <circle r="25.4" fill="#ffce64" stroke="#895f29" strokeWidth="1.3"/>}
        <circle r="21" fill="#fff6df" stroke="#71583a" strokeWidth="1.4"/>
        <text x="0" y="3" textAnchor="middle" fontSize="23" fontWeight="bold"
          fontFamily="Georgia, serif" fill={color}>{numberToken}</text>
        {Array.from({ length: pips }, (_, i) =>
          <circle key={i} cx={(i - (pips - 1) / 2) * 4.7} cy="12.2" r="1.55" fill={color}/>
        )}
      </g>
    </g>
  );
});
