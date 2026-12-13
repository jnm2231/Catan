import type { DevCardTypeDto } from "@catan/protocol";

const ink = "#143b40";
const gold = "#b98032";
const paper = "#fff6df";

function Emblem({ kind }: { kind: DevCardTypeDto }) {
  switch (kind) {
    case "knight":
      return <>
        <path d="M12 24h48v32L49 72 36 81 23 72 12 56Z"/>
        <path fill={gold} d="M36 24h24v32L49 72 36 81Z"/>
        <path fill={paper} d="m36 30 5.3 13 14 1.4-10.6 9.4 3.2 14-11.9-7.5L24 68l3.3-14.2-10.7-9.4 14.1-1.4Z"/>
      </>;
    case "road_building":
      return <>
        <circle cx="45" cy="35" r="13" fill="#e7b961"/>
        <path d="M8 60 18 42l7-1 7-10 14 17 10-6 8 18Z" fill="#639294"/>
        <path d="M9 65V48h54v17h-5a9.5 9.5 0 0 0-19 0h-6a9.5 9.5 0 0 0-19 0Z"/>
        <path d="M9 48h54" stroke={paper} strokeWidth="3"/>
        <path d="M9 47h54" stroke="#984528" strokeWidth="4"/>
        <path d="m11 71 7-2 12 2 12-2 12 2 7-2m-42 7 11 1 11-2 12 2" fill="none" stroke="#296469" strokeWidth="2"/>
      </>;
    case "year_of_plenty":
      return <>
        <circle cx="36" cy="48" r="25" fill="#efcf83"/>
        {[-24, 0, 24].map((angle) => (
          <g key={angle} transform={`rotate(${angle} 36 65)`}>
            <path d="M36 77V39" stroke={ink} strokeWidth="2.4"/>
            <path d="M36 39q-6-6 0-16 6 10 0 16Z"/>
            <path d="M36 48q-7-2-8-12 8 4 8 12Zm0 0q7-2 8-12-8 4-8 12Zm0 10q-8-2-8-12 8 4 8 12Zm0 0q8-2 8-12-8 4-8 12Z"/>
          </g>
        ))}
        <path fill="#ad4e2c" d="m26 63 20-2 1 6-20 1Z"/>
      </>;
    case "monopoly":
      return <>
        <path d="M36 28v44M13 40l46-8M27 72h18" stroke={ink} strokeWidth="5" strokeLinecap="round"/>
        <circle cx="36" cy="30" r="5" fill={gold}/>
        <path d="m9 59 10-19 10 19m14-7 10-19 10 19" fill="none" stroke={ink} strokeWidth="2"/>
        <path d="M7 57h24a12 10 0 0 1-24 0Zm34-7h24a12 10 0 0 1-24 0Z" fill={gold}/>
      </>;
    case "victory_point":
      return <>
        <path fill={gold} d="m16 39 12 8 8-18 8 18 12-8-5 20H21Zm6 23h28v5H22Z"/>
        <path d="M36 45l4 7-4 5-4-5Zm-5 30h10l-5 5Z"/>
        <path d="M17 28q18-17 38 0m-33 2q14-12 28 0" fill="none" stroke={ink} strokeWidth="2"/>
      </>;
  }
}

/** Original flat print, also used on the moving card and in the history. */
export function DevCardArt({ kind, size = 44 }: { kind: DevCardTypeDto; size?: number }) {
  return (
    <svg className="card-print" width={size} height={size * 1.42} viewBox="0 0 72 102"
      fill={ink} aria-hidden="true">
      <rect width="72" height="102" fill={paper} rx="4"/>
      <rect x="4" y="4" width="64" height="94" fill="none" stroke={gold} rx="1"/>
      <path d="M33 9h6v1h-2v7h2v1h-6v-1h2v-7h-2Zm0 75h6v1h-2v7h2v1h-6v-1h2v-7h-2Z"/>
      <Emblem kind={kind}/>
    </svg>
  );
}
