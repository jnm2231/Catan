import type { ResourceType } from "@catan/engine";
import type { ReactElement } from "react";

/** Common 36-unit drawings for the hand, ports, trade, costs and production. */
const marks: Readonly<Record<ResourceType, ReactElement>> = {
  lumber: (
    <g strokeLinejoin="round">
      <path d="M2 19 10 8l13-6 6 2 6 13-13 12H7Z" fill="#204d37"/>
      <path d="M4 20 24 10M13 21l17-9M9 10l14-7M21 27l13-8" stroke="#e1c276" strokeWidth="1.25"/>
      <path d="M18 13 30 7l4 10-13 7Z" fill="#326846"/>
      <path d="M7 16a6.3 6.3 0 1 1 0 12.6A6.3 6.3 0 0 1 7 16M20 16a6.3 6.3 0 1 1 0 12.6A6.3 6.3 0 0 1 20 16M13 5a6.3 6.3 0 1 1 0 12.6A6.3 6.3 0 0 1 13 5" fill="#f3c06e" stroke="#214938" strokeWidth="1.3"/>
      <path d="M7 19a3.3 3.3 0 1 1 0 6.6A3.3 3.3 0 0 1 7 19M20 19a3.3 3.3 0 1 1 0 6.6A3.3 3.3 0 0 1 20 19M13 8a3.3 3.3 0 1 1 0 6.6A3.3 3.3 0 0 1 13 8" fill="none" stroke="#326147" strokeWidth="1.4"/>
    </g>
  ),
  brick: (
    <g strokeLinejoin="round">
      <path d="M7 19v9l12 6 15-6v-9l-12-5Z" fill="#a64d30" stroke="#653828" strokeWidth=".8"/>
      <path d="m19 25 15-6v9l-15 6Z" fill="#c56c41"/>
      <path d="m7 19 15-5 12 5-15 6Z" fill="#f6ad72"/>
      <path d="M2 9v9l12 6 16-7V8L18 2Z" fill="#a3492b" stroke="#653828" strokeWidth=".8"/>
      <path d="m14 15 16-7v9l-16 7Z" fill="#c8673e"/>
      <path d="m2 9 16-7 12 6-16 7Z" fill="#f8a56c"/>
    </g>
  ),
  wool: (
    <g stroke="#645844" strokeWidth="1.45" strokeLinecap="round">
      <path d="M8 28Q2 26 4 20Q0 14 7 11Q8 5 14 6Q19 1 24 6Q31 5 31 12Q36 17 31 22Q31 28 24 29Q20 35 14 30Q9 32 8 28Z" fill="#fff5da"/>
      <path d="M12 14c-8 4 0 13 5 7m0-9c-9 5-1 14 4 7m0-8c-6 4-2 12 3 8q3-2 2-4m-13 10q5-2 6 2m9-16q2 0 3 2" fill="none"/>
    </g>
  ),
  grain: (
    <g>
      <path d="M17 34 8 16m11 18 10-18M18 33V10" fill="none" stroke="#e1a032" strokeWidth="1.9"/>
      <path d="m18 2 2 5-2 5-2-5Zm-1 15-4-3-1-6 4 3Zm2 0 4-3 1-6-4 3Zm-2 7-5-4-1-5 5 3Zm2 0 5-4 1-5-5 3Z" fill="#edae3b"/>
      <path d="m2 17 5 2 3 5-6-2Zm3 7 6 2 3 5-6-2Zm29-7-5 2-3 5 6-2Zm-3 7-6 2-3 5 6-2ZM5 9l4 4 1 5-4-3Zm26 0-4 4-1 5 4-3Z" fill="#cd831a"/>
      <path d="m18 3 1 5-1 2m-5 0 3 4m7-4-3 4M3 18l4 2m25-2-4 2" fill="none" stroke="#ffda79"/>
    </g>
  ),
  ore: (
    <g>
      <path d="m13 16 1-6 5-5 9 1 5 6-2 6-13 1Z" fill="#475e6c"/>
      <path d="m14 10 8 2-3 7-6-3Z" fill="#8197a1"/>
      <path d="m14 10 5-5 9 1 3 4-9 3Z" fill="#c4d2d7"/>
      <path d="m1 25 1-6 6-6 10 1 5 8-2 6-13 1Z" fill="#425863"/>
      <path d="m1 25 1-6 10 2-4 8Z" fill="#7e949e"/>
      <path d="m2 19 6-6 10 1 3 5-9 2Z" fill="#d0dbe0"/>
      <path d="m19 28 1-5 5-4 7 1 3 5-2 5-10 1Z" fill="#536976"/>
      <path d="m19 28 1-5 6 2-3 6Z" fill="#8599a5"/>
      <path d="m20 23 5-4 7 1 2 3-8 2Z" fill="#afc1cb"/>
    </g>
  ),
};

export function ResourceMark({ kind }: { kind: ResourceType }) {
  return marks[kind];
}

export function ResourceIcon({ kind, size = 28 }: { kind: ResourceType; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" className="game-icon" data-resource={kind}>
      <ResourceMark kind={kind} />
    </svg>
  );
}
