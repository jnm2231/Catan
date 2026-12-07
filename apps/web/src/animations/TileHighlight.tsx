import {
  HEX_SIZE,
  getHexCornerPoints,
  pointsToSvgString,
} from "../lib/hex-projection.js";

interface TileHighlightProps {
  isRolledNumber: boolean;
  isProducing: boolean;
}

const INNER_HEX_POINTS = pointsToSvgString(
  getHexCornerPoints({ x: 0, y: 0 }, HEX_SIZE - 3),
);

/**
 * SVG glow & number-token pulse rendered on land hexes whose number rolled
 * (when unblocked) and on hexes that actually produced resources.
 */
export function TileHighlight({
  isRolledNumber,
  isProducing,
}: TileHighlightProps) {
  if (!isRolledNumber && !isProducing) {
    return null;
  }

  return (
    <g pointerEvents="none" aria-hidden="true">
      {isProducing && (
        <polygon
          points={INNER_HEX_POINTS}
          className="hex-producer-glow"
          fill="rgba(255, 222, 125, 0.24)"
          stroke="#ffd166"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
      )}
      {isRolledNumber && (
        <circle
          className={isProducing ? "hex-producing-ring" : "token-rolled-pulse"}
          cx="0"
          cy="0"
          r="25"
          fill={isProducing ? "rgba(255, 214, 98, 0.2)" : "rgba(255, 244, 196, 0.14)"}
          stroke="#ffe082"
          strokeWidth={isProducing ? 3.2 : 2.2}
        />
      )}
    </g>
  );
}
