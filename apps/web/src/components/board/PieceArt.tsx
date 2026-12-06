import type { Point2D } from "../../lib/hex-projection.js";
import { shadeHexColor } from "../../lib/player-colors.js";

interface SettlementPiece25DProps {
  center: Point2D;
  colorHex: string;
  ghost?: boolean;
}

/**
 * 2.5D tabletop wooden cottage piece for settlements.
 */
export function SettlementPiece25D({
  center,
  colorHex,
  ghost = false,
}: SettlementPiece25DProps) {
  const wallFront = colorHex;
  const wallSide = shadeHexColor(colorHex, -0.28);
  const roofLight = shadeHexColor(colorHex, 0.22);
  const roofDark = shadeHexColor(colorHex, -0.15);

  return (
    <g
      transform={`translate(${center.x.toFixed(2)}, ${center.y.toFixed(2)})`}
      opacity={ghost ? 0.65 : 1}
      pointerEvents="none"
    >
      {/* Ground shadow */}
      <ellipse cx="1" cy="7.5" rx="9.5" ry="4" fill="rgba(0, 0, 0, 0.35)" />

      {/* Front wall */}
      <polygon
        points="-8,6 2,6 2,-2 -3,-7 -8,-2"
        fill={wallFront}
        stroke="#1b1e21"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Shaded right side wall */}
      <polygon
        points="2,6 8,3.5 8,-4.5 2,-2"
        fill={wallSide}
        stroke="#1b1e21"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Pitched roof right plane */}
      <polygon
        points="-3,-7 3,-9.5 8.5,-4.5 2,-2"
        fill={roofLight}
        stroke="#1b1e21"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Left gable roof accent */}
      <polyline
        points="-8.5,-2 -3,-7 3,-9.5"
        fill="none"
        stroke={roofDark}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </g>
  );
}

interface CityPiece25DProps {
  center: Point2D;
  colorHex: string;
  ghost?: boolean;
}

/**
 * 2.5D tabletop citadel keep + pitched spire for cities.
 */
export function CityPiece25D({
  center,
  colorHex,
  ghost = false,
}: CityPiece25DProps) {
  const wallFront = colorHex;
  const wallSide = shadeHexColor(colorHex, -0.3);
  const roofLight = shadeHexColor(colorHex, 0.25);
  const roofDark = shadeHexColor(colorHex, -0.14);

  return (
    <g
      transform={`translate(${center.x.toFixed(2)}, ${center.y.toFixed(2)})`}
      opacity={ghost ? 0.65 : 1}
      pointerEvents="none"
    >
      {/* Ground shadow */}
      <ellipse cx="1.2" cy="8.5" rx="12" ry="4.6" fill="rgba(0, 0, 0, 0.38)" />

      {/* Lower fortress hall */}
      <polygon
        points="-10.5,7 3.5,7 3.5,-1.5 -10.5,-1.5"
        fill={wallFront}
        stroke="#1b1e21"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <polygon
        points="3.5,7 10.5,4 10.5,-4.5 3.5,-1.5"
        fill={wallSide}
        stroke="#1b1e21"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <polygon
        points="-10.5,-1.5 -4,-4 10.5,-4.5 3.5,-1.5"
        fill={roofLight}
        stroke="#1b1e21"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />

      {/* Tall keep tower on left */}
      <polygon
        points="-9.5,-1.5 -1.5,-1.5 -1.5,-9 -5.5,-13.5 -9.5,-9"
        fill={wallFront}
        stroke="#1b1e21"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <polygon
        points="-1.5,-1.5 3,-3.5 3,-11 -1.5,-9"
        fill={wallSide}
        stroke="#1b1e21"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <polygon
        points="-5.5,-13.5 -1,-15.5 3,-11 -1.5,-9"
        fill={roofLight}
        stroke="#1b1e21"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <polyline
        points="-10,-9 -5.5,-13.5 -1,-15.5"
        fill="none"
        stroke={roofDark}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </g>
  );
}

interface RoadPiece25DProps {
  pA: Point2D;
  pB: Point2D;
  colorHex: string;
  ghost?: boolean;
}

/**
 * 2.5D beveled road segment inset cleanly between edge endpoints.
 */
export function RoadPiece25D({
  pA,
  pB,
  colorHex,
  ghost = false,
}: RoadPiece25DProps) {
  const dx = pB.x - pA.x;
  const dy = pB.y - pA.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;

  const inset = 12;
  const x1 = pA.x + ux * inset;
  const y1 = pA.y + uy * inset;
  const x2 = pB.x - ux * inset;
  const y2 = pB.y - uy * inset;

  const sideColor = shadeHexColor(colorHex, -0.35);
  const topHighlight = shadeHexColor(colorHex, 0.28);

  return (
    <g opacity={ghost ? 0.6 : 1} pointerEvents="none">
      {/* Drop thickness / shadow */}
      <line
        x1={x1 + 1}
        y1={y1 + 2.4}
        x2={x2 + 1}
        y2={y2 + 2.4}
        stroke="rgba(0, 0, 0, 0.42)"
        strokeWidth="9.5"
        strokeLinecap="round"
      />
      <line
        x1={x1}
        y1={y1 + 1.5}
        x2={x2}
        y2={y2 + 1.5}
        stroke={sideColor}
        strokeWidth="8.5"
        strokeLinecap="round"
      />
      {/* Main beveled road top */}
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="#1b1e21"
        strokeWidth="8.2"
        strokeLinecap="round"
      />
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={colorHex}
        strokeWidth="6.2"
        strokeLinecap="round"
      />
      <line
        x1={x1}
        y1={y1 - 0.8}
        x2={x2}
        y2={y2 - 0.8}
        stroke={topHighlight}
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.7"
      />
    </g>
  );
}
