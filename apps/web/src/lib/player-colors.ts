import { PLAYER_COLORS, type PlayerColor } from "@catan/protocol";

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
    hex: "#e65332",
    ink: "#ffffff",
    shape: "circle",
  },
  navy: {
    id: "navy",
    label: "Azul marino",
    hex: "#3185cd",
    ink: "#ffffff",
    shape: "square",
  },
  gold: {
    id: "gold",
    label: "Dorado",
    hex: "#f7b91e",
    ink: "#1f2428",
    shape: "triangle",
  },
  forest: {
    id: "forest",
    label: "Bosque",
    hex: "#60ac64",
    ink: "#ffffff",
    shape: "diamond",
  },
  plum: {
    id: "plum",
    label: "Ciruela",
    hex: "#b476c2",
    ink: "#ffffff",
    shape: "hex",
  },
  teal: {
    id: "teal",
    label: "Turquesa",
    hex: "#2bc4c8",
    ink: "#ffffff",
    shape: "star",
  },
};

export function asPlayerColor(value: string | undefined): PlayerColor {
  return PLAYER_COLORS.find((color) => color === value) ?? "terracotta";
}
