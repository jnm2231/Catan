import { memo } from "react";
import type { PortKind } from "@catan/engine";
import type { Point2D } from "../../lib/hex-projection.js";

interface PortAssetProps {
  id: string;
  kind: PortKind;
  pA: Point2D;
  pB: Point2D;
  seaCenter: Point2D;
}

const PORT_RATIO: Record<PortKind, string> = {
  generic: "3:1",
  lumber: "2:1",
  brick: "2:1",
  wool: "2:1",
  grain: "2:1",
  ore: "2:1",
};

function PortResourceIcon({ kind }: { kind: Exclude<PortKind, "generic"> }) {
  switch (kind) {
    case "lumber":
      return (
        <g transform="translate(9.5, 0)">
          {/* Stacked wooden logs */}
          <path
            d="M-3,-4 L4,-2.5 A1.6,1.8 0 0 1 3.6,1 L-3.4,-0.5 Z"
            fill="#8b5529"
            stroke="#42250e"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
          <ellipse cx="-3.2" cy="-2.2" rx="1.6" ry="1.8" fill="#e4c391" stroke="#42250e" strokeWidth="0.7" />
          <path
            d="M-4,0.5 L3,2 A1.7,1.9 0 0 1 2.6,5.5 L-4.4,4 Z"
            fill="#9b6130"
            stroke="#42250e"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
          <ellipse cx="-4.2" cy="2.2" rx="1.7" ry="1.9" fill="#edd0a3" stroke="#42250e" strokeWidth="0.7" />
        </g>
      );
    case "brick":
      return (
        <g transform="translate(9.5, 0)">
          {/* 3D isometric terracotta brick */}
          <polygon
            points="-5,-0.5 0,-3.5 5,-1 0,2"
            fill="#de7854"
            stroke="#5a2414"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
          <polygon
            points="-5,-0.5 0,2 0,5.2 -5,2.7"
            fill="#c25232"
            stroke="#5a2414"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
          <polygon
            points="0,2 5,-1 5,2.2 0,5.2"
            fill="#98391e"
            stroke="#5a2414"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
        </g>
      );
    case "wool":
      return (
        <g transform="translate(9.5, 0)">
          {/* Fluffy white wool fleece cloud */}
          <path
            d="M-3.5,3.8 C-5.2,3.8 -6,2.4 -5.4,1 C-5.8,-0.5 -4.4,-1.8 -3,-1.7 C-2.4,-3.4 -0.4,-4.2 1,-3.2 C2.6,-3.8 4.4,-2.8 4.4,-1.1 C5.8,-0.7 6,1 5.2,2.2 C5.4,3.5 4.2,4 2.8,3.8 Z"
            fill="#ffffff"
            stroke="#4c5749"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
        </g>
      );
    case "grain":
      return (
        <g transform="translate(9.5, 0)">
          {/* Golden wheat sheaf */}
          <g stroke="#8e5e10" strokeWidth="0.85" strokeLinecap="round">
            <path d="M0,5 L0,-3.5" />
            <path d="M-0.7,4.5 Q-1,0.5 -3,-3" fill="none" />
            <path d="M0.7,4.5 Q1,0.5 3,-3" fill="none" />
          </g>
          <g fill="#ebb12d" stroke="#754b07" strokeWidth="0.55">
            <ellipse cx="0" cy="-3.8" rx="1.1" ry="1.8" />
            <ellipse cx="-2.2" cy="-2.1" rx="1" ry="1.5" transform="rotate(-22 -2.2 -2.1)" />
            <ellipse cx="2.2" cy="-2.1" rx="1" ry="1.5" transform="rotate(22 2.2 -2.1)" />
            <ellipse cx="-1.6" cy="0.3" rx="1" ry="1.4" transform="rotate(-25 -1.6 0.3)" />
            <ellipse cx="1.6" cy="0.3" rx="1" ry="1.4" transform="rotate(25 1.6 0.3)" />
          </g>
        </g>
      );
    case "ore":
      return (
        <g transform="translate(9.5, 0)">
          {/* Clustered faceted grey ore boulders */}
          <polygon
            points="-2,-0.5 0,-4.5 3.5,-3 4.5,0.5 1.5,2"
            fill="#88929c"
            stroke="#343b42"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
          <polygon
            points="-5,3.5 -3.5,-0.5 0,-1 1,2.5 -1,4.5 -4.2,4.5"
            fill="#6d7680"
            stroke="#343b42"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
          <polygon
            points="0.2,4 1.5,0.8 4.8,0.8 5.6,3.2 3.8,4.8 0.8,4.8"
            fill="#9aa4ae"
            stroke="#343b42"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
        </g>
      );
  }
}

/**
 * Illustrated tabletop harbor asset connecting both coastal vertices (pA, pB)
 * with angled wooden plank piers, pilings, a moored merchant sailboat, and an
 * upright timber-framed ratio plaque.
 */
export const PortAsset = memo(function PortAsset({
  id,
  kind,
  pA,
  pB,
  seaCenter,
}: PortAssetProps) {
  const midX = (pA.x + pB.x) / 2;
  const midY = (pA.y + pB.y) / 2;

  const rawOutX = seaCenter.x - midX;
  const rawOutY = seaCenter.y - midY;
  const outLen = Math.hypot(rawOutX, rawOutY) || 1;
  const outX = rawOutX / outLen;
  const outY = rawOutY / outLen;

  // Dock junction sits 18 units into the sea; plaque sits cleanly at 32 units
  const dockCenterX = midX + outX * 18;
  const dockCenterY = midY + outY * 18;
  const dockA = {
    x: dockCenterX + (pA.x - midX) * 0.36,
    y: dockCenterY + (pA.y - midY) * 0.36,
  };
  const dockB = {
    x: dockCenterX + (pB.x - midX) * 0.36,
    y: dockCenterY + (pB.y - midY) * 0.36,
  };

  // Start piers slightly inset from vertices so settlement rings remain legible
  const startA = {
    x: pA.x + (dockA.x - pA.x) * 0.14,
    y: pA.y + (dockA.y - pA.y) * 0.14,
  };
  const startB = {
    x: pB.x + (dockB.x - pB.x) * 0.14,
    y: pB.y + (dockB.y - pB.y) * 0.14,
  };

  const plaqueX = midX + outX * 32;
  const plaqueY = midY + outY * 32;
  const boatX = midX + outX * 16;
  const boatY = midY + outY * 16;

  return (
    <g data-port-id={id}>
      {/* Sombra sutil del muelle sobre el agua */}
      <g opacity="0.28" stroke="#061621" strokeWidth="7" strokeLinecap="round">
        <line x1={startA.x + 1.5} y1={startA.y + 2} x2={dockA.x + 1.5} y2={dockA.y + 2} />
        <line x1={startB.x + 1.5} y1={startB.y + 2} x2={dockB.x + 1.5} y2={dockB.y + 2} />
        <line x1={dockA.x + 1.5} y1={dockA.y + 2} x2={dockB.x + 1.5} y2={dockB.y + 2} />
      </g>

      {/* Pasarelas de madera conectando ambos vértices costeros */}
      <g stroke="#5c3b1e" strokeWidth="6.2" strokeLinecap="round">
        <line x1={startA.x} y1={startA.y} x2={dockA.x} y2={dockA.y} />
        <line x1={startB.x} y1={startB.y} x2={dockB.x} y2={dockB.y} />
        <line x1={dockA.x} y1={dockA.y} x2={dockB.x} y2={dockB.y} />
      </g>
      <g stroke="#c69758" strokeWidth="3.8" strokeLinecap="round">
        <line x1={startA.x} y1={startA.y} x2={dockA.x} y2={dockA.y} />
        <line x1={startB.x} y1={startB.y} x2={dockB.x} y2={dockB.y} />
        <line x1={dockA.x} y1={dockA.y} x2={dockB.x} y2={dockB.y} />
      </g>

      {/* Pilotes de madera */}
      <g fill="#4a2e14" stroke="#e5c795" strokeWidth="0.7">
        <circle cx={startA.x} cy={startA.y} r="2.2" />
        <circle cx={startB.x} cy={startB.y} r="2.2" />
        <circle cx={dockA.x} cy={dockA.y} r="2.4" />
        <circle cx={dockB.x} cy={dockB.y} r="2.4" />
      </g>

      {/* Barco mercante estilizado atracado en el embarcadero */}
      <g transform={`translate(${boatX.toFixed(2)}, ${boatY.toFixed(2)})`} aria-hidden="true">
        <path
          d="M-9,5 Q0,8.5 9,5"
          fill="none"
          stroke="#75b9de"
          strokeWidth="1.3"
          strokeLinecap="round"
          opacity="0.7"
        />
        <path
          d="M-8,1 L8,1 L5.5,5 L-5.5,5 Z"
          fill="#6d4321"
          stroke="#2f1c0c"
          strokeWidth="0.9"
        />
        <line x1="0" y1="1" x2="0" y2="-10" stroke="#3b220f" strokeWidth="1.2" />
        <polygon points="0.6,-9.5 7,-1 0.6,-0.5" fill="#f8f2e4" stroke="#b89f72" strokeWidth="0.6" />
        <polygon points="-0.6,-8 -5.5,-1.2 -0.6,-1" fill="#efe2c4" stroke="#b89f72" strokeWidth="0.5" />
      </g>

      {/* Cartel integrado de intercambio del puerto (siempre horizontal y legible) */}
      <g transform={`translate(${plaqueX.toFixed(2)}, ${plaqueY.toFixed(2)})`}>
        {kind === "generic" ? (
          <>
            <rect
              x="-15"
              y="-10.5"
              width="30"
              height="21"
              rx="6"
              fill="#f8f2e4"
              stroke="#5c3b1e"
              strokeWidth="1.8"
            />
            <text
              x="0"
              y="3.5"
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="800"
              fill="#1f2428"
            >
              {PORT_RATIO[kind]}
            </text>
          </>
        ) : (
          <>
            <rect
              x="-20"
              y="-10.5"
              width="40"
              height="21"
              rx="6"
              fill="#f8f2e4"
              stroke="#5c3b1e"
              strokeWidth="1.8"
            />
            <text
              x="-7.5"
              y="3.5"
              textAnchor="middle"
              fontSize="10"
              fontWeight="800"
              fill="#1f2428"
            >
              {PORT_RATIO[kind]}
            </text>
            <PortResourceIcon kind={kind} />
          </>
        )}
      </g>
    </g>
  );
});
