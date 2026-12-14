import { describe, expect, it } from "vitest";
import { buildBoardSoftClipMask } from "./board-mask.js";

function extractStopPositions(maskImage: string): number[] {
  return Array.from(maskImage.matchAll(/(\d+(?:\.\d+)?)px/g), (match) => Number(match[1]));
}

describe("buildBoardSoftClipMask", () => {
  it("creates a smooth top and bottom gradient mask for desktop viewports", () => {
    const result = buildBoardSoftClipMask({
      areaHeight: 768,
      topEdge: 63,
      bottomEdge: 664,
      topBleed: 7,
      bottomBleed: 7,
    });

    expect(result).not.toBeNull();
    expect(result!.topZero).toBe(56);
    expect(result!.bottomZero).toBe(671);
    expect(result!.fadePx).toBe(42);
    expect(result!.maskImage).toMatch(/^linear-gradient\(to bottom, /);

    const positions = extractStopPositions(result!.maskImage);
    expect(positions[0]).toBe(0);
    expect(positions.at(-1)).toBe(768);
    // Stop positions must be monotonically non-decreasing.
    for (let i = 1; i < positions.length; i += 1) {
      expect(positions[i]!).toBeGreaterThanOrEqual(positions[i - 1]!);
    }
  });

  it("keeps mobile portrait fades strictly clear of top and bottom HUD overlays", () => {
    const result = buildBoardSoftClipMask({
      areaHeight: 844,
      topEdge: 125,
      bottomEdge: 575,
      topBleed: 3,
      bottomBleed: 0,
    });

    expect(result).not.toBeNull();
    expect(result!.topZero).toBe(122);
    expect(result!.bottomZero).toBe(575);
    expect(result!.topBleed).toBe(3);
    expect(result!.bottomBleed).toBe(0);
    expect(result!.fadePx).toBeGreaterThanOrEqual(24);
    expect(result!.fadePx).toBeLessThanOrEqual(36);
  });

  it("clamps bleed to screen edges on compact mobile landscape viewports", () => {
    const result = buildBoardSoftClipMask({
      areaHeight: 260,
      topEdge: 2,
      bottomEdge: 255,
      topBleed: 24,
      bottomBleed: 24,
    });

    expect(result).not.toBeNull();
    expect(result!.topZero).toBe(0);
    expect(result!.bottomZero).toBe(260);
    expect(result!.topBleed).toBe(2);
    expect(result!.bottomBleed).toBe(5);
    expect(result!.fadePx).toBe(18);
    expect(result!.maskImage).toContain("rgb(0 0 0 / 0) 0px");
    expect(result!.maskImage).toContain("rgb(0 0 0 / 0) 260px");
  });

  it("caps fade width on ultra-short viewports so top and bottom ramps never cross", () => {
    const result = buildBoardSoftClipMask({
      areaHeight: 80,
      topEdge: 10,
      bottomEdge: 70,
    });

    expect(result).not.toBeNull();
    expect(result!.fadePx).toBeLessThanOrEqual(60 * 0.22 + 0.001);
    const positions = extractStopPositions(result!.maskImage);
    for (let i = 1; i < positions.length; i += 1) {
      expect(positions[i]!).toBeGreaterThanOrEqual(positions[i - 1]!);
    }
  });

  it("returns null for degenerate dimensions", () => {
    expect(buildBoardSoftClipMask({ areaHeight: 0, topEdge: 0, bottomEdge: 0 })).toBeNull();
    expect(buildBoardSoftClipMask({ areaHeight: 500, topEdge: 200, bottomEdge: 200 })).toBeNull();
  });
});
