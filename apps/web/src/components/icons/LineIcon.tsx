const strokes = {
  back: "M20 12H4m7-7-7 7 7 7",
  next: "M4 12h16m-7-7 7 7-7 7",
  close: "M5 5l14 14M5 19 19 5",
  check: "m4 12 5 5L20 6",
  plus: "M4 12h16M12 4v16",
  minus: "M4 12h16",
  copy: "M8 8h12v13H8zM4 16V3h12",
  link: "m10 14 4-4M7 11 4 14a4.25 4.25 0 0 0 6 6l4-4a4.3 4.3 0 0 0 0-6m3 3 3-3a4.25 4.25 0 0 0-6-6l-4 4a4.3 4.3 0 0 0 0 6",
  edit: "m4 16-1 5 5-1L21 7l-4-4Zm10-10 4 4",
  crown: "M5 18 2 6l6 4 4-7 4 7 6-4-3 12ZM6 21h12",
  player: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0",
  ship: "M12 2v13M9 5l-6 9h6ZM15 7l5 7h-5ZM2 17h20l-4 4H6Z",
  anchor: "M12 8a3 3 0 1 1 0-6 3 3 0 0 1 0 6Zm0 0v13m-4-10h8M3 14q2 7 9 7t9-7M2 17l1-3 3 1m12 0 3-1 1 3",
  trade: "M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4",
  settings: "M4 6h9m4 0h3M4 12h3m4 0h9M4 18h9m4 0h3M13 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  info: "M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18ZM12 8h.1M11 11h1v5m-1 0h2",
  tools: "M8 3h8m-6 0v7l-6 9q-.6 2 2 2h12q2.6 0 2-2l-6-9V3M7 15h10",
  history: "M3 4v6h6M3 10a9 9 0 1 1 1 7m8-10v5l3 2",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  shrink: "M9 3v6H3m12-6v6h6m0 6h-6v6m-6 0v-6H3",
  fit: "M12 2v5m10 5h-5m-5 10v-5M2 12h5m5-8a8 8 0 1 0 0 16 8 8 0 1 0 0-16Zm0 8h.1",
  resources: "M3 8l9-5 9 5v9l-9 5-9-5ZM3 8l9 5 9-5m-9 5v9M7.5 5.5l9 5",
  knight: "M4 3h16v9q0 6-8 10-8-4-8-10ZM12 3v18M5 9h14",
  dev_card: "M7 3h13v17H7zM4 6v16h13M13.5 7l3 4-3 4-3-4Z",
  dice: "M3 3h18v18H3zM8 8h.4m3.6 4h.4m3.6 4h.4",
  build: "m3 11 9-9 9 9v10h-7v-7h-4v7H3z",
  leave: "M11 3H4v18h7M9 12h12m-5-5 5 5-5 5",
  sound: "M4 9h4l5-5v16l-5-5H4Zm12-1q4 4 0 8m3-11q6 7 0 14",
  muted: "M4 9h4l5-5v16l-5-5H4Zm12 0 6 6m-6 0 6-6",
  menu: "M3 6h18M3 12h18M3 18h18",
} as const;

export type IconName = keyof typeof strokes;

export function LineIcon({ kind, size = 20 }: { kind: IconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none"
      className="game-icon" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={strokes[kind]} />
    </svg>
  );
}
