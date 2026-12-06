import type { PlayerColor } from "@catan/protocol";

export interface PlayerColorMeta {
  readonly id: PlayerColor;
  readonly label: string;
  readonly hex: string;
  readonly ink: string;
  readonly shape: "circle" | "square" | "triangle" | "diamond" | "hex" | "star";
}

export const PLAYER_COLOR_META: Record<PlayerColor, PlayerColorMeta> = {
  terracotta: {
    id: "terracotta",
    label: "Terracota",
    hex: "#c2442c",
    ink: "#ffffff",
    shape: "circle",
  },
  navy: {
    id: "navy",
    label: "Azul marino",
    hex: "#1d4e89",
    ink: "#ffffff",
    shape: "square",
  },
  gold: {
    id: "gold",
    label: "Dorado",
    hex: "#d6921a",
    ink: "#1f2428",
    shape: "triangle",
  },
  forest: {
    id: "forest",
    label: "Bosque",
    hex: "#276e49",
    ink: "#ffffff",
    shape: "diamond",
  },
  plum: {
    id: "plum",
    label: "Ciruela",
    hex: "#73377a",
    ink: "#ffffff",
    shape: "hex",
  },
  teal: {
    id: "teal",
    label: "Turquesa",
    hex: "#157a7c",
    ink: "#ffffff",
    shape: "star",
  },
};

/** Adjusts a #rrggbb hex color by delta in [-1, 1] for 2.5D facet shading. */
export function shadeHexColor(hex: string, delta: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) {
    return hex;
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const mix = (channel: number): number => {
    const target = delta >= 0 ? 255 : 0;
    const amount = Math.min(1, Math.abs(delta));
    return Math.round(channel + (target - channel) * amount);
  };
  return `#${[mix(r), mix(g), mix(b)]
    .map((c) => c.toString(16).padStart(2, "0"))
    .join("")}`;
}
