import type { PlayerColor } from "@catan/protocol";
import { PLAYER_COLOR_META } from "../lib/player-colors.js";

const paths = {
  circle: "M10 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Z",
  square: "M2 2h16v16H2Z",
  triangle: "M10 1 19 18H1Z",
  diamond: "M10 0 20 10 10 20 0 10Z",
  hex: "M10 1 18 5.5v9L10 19l-8-4.5v-9Z",
  star: "m10 0 3 6.5 7 1-5.2 5 1.4 7L10 16l-6.2 3.5 1.4-7-5.2-5 7-1Z",
};

export function PlayerColorSymbol({ color, size = 22 }: { color: PlayerColor; size?: number }) {
  const meta = PLAYER_COLOR_META[color];
  return (
    <svg className="game-icon color-mark" width={size} height={size} viewBox="-1 -1 22 22"
      role="img" aria-label={meta.label} fill={meta.hex} data-color={color}>
      <path d={paths[meta.shape]} />
    </svg>
  );
}
