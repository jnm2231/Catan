interface TileHighlightProps {
  numberToken: number;
  pips: number;
  isHot: boolean;
  isHighlighted: boolean;
}

/**
 * Circular hex number token with smooth CSS highlight transition when its rolled
 * number is active (persists cleanly until the next dice roll begins).
 */
export function TileHighlight({
  numberToken,
  pips,
  isHot,
  isHighlighted,
}: TileHighlightProps) {
  return (
    <g
      className={`number-token-chit ${isHighlighted ? "is-highlighted" : ""}`}
      data-number-highlighted={isHighlighted ? "true" : undefined}
    >
      <circle
        className="number-token-disc"
        cx="0"
        cy="0"
        r="19"
        fill={isHighlighted ? "#fff7d1" : "#f8f1df"}
        stroke={isHighlighted ? "#d97b14" : "#b59e72"}
        strokeWidth={isHighlighted ? 3.2 : 2}
      />
      <text
        x="0"
        y="3"
        textAnchor="middle"
        fontSize="16"
        fontWeight="800"
        fontFamily="Georgia, serif"
        fill={isHot ? "#b8291d" : "#1f2428"}
      >
        {numberToken}
      </text>
      <text
        x="0"
        y="13"
        textAnchor="middle"
        fontSize="7"
        letterSpacing="1"
        fill={isHot ? "#b8291d" : "#4e565e"}
      >
        {"•".repeat(pips)}
      </text>
    </g>
  );
}
