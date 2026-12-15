import type { Point2D } from "../../lib/hex-projection.js";
import { ShipMark, TownMark } from "../icons/PieceMarks.js";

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

export function RoadPiece({ ship, pA, pB, colorHex, ghost = false }: {
  ship?: boolean;
  pA: Point2D;
  pB: Point2D;
  colorHex: string;
  ghost?: boolean;
}) {
  if (ship) {
    const angle = (Math.atan2(pB.y-pA.y,pB.x-pA.x)*180/Math.PI + 270) % 180 - 90;
    return <g transform={`translate(${(pA.x+pB.x)/2} ${(pA.y+pB.y)/2}) rotate(${angle})`} pointerEvents="none">
      <g transform="scale(1 .63)"><RoadPiece pA={{x:-31,y:0}} pB={{x:31,y:0}} colorHex={colorHex}/></g>
      <g transform={Math.abs(angle)>60 ? "rotate(90) scale(.86)" : "scale(.84)"}><ShipMark color={colorHex}/></g>
    </g>;
  }
  const d = `M${pA.x} ${pA.y}L${pB.x} ${pB.y}`;
  return (
    <g pointerEvents="none" opacity={ghost ? .76 : 1} strokeLinecap="round" fill="none">
      <path d={d} stroke="#253036" strokeWidth="10.6"/>
      <path d={d} stroke="#fff6df" strokeWidth="8.7"/>
      <path d={d} stroke={colorHex} strokeWidth="6.1"/>
    </g>
  );
}
