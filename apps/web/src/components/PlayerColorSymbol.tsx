import type { PlayerColor } from "@catan/protocol";
import { PLAYER_COLOR_META } from "../lib/player-colors.js";

interface PlayerColorSymbolProps {
  color: PlayerColor;
  size?: number;
}

/**
 * Color swatch paired with a distinct geometric shape for colorblind accessibility.
 */
export function PlayerColorSymbol({
  color,
  size = 24,
}: PlayerColorSymbolProps) {
  const meta = PLAYER_COLOR_META[color];

  return (
    <span
      className="color-symbol-badge"
      style={{
        width: size,
        height: size,
        backgroundColor: meta.hex,
        color: meta.ink,
      }}
      title={meta.label}
      aria-label={meta.label}
    >
      <svg
        width={Math.round(size * 0.62)}
        height={Math.round(size * 0.62)}
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        {meta.shape === "circle" && <circle cx="10" cy="10" r="6.5" />}
        {meta.shape === "square" && (
          <rect x="4" y="4" width="12" height="12" rx="1.5" />
        )}
        {meta.shape === "triangle" && <polygon points="10,3 17,16 3,16" />}
        {meta.shape === "diamond" && (
          <polygon points="10,2.5 17.5,10 10,17.5 2.5,10" />
        )}
        {meta.shape === "hex" && (
          <polygon points="10,2 17,6 17,14 10,18 3,14 3,6" />
        )}
        {meta.shape === "star" && (
          <polygon points="10,2 12.4,7.2 18,7.9 13.8,11.8 14.9,17.5 10,14.7 5.1,17.5 6.2,11.8 2,7.9 7.6,7.2" />
        )}
      </svg>
    </span>
  );
}
