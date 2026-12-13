import { RESOURCE_LABELS_ES } from "@catan/engine";
import type { Island } from "../../lib/island-projection.js";
import { ResourceMark } from "../icons/ResourceArt.js";

export function PortAsset({ port, compact }: { port: Island["harbours"][number]; compact: boolean }) {
  const { id, kind, a, b, center, width } = port;
  const generic = kind === "generic";
  const label = generic ? "Puerto general, tres por uno" : `Puerto de ${RESOURCE_LABELS_ES[kind].toLowerCase()}, dos por uno`;

  return (
    <g data-port-id={id} role="img" aria-label={label}>
      <path d={`M${a.x} ${a.y}L${center.x} ${center.y} ${b.x} ${b.y}`}
        fill="none" stroke="#e4c086" strokeWidth="1.85"/>
      <g transform={`translate(${center.x} ${center.y}) scale(${compact ? 1.18 : 1})`}>
        <rect x={-width / 2} y="-13" width={width} height="26" rx="5"
          stroke="#56645a" strokeWidth="1.1" fill="#fff6df"/>
        <text x={generic ? 0 : -10} y="5.6" textAnchor="middle" fill="#14383c"
          fontSize="16" fontWeight="750">{generic ? "3:1" : "2:1"}</text>
        {!generic && <g transform="translate(3 -10.5) scale(.59)">
          <ResourceMark kind={kind}/>
        </g>}
      </g>
    </g>
  );
}
