import { type TerrainType, type PortKind, RESOURCE_LABELS_ES } from "@catan/engine";
import { getHexCornerPoints, pointsToSvgString } from "../../lib/hex-projection.js";

export type Land = Exclude<TerrainType, "sea">;
export const TERRAIN_LABELS_ES = {
  forest: `Bosque (${RESOURCE_LABELS_ES.lumber})`,
  hills: `Colinas (${RESOURCE_LABELS_ES.brick})`,
  pasture: `Pastos (${RESOURCE_LABELS_ES.wool})`,
  fields: `Campos (${RESOURCE_LABELS_ES.grain})`,
  mountains: `Montañas (${RESOURCE_LABELS_ES.ore})`,
  gold: "Mina de oro", desert: "Desierto", sea: "Mar",
} satisfies Record<TerrainType, string>;

export const PORT_LABELS_ES = {
  generic: "Puerto 3:1",
  lumber: RESOURCE_LABELS_ES.lumber + " 2:1",
  brick: RESOURCE_LABELS_ES.brick + " 2:1",
  wool: RESOURCE_LABELS_ES.wool + " 2:1",
  grain: RESOURCE_LABELS_ES.grain + " 2:1",
  ore: RESOURCE_LABELS_ES.ore + " 2:1",
} satisfies Record<PortKind, string>;

const colors = {
  forest: "#76a579", hills: "#e3a16b", pasture: "#b8cc87", fields: "#eabe56",
  mountains: "#acc0c6", desert: "#ecd09b", gold: "#ecce89",
} satisfies Record<Land, string>;

const silhouette = pointsToSvgString(getHexCornerPoints({ x: 0, y: 0 }, 64));

function Ridge({ y, color }: { y: number; color: string }) {
  return <path transform={`translate(0 ${y})`} d="M-60 9C-10-20 20 18 60-5V120H-60Z" fill={color}/>;
}

function Forest() {
  return <>
    <Ridge y={-20} color="#508b6a"/>
    {[
      [-45, 0, .71], [-33, -7, 1.07], [-20, -2, 1.37],
      [22, -5, .84], [36, -2, 1.19], [48, 4, .83],
    ].map(([x, y, s]) => (
      <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M-1.35 1v-5H-10l5-8h-3l4.5-7H-6L0-30l6 11H3.5L8-12H5l5 8H1.35v5Z" fill="#285c46"/>
        <path d="M0-30l6 11H3.5L8-12H5l5 8L0-7Z" fill="#377858"/>
      </g>
    ))}
    <Ridge y={16} color="#39795b"/>
    <Ridge y={34} color="#285c46"/>
  </>;
}

function Cliffs() {
  return <>
    <circle cx="12" cy="-36" r="8" fill="#ffdfa1"/>
    <path d="M-61 5-38-19-19-24-11-33 0-32 12-21 28-20 62-4V75H-61Z" fill="#bd6041"/>
    <path d="M-60 10-38-19-19-24-11-33 0-32-15-19-19-8Z" fill="#ea9463"/>
    <path d="M6 25 31-13 45-15 59-5V57Z" fill="#9d4c32"/>
    <Ridge y={26} color="#9d4c32"/>
    <path d="M-60 41C-10 12 20 50 60 27" fill="none" stroke="#d37b4c" strokeWidth="1.6"/>
  </>;
}

function Sheep({ transform }: { transform: string }) {
  return <g transform={transform}>
    <path d="M-6 0v7M5 0v7" stroke="#3f5530" strokeWidth="2"/>
    <path d="M-9-5A4 4 0 0 1-3-8Q0-11 3-8A4 4 0 0 1 9-5C15 7-16 7-9-5Z" fill="#fff6df"/>
    <path d="M7-5 5-8l5 1C15-7 14 2 10 2Q5 2 7-5" fill="#3f5530"/>
  </g>;
}

function Pasture() {
  return <>
    <Ridge y={-25} color="#c1d089"/>
    <Ridge y={-12} color="#9fbb67"/>
    <Ridge y={12} color="#8baa53"/>
    <Ridge y={29} color="#6c9149"/>
    <Sheep transform="translate(-33 -13) scale(.8)"/>
    <Sheep transform="translate(32 10) scale(.69)"/>
  </>;
}

function Wheat({ transform }: { transform: string }) {
  return <g transform={transform} fill="#986217">
    <path d="M0 3V-23" stroke="#986217" strokeWidth="1.65"/>
    <path d="M0-17-2-21 0-27 2-21ZM0-3-4-5-5-10-2-8 0-3 2-8 5-10 4-5Z
      M0-8-4-10-5-15-2-13 0-8 2-13 5-15 4-10ZM0-13-4-15-5-20-2-18 0-13 2-18 5-20 4-15Z"/>
  </g>;
}

function Fields() {
  return <>
    <Ridge y={-23} color="#ffe293"/>
    <Ridge y={-12} color="#da9f34"/>
    <path d="M0-11-96 68M0-11-32 68M0-11 32 68M0-11 96 68" stroke="#ffe293" strokeWidth="4"/>
    <path d="M0-11-64 68M0-11V68M0-11 64 68" stroke="#b88228" strokeWidth="4"/>
    <Wheat transform="translate(-34 -6) rotate(-14) scale(.8)"/>
    <Wheat transform="translate(35 -7) rotate(13) scale(.88)"/>
  </>;
}

function Peak({ transform, shade = "#536a76", rock = "#b7c8c9" }: {
  transform: string;
  shade?: string;
  rock?: string;
}) {
  return <g transform={transform}>
    <path d="M-25 0-13-16-10-16 0-32 8-21H10L25 0Z" fill={shade}/>
    <path d="M0-32-3-11 2-14 0 0H25L10-21H8Z" fill={rock}/>
    <path d="M-10-16 0-32 8-21H10L13-16 5-19 3-16-1-21-5-16-6-19Z" fill="#fff6df"/>
  </g>;
}

function Mountains() {
  return <>
    <Peak transform="translate(-19 -8) scale(1.17)"/>
    <Peak transform="translate(9 1) scale(1.58)" shade="#506374" rock="#859da8"/>
    <Peak transform="translate(39 7) scale(1.06)"/>
    <Ridge y={4} color="#718695"/>
    <Ridge y={24} color="#536a76"/>
    <Ridge y={38} color="#465f6d"/>
  </>;
}

function Desert() {
  return <>
    <circle cx="-5" cy="-33" r="10" fill="#fff0c1"/>
    <Ridge y={-12} color="#f2d89a"/>
    <Ridge y={6} color="#c79d59"/>
    <Ridge y={15} color="#dfba77"/>
    <Ridge y={35} color="#c79d59"/>
  </>;
}

function Gold() {
  return <>
    <path fill="#987252" d="M-60-6-29-39-15-33 1-49 14-42 44-9 60-15V70H-60Z"/>
    <path fill="#694d40" d="M1-49 14-42 44-9 60-15V70H-60V5L-29-39-18-8Z"/>
    <path fill="#463936" d="M-60 12-29 2 4 9 37-6 59 0V70H-60Z"/>
    <path fill="#bc8c53" d="M-60 27Q-29 12 4 25T60 15V70H-60Z"/>
    <path fill="#836044" d="M-60 41Q-29 26 4 39T60 29V70H-60Z"/>
    <path fill="#ffda59" d="M-50 13l9-15 9 2 5 10-13 6ZM23-16l5-12 9 4 5 11-11 5ZM-16 37l10-9 11 2 6 9-16 4Z"/>
    <path fill="#fff1ac" d="M-50 13l9-15 9 2-9 4ZM23-16l5-12 9 4-8 3ZM-16 37l10-9 11 2-10 5Z"/>
  </>;
}

const print = { gold: Gold, forest: Forest, hills: Cliffs, pasture: Pasture, fields: Fields, mountains: Mountains, desert: Desert };

/** A single plate per terrain, reused by every tile in the same SVG. */
export function TerrainDefs({ prefix }: { prefix: string }) {
  return (
    <defs>
      <g id={prefix + "-sea"}>
        <polygon points={silhouette} fill="#24616a" stroke="#719e9c" strokeWidth="1.15"/>
      </g>
      <clipPath id={prefix + "-cut"}><polygon points={silhouette}/></clipPath>
      {(Object.keys(print) as Land[]).map((terrain) => {
        const Landscape = print[terrain];
        return (
          <g id={prefix + "-" + terrain} key={terrain}>
            <g clipPath={`url(#${prefix}-cut)`}>
              <rect x="-56" y="-64" width="112" height="128" fill={colors[terrain]}/>
              <Landscape />
            </g>
            <polygon points={silhouette} fill="none" stroke="#e9d9b8" strokeWidth="2.1" strokeLinejoin="round"/>
          </g>
        );
      })}
    </defs>
  );
}
