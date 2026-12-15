export function PirateMark() {
  return <g fill="#23313b" stroke="#fff6df" strokeWidth="1.7" strokeLinejoin="round">
    <path d="M0 10V-27L15-23 0-19"/>
    <path d="M-14-16H14Q9-6 16 3Q0-1-16 3Q-9-6-14-16Z"/>
    <path d="M-22 5L-14 8H13L23 3 14 18Q0 22-14 18Z"/>
    <path d="M-16 10H16" stroke="#e7b961" strokeWidth="2.7"/>
    <path d="M-4-10L4-4M4-10L-4-4" strokeWidth="2.3"/>
  </g>;
}

export function IslandMedal() {
  return <svg width="23" height="23" viewBox="-20 -20 40 40" aria-hidden="true">
    <circle r="19" fill="#f3ce78" stroke="#744d2a" strokeWidth="1.5"/>
    <circle r="15.5" fill="#fff4d2" stroke="#ba8139"/>
    <path fill="#16444a" d="M0-14 3-4 12-1 3 2 0 13-3 2-12-1-3-4Z"/>
    <path fill="#cc8c32" d="M0-14 3-4 12-1H0V13L-3 2-12-1H0Z"/>
  </svg>;
}

export function ShipMark({ color }: { color: string }) {
  const shape = "M-19 1L18 1 11 8H-13ZM-3-16V-2H-15ZM1-20Q12-13 13-2H1Z";
  return <g strokeLinejoin="round">
    <path d={shape} stroke="#23313b" strokeWidth="5"/>
    <path d={shape} stroke="#fff6df" strokeWidth="3.4"/>
    <path d={shape} fill={color}/>
  </g>;
}

/** World-space artwork, centered on the vertex where the piece is built. */
export function TownMark({ city = false, color }: { city?: boolean; color: string }) {
  const shape = city
    ? "M-17 11V-2l5-6h5v-9l7-8 7 8v9h5l5 6v13Z"
    : "M-11 10V-2L0-13 11-2v12Z";
  return (
    <g strokeLinejoin="round" fill="#222e32" aria-hidden="true">
      <path d={shape} fill="#fff6df" stroke="#fff6df" strokeWidth="4.6" />
      <path d={shape} fill={color} stroke="#222e32" strokeWidth="1.7" />
      {city ? <>
        <path d="M-16-2l4.6-5.3H-6V-2ZM16-2l-4.6-5.3H6V-2Z" opacity=".32"/>
        <path d="M-6 10V-16H6V10" fill={color} stroke="#222e32" strokeWidth="1.45" />
        <path d="M-2-9v-2a2 2 0 0 1 4 0v2a2 2 0 0 1-4 0ZM-3.5 11V4a3.5 3.5 0 0 1 7 0v7Z"/>
        <path d="M-13 2h3.5v4.7H-13ZM9.5 2H13v4.7H9.5Z" fill="#fff6df"/>
      </> : <>
        <path d="M-9-2 0-11 9-2" stroke="#fff4cc" strokeOpacity=".62" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        <path d="M-2.6 10V3q0-1 1-1h3.2q1 0 1 1v7Z"/>
      </>}
    </g>
  );
}

export function RobberMark() {
  return (
    <g fill="#23313b" stroke="#fff6df" strokeWidth="1.4">
      <ellipse cx="0" cy="18" rx="14" ry="3.5" fill="#132626" stroke="none" opacity=".22"/>
      <path d="M-13 15C-12 8-5 5-5-5H5C5 6 11 7 13 15Z"/>
      <circle cy="-12" r="8.5"/>
      <path d="M-7.5-4.5h15" stroke="#e7b961" strokeLinecap="round" strokeWidth="2.6"/>
      <rect x="-14" y="13" width="28" height="5" rx="2"/>
    </g>
  );
}
