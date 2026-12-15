import type { ResourceType } from "@catan/engine";
import { LineIcon } from "./LineIcon.js";
import { ShipMark, TownMark } from "./PieceMarks.js";

export { ResourceIcon } from "./ResourceArt.js";
export type ResourceIconKind = ResourceType;
export type BuildingIconKind = "ship" | "road" | "settlement" | "city" | "dev_card";
export type SectionIconKind = "dice" | "build" | "dev_card" | "trade";

export function BuildingIcon({ kind, size = 24, color = "#de5434" }: {
  kind: BuildingIconKind;
  size?: number;
  color?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="-21 -28 42 42" className="game-icon" aria-hidden="true">
      {kind === "ship" ? <ShipMark color={color}/> : kind === "road" ? (
        <g strokeLinecap="round">
          <path d="M-15-1 15-13" stroke="#263034" strokeWidth="12"/>
          <path d="M-15-1 15-13" stroke="#fff6df" strokeWidth="10"/>
          <path d="M-15-1 15-13" stroke={color} strokeWidth="7"/>
        </g>
      ) : kind === "dev_card" ? (
        <>
          <rect x="-14" y="-26" width="28" height="38" rx="2" fill="#fff6df" stroke="#b37c34" strokeWidth="1.6"/>
          <path d="M-10-19h20v14L0 5-10-5Z" fill="#154047"/>
          <path d="M0-19h10v14L0 5Z" fill="#c38a35"/>
          <path d="m0-16 2.4 5 5.6.7-4 4 1 5.5-5-2.6-5 2.6 1-5.5-4-4 5.6-.7Z" fill="#fff6df"/>
        </>
      ) : (
        <g transform={kind === "settlement" ? "translate(0 -5) scale(1.42)" : undefined}>
          <TownMark city={kind === "city"} color={color} />
        </g>
      )}
    </svg>
  );
}

export function SectionIcon({ kind, size = 18 }: { kind: SectionIconKind; size?: number }) {
  return <LineIcon kind={kind} size={size} />;
}

export function AnchorIcon({ size = 20 }: { size?: number }) {
  return <LineIcon kind="anchor" size={size} />;
}

// Indices in a 3 × 3 square, shared by large and compact dice.
const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

export function PipDieFace({ value, hideSrText = false, muted = false }: {
  value: number;
  hideSrText?: boolean;
  muted?: boolean;
}) {
  return (
    <span className={`die-pip-tile${muted ? " is-muted" : ""}`} title={muted ? "Sin tirada aún" : `Dado de ${value}`}>
      <svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true">
        <rect x="1" y="1" width="46" height="46" rx="6" fill={muted ? "#9eb8b3" : "#fff6df"}
          stroke={muted ? "#aac2bc" : "#e4c990"} strokeWidth="1.3"/>
        {PIPS[value]?.map((i) => (
          <circle key={i} cx={13 + 11 * (i % 3)} cy={13 + 11 * Math.floor(i / 3)} r="4.25" fill="#123d43"/>
        ))}
      </svg>
      {!hideSrText && <span className="sr-only">{value}</span>}
    </span>
  );
}
