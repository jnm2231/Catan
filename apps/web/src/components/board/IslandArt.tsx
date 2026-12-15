import { memo, useId } from "react";
import type { Island } from "../../lib/island-projection.js";
import { HEX_SIZE } from "../../lib/hex-projection.js";
import { PortAsset } from "./PortAsset.js";
import { TerrainDefs, TERRAIN_LABELS_ES } from "./TerrainArt.js";

export const IslandArt = memo(function IslandArt({ island, compact }: {
  island: Island;
  compact: boolean;
}) {
  const prefix = useId();
  return (
    <g pointerEvents="none">
      <TerrainDefs prefix={prefix}/>
      <g data-layer="ocean" fill="none" stroke="#91b5aa" aria-hidden="true">
        {island.curves.map((d, i) => <path key={i} d={d} strokeWidth="1"
          strokeOpacity={.56 - i * .06} fill={i === 0 ? "#20545a" : "none"}/>)}
      </g>
      <g data-layer="shallows">
        {island.sea.map(({ id, coord: { q, r } }) => {
          const center = island.centers.get(id)!;
          const variant = (3*q + 2*r + 50) % 5;
          return <g key={id} transform={`translate(${center.x} ${center.y}) scale(${HEX_SIZE / 64})`}>
            <use href={"#" + prefix + "-sea"}/>
            {variant !== 3 && <path transform={`translate(${variant*6-12} ${variant*7-13})`}
              d="M-13 0q3-4 7 0t7 0 7 0 7 0" fill="none" stroke="#b1dfd4" strokeOpacity=".56" strokeWidth="1.55"/>}
          </g>;
        })}
        {island.coasts.map((d,i) => <path key={i} d={d} fill="none" stroke="#acd6bf" strokeOpacity=".32"
          strokeLinejoin="round" strokeWidth={i ? 9 : 18}/>)}
      </g>
      <g data-layer="terrain">
        {island.land.map((hex) => {
          const center = island.centers.get(hex.id)!;
          return (
            <use key={hex.id} data-hex-id={hex.id} href={`#${prefix}-${hex.terrain}`}
              transform={`translate(${center.x} ${center.y}) scale(${HEX_SIZE / 64})`}
              role="img" aria-label={TERRAIN_LABELS_ES[hex.terrain] + (hex.numberToken ? " " + hex.numberToken : "")}/>
          );
        })}
      </g>
      <g data-layer="ports">
        {island.harbours.map((port) => <PortAsset key={port.id} port={port} compact={compact}/>)}
      </g>
    </g>
  );
});
