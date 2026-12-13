import type { Point2D } from "../../lib/hex-projection.js";
import { TownMark } from "../icons/PieceMarks.js";

export function TownPiece({ center, colorHex, city = false, ghost = false }: {
  center: Point2D;
  colorHex: string;
  city?: boolean;
  ghost?: boolean;
}) {
  return (
    <g transform={`translate(${center.x} ${center.y})`} opacity={ghost ? .76 : 1} pointerEvents="none">
      <TownMark color={colorHex} city={city}/>
    </g>
  );
}

export function RoadPiece({ pA, pB, colorHex, ghost = false }: {
  pA: Point2D;
  pB: Point2D;
  colorHex: string;
  ghost?: boolean;
}) {
  const d = `M${pA.x} ${pA.y}L${pB.x} ${pB.y}`;
  return (
    <g pointerEvents="none" opacity={ghost ? .76 : 1} strokeLinecap="round" fill="none">
      <path d={d} stroke="#253036" strokeWidth="10.6"/>
      <path d={d} stroke="#fff6df" strokeWidth="8.7"/>
      <path d={d} stroke={colorHex} strokeWidth="6.1"/>
    </g>
  );
}
