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
