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

function PortResourceIcon({ kind }: { kind: PortKind }) {
  switch (kind) {
    case "lumber":
      return (
        <g transform="translate(8, 0)">
          <polygon points="0,-5 -4.5,2.5 4.5,2.5" fill="#276e49" />
          <rect x="-1" y="2.5" width="2" height="2.5" fill="#5c3d28" />
        </g>
      );
    case "brick":
      return (
        <g transform="translate(8, 0)">
          <rect x="-5" y="-3.5" width="10" height="7" rx="1" fill="#b85a3a" />
          <line x1="-5" y1="0" x2="5" y2="0" stroke="#f8f2e4" strokeWidth="0.9" />
          <line x1="0" y1="-3.5" x2="0" y2="0" stroke="#f8f2e4" strokeWidth="0.9" />
          <line x1="-2.5" y1="0" x2="-2.5" y2="3.5" stroke="#f8f2e4" strokeWidth="0.9" />
          <line x1="2.5" y1="0" x2="2.5" y2="3.5" stroke="#f8f2e4" strokeWidth="0.9" />
        </g>
      );
    case "wool":
      return (
        <g transform="translate(8, 0)">
          <circle cx="-2.2" cy="0.5" r="2.6" fill="#79ac54" />
          <circle cx="2" cy="0.5" r="2.6" fill="#79ac54" />
          <circle cx="0" cy="-1.8" r="2.7" fill="#8cc063" />
        </g>
      );
    case "grain":
      return (
        <g transform="translate(8, 0)" stroke="#c78a14" strokeWidth="1.3" strokeLinecap="round">
          <line x1="0" y1="4.5" x2="0" y2="-4.5" />
          <path d="M0,-1 L-3,-3.5 M0,1.5 L-3,-1 M0,-1 L3,-3.5 M0,1.5 L3,-1" />
        </g>
      );
    case "ore":
      return (
        <g transform="translate(8, 0)">
          <polygon points="-4,3.5 -1.5,-4 1.5,-1 4,3.5" fill="#5b6673" />
          <polygon points="-1.5,-4 0,-2 1.5,-1 0.5,3.5 -4,3.5" fill="#7c8896" />
        </g>
      );
    case "generic":
      return (
        <g transform="translate(8, 0)">
          <circle cx="0" cy="0" r="4.2" fill="none" stroke="#1c4c6b" strokeWidth="1.2" />
          <polygon points="0,-3.2 1.1,0 0,3.2 -1.1,0" fill="#c25432" />
        </g>
      );
  }
}

/**
 * Illustrated tabletop harbor asset connecting both coastal vertices (pA, pB)
 * with angled wooden plank piers, pilings, a moored merchant sailboat, and an
 * upright timber-framed ratio plaque.
 */
export function PortAsset({ id, kind, pA, pB, seaCenter }: PortAssetProps) {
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
        <rect
          x="-19"
          y="-10.5"
          width="38"
          height="21"
          rx="6"
          fill="#f8f2e4"
          stroke="#5c3b1e"
          strokeWidth="1.8"
        />
        <text
          x="-6.5"
          y="3.5"
          textAnchor="middle"
          fontSize="10"
          fontWeight="800"
          fill="#1f2428"
        >
          {PORT_RATIO[kind]}
        </text>
        <PortResourceIcon kind={kind} />
      </g>
    </g>
  );
}
