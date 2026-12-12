import type { ResourceType } from "../board/types.js";

/** Wire and saved hand keys stay stable when the display name changes. */
export const RESOURCE_LABELS_ES = {
  lumber: "Madera",
  brick: "Arcilla",
  wool: "Lana",
  grain: "Trigo",
  ore: "Piedra",
} as const satisfies Readonly<Record<ResourceType, string>>;
