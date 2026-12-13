import { describe, expect, it } from "vitest";
import { PORT_LABELS_ES, TERRAIN_LABELS_ES } from "../components/board/TerrainArt.js";
import { RESOURCES } from "./resources.js";

describe("resource vocabulary", () => {
  it("uses Piedra in the hand, mountains and port while keeping persisted ore", () => {
    expect(RESOURCES.map((r) => r.label)).toEqual(["Madera", "Arcilla", "Lana", "Trigo", "Piedra"]);
    expect(RESOURCES.at(-1)?.key).toBe("ore");
    expect(TERRAIN_LABELS_ES.mountains).toContain("Piedra");
    expect(PORT_LABELS_ES.ore).toBe("Piedra 2:1");
  });
});
