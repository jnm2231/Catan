import { memo } from "react";
import type { PortKind, TerrainType } from "@catan/engine";

export const TERRAIN_LABELS_ES: Record<TerrainType, string> = {
  forest: "Bosque (Madera)",
  hills: "Colinas (Arcilla)",
  pasture: "Pastos (Lana)",
  fields: "Campos (Trigo)",
  mountains: "Montañas (Piedra)",
  desert: "Desierto",
  sea: "Océano",
};

export const PORT_LABELS_ES: Record<PortKind, string> = {
  generic: "Puerto 3:1",
  lumber: "Madera 2:1",
  brick: "Arcilla 2:1",
  wool: "Lana 2:1",
  grain: "Trigo 2:1",
  ore: "Piedra 2:1",
};

export const PORT_SHORT_LABELS: Record<PortKind, string> = {
  generic: "3:1",
  lumber: "2:1 Mad",
  brick: "2:1 Arc",
  wool: "2:1 Lan",
  grain: "2:1 Tri",
  ore: "2:1 Piedra",
};

export const TERRAIN_FILLS: Record<TerrainType, string> = {
  forest: "#2e6b4e",
  hills: "#b85a3a",
  pasture: "#79ac54",
  fields: "#dca335",
  mountains: "#6b7684",
  desert: "#e2c792",
  sea: "#154666",
};

interface TerrainMotifProps {
  terrain: TerrainType;
}

/**
 * Lightweight, original SVG motifs centered at (0, 0) for a hex of radius ~62.
 */
export const TerrainMotif = memo(function TerrainMotif({
  terrain,
}: TerrainMotifProps) {
  switch (terrain) {
    case "forest":
      return (
        <g aria-hidden="true">
          <polygon points="-16,-8 -6,-28 4,-8" fill="#1e4a35" />
          <polygon points="-13,6 -6,-12 1,6" fill="#23573f" />
          <polygon points="4,-12 14,-32 24,-12" fill="#1a422e" />
          <polygon points="7,4 14,-15 21,4" fill="#23573f" />
          <polygon points="-24,14 -15,-5 -6,14" fill="#1b4230" />
          <rect x="-8" y="6" width="4" height="8" fill="#5c3d28" />
          <rect x="12" y="4" width="4" height="8" fill="#5c3d28" />
        </g>
      );
    case "hills":
      return (
        <g aria-hidden="true">
          <path
            d="M-36,16 Q-14,-16 8,16 Z"
            fill="#9b4328"
            opacity="0.85"
          />
          <path
            d="M-8,20 Q16,-14 38,20 Z"
            fill="#d47855"
            opacity="0.85"
          />
          <rect x="-20" y="18" width="12" height="6" rx="1.5" fill="#7a311b" />
          <rect x="-5" y="18" width="12" height="6" rx="1.5" fill="#8f3a20" />
        </g>
      );
    case "pasture":
      return (
        <g aria-hidden="true">
          <path
            d="M-36,14 Q-10,2 14,14 T38,10"
            fill="none"
            stroke="#5b8e3a"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <ellipse cx="-14" cy="-10" rx="8" ry="5.5" fill="#f8f2e4" />
          <circle cx="-6" cy="-12" r="3" fill="#2d3134" />
          <ellipse cx="14" cy="4" rx="7.5" ry="5" fill="#f8f2e4" />
          <circle cx="21" cy="2" r="2.8" fill="#2d3134" />
        </g>
      );
    case "fields":
      return (
        <g aria-hidden="true" stroke="#b37b17" strokeWidth="2.4" strokeLinecap="round">
          <line x1="-22" y1="18" x2="-22" y2="-16" />
          <line x1="-8" y1="20" x2="-8" y2="-20" />
          <line x1="8" y1="20" x2="8" y2="-20" />
          <line x1="22" y1="18" x2="22" y2="-16" />
          <path d="M-22,-10 L-27,-16 M-22,-4 L-17,-10" />
          <path d="M-8,-14 L-13,-20 M-8,-6 L-3,-12" />
          <path d="M8,-14 L3,-20 M8,-6 L13,-12" />
          <path d="M22,-10 L17,-16 M22,-4 L27,-10" />
        </g>
      );
    case "mountains":
      return (
        <g aria-hidden="true">
          <polygon points="-32,20 -8,-28 16,20" fill="#515b66" />
          <polygon points="-14,-16 -8,-28 -2,-16 -8,-12" fill="#f2f4f7" />
          <polygon points="-4,22 18,-20 38,22" fill="#7d8896" />
          <polygon points="12,-9 18,-20 24,-9 18,-6" fill="#f2f4f7" />
        </g>
      );
    case "desert":
      return (
        <g aria-hidden="true">
          <path
            d="M-34,6 Q-12,-10 8,6 T36,2"
            fill="none"
            stroke="#c7a569"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M-26,20 Q0,8 26,20"
            fill="none"
            stroke="#bfa063"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      );
    case "sea":
      return (
        <g
          aria-hidden="true"
          stroke="#266891"
          strokeWidth="2.2"
          fill="none"
          strokeLinecap="round"
          opacity="0.7"
        >
          <path d="M-20,-10 Q-10,-16 0,-10 T20,-10" />
          <path d="M-16,12 Q-6,6 4,12 T22,12" />
        </g>
      );
  }
});
