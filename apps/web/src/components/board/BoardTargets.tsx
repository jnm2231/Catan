import { memo, useId, useMemo, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import type { EdgeId, VertexId } from "@catan/geometry";
import type { Island } from "../../lib/island-projection.js";
import type { Point2D } from "../../lib/hex-projection.js";
import { PLACEMENT_NAMES, type BoardSelection, type LocationId, type TargetMap } from "../../lib/placements.js";
import { PirateMark, ShipMark, RobberMark, TownMark } from "../icons/PieceMarks.js";
import { PORT_LABELS_ES, TERRAIN_LABELS_ES } from "./TerrainArt.js";

interface Props {
  island: Island;
  consumeTap: (event: PointerEvent<SVGCircleElement>) => boolean;
  targets: TargetMap;
  aimed: LocationId | null;
  color: string;
  selection: BoardSelection;
  onSelect: (selection: BoardSelection) => void;
  choose: (id: LocationId, preview: boolean) => void;
}

function middle(island: Island, id: EdgeId) {
  const [a, b] = island.topology.edgeToVertices[id]!;
  const from = island.vertices.get(a)!;
  const to = island.vertices.get(b)!;
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, from, to };
}

// One tab stop for the board. Arrows follow the nearest target in that direction.
function navigate(event: KeyboardEvent<SVGCircleElement>) {
  const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
  const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
  if (!(dx || dy)) return;
  event.preventDefault();
  const current = event.currentTarget;
  const options = current.ownerSVGElement!.querySelectorAll<SVGCircleElement>("[data-play-target]");
  let closest: SVGCircleElement | undefined;
  let best = Infinity;
  for (const option of options) {
    const x = option.cx.baseVal.value - current.cx.baseVal.value;
    const y = option.cy.baseVal.value - current.cy.baseVal.value;
    const forward = dx * x + dy * y;
    const side = Math.abs(dx * y - dy * x);
    const score = Math.hypot(x, y) + side;
    if (forward > 1 && score < best) {
      closest = option;
      best = score;
    }
  }
  closest?.focus({ preventScroll: true });
}

function touchClick(event: MouseEvent) {
  const native = event.nativeEvent;
  return "pointerType" in native ? native.pointerType === "touch" || native.pointerType === "pen" :
    event.detail > 0 && window.matchMedia("(pointer: coarse)").matches;
}

function guides(island: Island) {
  const names = new Map(island.land.map((h) => [h.id,
    TERRAIN_LABELS_ES[h.terrain] + (h.numberToken ? " " + h.numberToken : ""),
  ]));
  const portNames = new Map<LocationId, string>();
  for (const p of island.harbours) {
    for (const position of [...p.vertices, p.edgeId]) portNames.set(position, PORT_LABELS_ES[p.kind]);
  }
  return (id: LocationId) => {
    const cells = id.startsWith("V") ? island.topology.vertexToHexes[id as VertexId]
      : id.startsWith("E") ? island.topology.edgeToHexes[id as EdgeId] : [];
    return [...(cells ?? []).map((key) => names.get(key)), portNames.get(id)].filter(Boolean).join(", ");
  };
}

const InspectionLayer = memo(function InspectionLayer({ island, onSelect, targets }: Pick<Props, "island" | "onSelect" | "targets">) {
  return (
    <g className="inspect-points" fill="transparent" aria-hidden="true">
      <g data-layer="edges">
        {island.topology.edgeIds.map((id) => {
          if (targets.has(id)) return null;
          const point = middle(island, id);
          return <circle key={id} cx={point.x} cy={point.y} r="15" data-edge-id={id}
            onClick={() => onSelect({ kind: "edge", id })}/>;
        })}
      </g>
      <g data-layer="vertices">
        {island.topology.vertexIds.map((id) => {
          if (targets.has(id)) return null;
          const point = island.vertices.get(id)!;
          return <circle key={id} cx={point.x} cy={point.y} r="15" data-vertex-id={id}
            onClick={() => onSelect({ kind: "vertex", id })}/>;
        })}
      </g>
    </g>
  );
});

export const BoardTargets = memo(function BoardTargets({ consumeTap, island, color, targets, aimed, selection, onSelect, choose }: Props) {
  const prefix = useId();
  const describe = useMemo(() => guides(island), [island]);

  function handle(id: LocationId, center: Point2D, label: string) {
    const action = targets.get(id)!;
    const vertex = "vertexId" in action;
    const city = action.type === "BUILD_CITY";
    const edge = "edgeId" in action;
    const robber = "hexId" in action;
    function select(preview: boolean) {
      // A placement or its touch preview is never a request to inspect that site.
      onSelect(null);
      choose(id, preview);
    }
    return (
      <circle className="play-point" cx={center.x} cy={center.y} r={robber ? 45 : 26.5} fill="transparent"
        data-play-target={id}
        data-vertex-id={vertex ? id : undefined} data-legal-vertex={vertex && !city || undefined}
        data-edge-id={edge ? id : undefined} data-legal-edge={edge || undefined}
        data-legal-city={city || undefined} data-legal-robber-hex={robber ? id : undefined}
        aria-label={(robber && island.sea.some(h => h.id === id) ? "Mover pirata" : "ship" in action && action.ship ? "Colocar barco" : PLACEMENT_NAMES[action.type]) + " · " + label}
        role="button" tabIndex={targets.keys().next().value === id ? 0 : -1}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (!event.repeat) select(false);
          } else navigate(event);
        }}
        onPointerUp={(event) => { if (consumeTap(event)) select(true); }}
        onClick={(event) => select(touchClick(event))}
      />
    );
  }

  return <>
    <defs>
      <g id={prefix + "-vertex"}>
        <circle r="8" fill="#153d42" stroke="#fff6df" strokeWidth="1.85"/>
        <circle r="4.65" fill="#f3c469"/>
      </g>
      <g id={prefix + "-town"}><TownMark color={color}/></g>
      <g id={prefix + "-city"}><TownMark color={color} city/></g>
      <g id={prefix + "-pawn"}><RobberMark/></g>
    </defs>
    <InspectionLayer island={island} targets={targets} onSelect={onSelect}/>
    {selection && !targets.size && (() => {
      const point = selection.kind === "edge" ? middle(island, selection.id) : island.vertices.get(selection.id);
      return point && <circle data-inspection={selection.id} cx={point.x} cy={point.y} r="16" stroke="#ffdb83" strokeWidth="2.8"
        fill="none" pointerEvents="none"/>;
    })()}
    <g data-layer="destinations">
      {[...targets].map(([id, action]) => {
        const className = "play-spot" + (aimed === id ? " is-aimed" : "");
        if ("edgeId" in action) {
          const point = middle(island, action.edgeId);
          const ship = action.type === "MOVE_SHIP" || action.ship;
          const angle = Math.atan2(point.to.y - point.from.y, point.to.x - point.from.x) * 180 / Math.PI;
          return <g key={id} className={className}>
            {handle(id, point, describe(id))}
            <g transform={`translate(${point.x} ${point.y}) rotate(${angle})`} pointerEvents="none">
              <g className="placement-guide" strokeLinecap="round">
                <path d="M-17 0H17" stroke="#fff6df" strokeWidth="14"/>
                <path d="M-17 0H17" stroke="#14383c" strokeWidth="10"/>
                <path d="M-17 0H17" stroke="#f3c469" strokeWidth="5" strokeDasharray="2 8"/>
              </g>
              <g className="placement-preview" strokeLinecap="round">
                <path d="M-27 0H27" stroke="#14383c" strokeWidth="14"/>
                <path d="M-27 0H27" stroke="#fff6df" strokeWidth="11"/>
                <path d="M-27 0H27" stroke={color} strokeWidth="7"/>
              </g>
            </g>
            {ship && <g pointerEvents="none" transform={`translate(${point.x} ${point.y}) scale(.83)`}><ShipMark color={color}/></g>}
          </g>;
        }
        const robber = "hexId" in action;
        const city = action.type === "BUILD_CITY";
        const point = robber ? island.centers.get(id)! : island.vertices.get(action.vertexId)!;
        const pirate = robber && island.piratePositions.get(action.hexId);
        const mark = pirate || point;
        const tile = robber && island.land.find((h) => h.id === id);
        return <g key={id} className={className}>
          {handle(id, point, tile ? TERRAIN_LABELS_ES[tile.terrain] + (tile.numberToken ? " " + tile.numberToken : "") : describe(id))}
          <g transform={`translate(${mark.x} ${mark.y}) scale(${pirate ? pirate.scale : 1})`} pointerEvents="none">
            {robber || city ? (
              <circle r={robber ? 28 : 19} fill="none" stroke="#fff6df" strokeWidth="3.5"
                strokeDasharray="5 3" className="placement-guide"/>
            ) : <use href={`#${prefix}-vertex`} className="placement-guide"/>}
            <g className="placement-preview">
              <circle r={robber ? 26 : 20} fill="#f3c469" stroke="#153d42" strokeWidth="2"/>
              {robber && !tile ? <PirateMark/> : <use href={`#${prefix}-${robber ? "pawn" : city ? "city" : "town"}`}/>}
            </g>
          </g>
        </g>;
      })}
    </g>
  </>;
});
