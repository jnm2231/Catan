export type ResourceIconKind = "lumber" | "brick" | "wool" | "grain" | "ore";
export type BuildingIconKind = "road" | "settlement" | "city" | "dev_card";
export type SectionIconKind = "dice" | "build" | "dev_card" | "trade";

interface ResourceIconProps {
  kind: ResourceIconKind;
  size?: number;
}

/**
 * Illustrated resource icons inspired by classic tabletop iconography:
 * lumber (stacked logs), brick (3D terracotta brick), wool (fluffy fleece),
 * grain (golden wheat sheaf), and ore (faceted rock cluster).
 */
export function ResourceIcon({ kind, size = 28 }: ResourceIconProps) {
  switch (kind) {
    case "lumber":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          aria-hidden="true"
          className="game-icon"
        >
          {/* Back upper log */}
          <path
            d="M11 8 L29 12 A4 4.5 0 0 1 28 20 L10 16 Z"
            fill="#8b5529"
            stroke="#42250e"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <ellipse
            cx="10.5"
            cy="12"
            rx="4.2"
            ry="4.6"
            fill="#e4c391"
            stroke="#42250e"
            strokeWidth="1.5"
          />
          <circle cx="10.5" cy="12" r="1.8" fill="none" stroke="#9e6d3b" strokeWidth="0.9" />

          {/* Bottom right log */}
          <path
            d="M15 17 L32 21 A4 4.5 0 0 1 31 29 L14 25 Z"
            fill="#7a4821"
            stroke="#42250e"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <ellipse
            cx="14.5"
            cy="21"
            rx="4.2"
            ry="4.6"
            fill="#dfba84"
            stroke="#42250e"
            strokeWidth="1.5"
          />
          <circle cx="14.5" cy="21" r="1.8" fill="none" stroke="#9e6d3b" strokeWidth="0.9" />

          {/* Bottom left foreground log */}
          <path
            d="M7 18 L24 22 A4.2 4.6 0 0 1 23 30 L6 26 Z"
            fill="#9b6130"
            stroke="#42250e"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <ellipse
            cx="6.5"
            cy="22"
            rx="4.4"
            ry="4.8"
            fill="#edd0a3"
            stroke="#42250e"
            strokeWidth="1.5"
          />
          <circle cx="6.5" cy="22" r="1.9" fill="none" stroke="#a6723f" strokeWidth="1" />
        </svg>
      );

    case "brick":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          aria-hidden="true"
          className="game-icon"
        >
          {/* Top face */}
          <polygon
            points="5,15 17,8 31,14 19,21"
            fill="#de7854"
            stroke="#5a2414"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Left front face */}
          <polygon
            points="5,15 19,21 19,30 5,24"
            fill="#c25232"
            stroke="#5a2414"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Right side face */}
          <polygon
            points="19,21 31,14 31,23 19,30"
            fill="#98391e"
            stroke="#5a2414"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Subtle top bevel highlight */}
          <ellipse cx="14" cy="14" rx="2.2" ry="0.9" fill="#f0a082" opacity="0.7" />
          <ellipse cx="21" cy="15.5" rx="2" ry="0.8" fill="#f0a082" opacity="0.6" />
        </svg>
      );

    case "wool":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          aria-hidden="true"
          className="game-icon"
        >
          {/* Soft shadow under fleece */}
          <ellipse cx="18" cy="28" rx="11" ry="2.6" fill="#9fb296" opacity="0.45" />
          {/* Outer fluffy cloud silhouette */}
          <path
            d="M10.5 26 C6.5 26 4.5 23 5.2 19.5 C4.2 16.2 6.8 13 10.2 13.2 C11.5 9.2 15.8 7.5 19.5 9.5 C23 7.8 27.5 9.8 27.8 13.8 C31.2 14.5 32.5 18.2 30.8 21.2 C31.5 24.4 28.8 26.5 25.5 26 Z"
            fill="#fcfbf7"
            stroke="#4c5749"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Inner puff curl details */}
          <path
            d="M12.5 16.5 A3.2 3.2 0 0 1 18 15.2 M20.5 16 A3 3 0 0 1 25 18.2 M11 22 A3.5 2.8 0 0 0 17 22.8 M19.5 22.5 A3.2 2.8 0 0 0 25 22"
            fill="none"
            stroke="#c9c7ba"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      );

    case "grain":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          aria-hidden="true"
          className="game-icon"
        >
          {/* Stems fanning from bound waist */}
          <g stroke="#8e5e10" strokeWidth="1.6" strokeLinecap="round">
            <path d="M18 31 L18 10" />
            <path d="M16 30 Q15 21 10 11" fill="none" />
            <path d="M20 30 Q21 21 26 11" fill="none" />
          </g>
          {/* Golden wheat ears */}
          <g fill="#ebb12d" stroke="#754b07" strokeWidth="1.15">
            {/* Center stalk */}
            <ellipse cx="18" cy="8.5" rx="2.2" ry="3.8" />
            <ellipse cx="15.8" cy="12.5" rx="2" ry="3.2" transform="rotate(-24 15.8 12.5)" />
            <ellipse cx="20.2" cy="12.5" rx="2" ry="3.2" transform="rotate(24 20.2 12.5)" />
            <ellipse cx="15.6" cy="17" rx="2" ry="3" transform="rotate(-28 15.6 17)" />
            <ellipse cx="20.4" cy="17" rx="2" ry="3" transform="rotate(28 20.4 17)" />
            {/* Side stalks */}
            <ellipse cx="10.2" cy="11.8" rx="1.9" ry="3.3" transform="rotate(-18 10.2 11.8)" />
            <ellipse cx="25.8" cy="11.8" rx="1.9" ry="3.3" transform="rotate(18 25.8 11.8)" />
            <ellipse cx="11.4" cy="16.5" rx="1.9" ry="2.9" transform="rotate(-22 11.4 16.5)" />
            <ellipse cx="24.6" cy="16.5" rx="1.9" ry="2.9" transform="rotate(22 24.6 16.5)" />
          </g>
          {/* Twine tie */}
          <rect
            x="14.2"
            y="22.5"
            width="7.6"
            height="2.8"
            rx="1.2"
            fill="#b86b24"
            stroke="#59320a"
            strokeWidth="1.1"
          />
        </svg>
      );

    case "ore":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          aria-hidden="true"
          className="game-icon"
        >
          {/* Back boulder */}
          <polygon
            points="12,17 17,7 25,9 28,18 21,23 13,22"
            fill="#88929c"
            stroke="#343b42"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <polygon points="17,7 25,9 21,15 15,13" fill="#aeb8c2" />

          {/* Left foreground boulder */}
          <polygon
            points="5,26 8,16 16,15 19,23 14,29 7,29"
            fill="#6d7680"
            stroke="#343b42"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <polygon points="8,16 16,15 13,21 7,21" fill="#9aa4ae" />

          {/* Right foreground boulder */}
          <polygon
            points="17,28 20,19 28,18 32,25 27,30 19,30"
            fill="#7a848e"
            stroke="#343b42"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <polygon points="20,19 28,18 25,23 19,23" fill="#a7b1bb" />
        </svg>
      );
  }
}

interface BuildingIconProps {
  kind: BuildingIconKind;
  size?: number;
}

export function BuildingIcon({ kind, size = 24 }: BuildingIconProps) {
  switch (kind) {
    case "road":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 28 28"
          aria-hidden="true"
          className="game-icon"
        >
          <polygon
            points="4,18 20,8 24,11 8,21"
            fill="#c98544"
            stroke="#4f2c11"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <polygon
            points="4,18 8,21 8,23.5 4,20.5"
            fill="#8c5422"
            stroke="#4f2c11"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <polygon
            points="8,21 24,11 24,13.5 8,23.5"
            fill="#a3652d"
            stroke="#4f2c11"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "settlement":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 28 28"
          aria-hidden="true"
          className="game-icon"
        >
          <polygon
            points="5,13 14,5 23,13 21,13 21,23 7,23 7,13"
            fill="#d9a15b"
            stroke="#4f2c11"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <polygon
            points="4,13.5 14,4.5 24,13.5 21.5,14.5 14,7.8 6.5,14.5"
            fill="#b85432"
            stroke="#4f2c11"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <rect
            x="11.5"
            y="16.5"
            width="5"
            height="6.5"
            rx="0.8"
            fill="#693b17"
          />
        </svg>
      );

    case "city":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 28 28"
          aria-hidden="true"
          className="game-icon"
        >
          <path
            d="M5 10 L5 7 L8 7 L8 10 L10 10 L10 6 L13 6 L13 8.5 L15 8.5 L15 6 L18 6 L18 10 L20 10 L20 7 L23 7 L23 23 L5 23 Z"
            fill="#b8844c"
            stroke="#4a2b10"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="8.5" y="13" width="3.5" height="4" rx="0.6" fill="#4a2b10" />
          <path d="M13 23 L13 17.5 A2.5 2.5 0 0 1 18 17.5 L18 23 Z" fill="#5e3717" />
        </svg>
      );

    case "dev_card":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 28 28"
          aria-hidden="true"
          className="game-icon"
        >
          <rect
            x="4"
            y="6"
            width="13"
            height="17"
            rx="2"
            transform="rotate(-8 10.5 14.5)"
            fill="#e3cfa4"
            stroke="#5a4526"
            strokeWidth="1.3"
          />
          <rect
            x="10"
            y="5"
            width="13"
            height="18"
            rx="2"
            fill="#fbf4e2"
            stroke="#5a4526"
            strokeWidth="1.5"
          />
          <polygon
            points="16.5,10 19.5,14 16.5,18 13.5,14"
            fill="#c28e33"
            stroke="#5a4526"
            strokeWidth="1"
          />
        </svg>
      );
  }
}

interface SectionIconProps {
  kind: SectionIconKind;
  size?: number;
}

export function SectionIcon({ kind, size = 18 }: SectionIconProps) {
  switch (kind) {
    case "dice":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="game-icon">
          <rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="4"
            fill="#fffdf7"
            stroke="#5c4727"
            strokeWidth="1.8"
          />
          <circle cx="8" cy="8" r="1.7" fill="#1e242b" />
          <circle cx="16" cy="8" r="1.7" fill="#1e242b" />
          <circle cx="12" cy="12" r="1.7" fill="#1e242b" />
          <circle cx="8" cy="16" r="1.7" fill="#1e242b" />
          <circle cx="16" cy="16" r="1.7" fill="#1e242b" />
        </svg>
      );

    case "build":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="game-icon">
          <rect x="3" y="13" width="8.5" height="6" rx="1" fill="#c25232" stroke="#5a2414" strokeWidth="1.4" />
          <rect x="12.5" y="13" width="8.5" height="6" rx="1" fill="#d96b45" stroke="#5a2414" strokeWidth="1.4" />
          <rect x="7.5" y="6" width="9" height="6" rx="1" fill="#e07b55" stroke="#5a2414" strokeWidth="1.4" />
        </svg>
      );

    case "dev_card":
      return <BuildingIcon kind="dev_card" size={size} />;

    case "trade":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="game-icon">
          <path
            d="M4 9 H18 M14 5 L18 9 L14 13"
            fill="none"
            stroke="#364857"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M20 16 H6 M10 12 L6 16 L10 20"
            fill="none"
            stroke="#c25432"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

interface PipPoint {
  cx: number;
  cy: number;
}

function getDiePips(value: number): readonly PipPoint[] {
  switch (value) {
    case 1:
      return [{ cx: 24, cy: 24 }];
    case 2:
      return [
        { cx: 14, cy: 14 },
        { cx: 34, cy: 34 },
      ];
    case 3:
      return [
        { cx: 13.5, cy: 13.5 },
        { cx: 24, cy: 24 },
        { cx: 34.5, cy: 34.5 },
      ];
    case 4:
      return [
        { cx: 14, cy: 14 },
        { cx: 34, cy: 14 },
        { cx: 14, cy: 34 },
        { cx: 34, cy: 34 },
      ];
    case 5:
      return [
        { cx: 13.5, cy: 13.5 },
        { cx: 34.5, cy: 13.5 },
        { cx: 24, cy: 24 },
        { cx: 13.5, cy: 34.5 },
        { cx: 34.5, cy: 34.5 },
      ];
    default:
      return [
        { cx: 14, cy: 12.5 },
        { cx: 34, cy: 12.5 },
        { cx: 14, cy: 24 },
        { cx: 34, cy: 24 },
        { cx: 14, cy: 35.5 },
        { cx: 34, cy: 35.5 },
      ];
  }
}

/**
 * Tactile ivory die with real pips (1-6) and screen-reader/test-accessible digit text.
 */
export function PipDieFace({
  value,
  hideSrText = false,
  muted = false,
}: {
  value: number;
  hideSrText?: boolean;
  muted?: boolean;
}) {
  const pips = getDiePips(value);
  return (
    <span
      className={`die-pip-tile ${muted ? "is-muted" : ""}`}
      title={muted ? "Sin tirada aún" : `Dado: ${value}`}
    >
      <svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true">
        <rect
          x="2"
          y="2"
          width="44"
          height="44"
          rx="10"
          fill={muted ? "#dfe3e7" : "#fbf6e8"}
          stroke={muted ? "#aeb6bf" : "#b8a57e"}
          strokeWidth="2"
        />
        <rect
          x="3.5"
          y="3.5"
          width="41"
          height="41"
          rx="8.5"
          fill="none"
          stroke={muted ? "#eef1f4" : "#ffffff"}
          strokeWidth="1.2"
          opacity={muted ? "0.6" : "0.85"}
        />
        <path
          d="M5 36 Q24 44 43 36 L43 38 A8 8 0 0 1 35 44 L13 44 A8 8 0 0 1 5 38 Z"
          fill={muted ? "#c4cbd2" : "#e7dac0"}
          opacity="0.55"
        />
        {pips.map((p, idx) => (
          <circle
            key={idx}
            cx={p.cx}
            cy={p.cy}
            r="4.1"
            fill={muted ? "#7d8690" : "#1e242b"}
          />
        ))}
      </svg>
      {!hideSrText && <span className="sr-only">{value}</span>}
    </span>
  );
}

/**
 * Maritime port / bank anchor icon for the bottom trade trigger button.
 */
export function AnchorIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="game-icon"
    >
      <circle cx="12" cy="5.5" r="2.2" />
      <line x1="12" y1="7.7" x2="12" y2="19.5" />
      <line x1="8.2" y1="11" x2="15.8" y2="11" />
      <path d="M5.5 14.5 C5.5 18.2 8.4 20 12 20 C15.6 20 18.5 18.2 18.5 14.5" />
      <polyline points="4.3 15.8 5.5 14 7 15.5" />
      <polyline points="17 15.5 18.5 14 19.7 15.8" />
    </svg>
  );
}
