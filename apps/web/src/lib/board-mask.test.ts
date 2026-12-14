import { describe, expect, it } from "vitest";
import { buildBoardSoftClipMask } from "./board-mask.js";

function extractStopPositions(gradient: string): number[] {
  return Array.from(gradient.matchAll(/(\d+(?:\.\d+)?)px/g), (match) => Number(match[1]));
}

describe("buildBoardSoftClipMask", () => {
  it("creates vertical and horizontal gradient masks for desktop viewports", () => {
    const result = buildBoardSoftClipMask({
      areaWidth: 1366,
      areaHeight: 768,
      leftEdge: 230,
      rightEdge: 1136,
      topEdge: 63,
      bottomEdge: 664,
      leftBleed: 8,
      rightBleed: 8,
      topBleed: 7,
      bottomBleed: 7,
      fadeHorizontal: true,
    });

    expect(result).not.toBeNull();
    expect(result!.topZero).toBe(56);
    expect(result!.bottomZero).toBe(671);
    expect(result!.leftZero).toBe(222);
    expect(result!.rightZero).toBe(1144);
    expect(result!.fadePxY).toBe(42);
    expect(result!.fadePxX).toBe(48);
    expect(result!.maskImageY).toMatch(/^linear-gradient\(to bottom, /);
    expect(result!.maskImageX).toMatch(/^linear-gradient\(to right, /);
    expect(result!.maskImage).toBe(`${result!.maskImageY}, ${result!.maskImageX}`);

    for (const [gradient, span] of [
      [result!.maskImageY, 768],
      [result!.maskImageX!, 1366],
    ] as const) {
      const positions = extractStopPositions(gradient);
      expect(positions[0]).toBe(0);
      expect(positions.at(-1)).toBe(span);
      for (let i = 1; i < positions.length; i += 1) {
        expect(positions[i]!).toBeGreaterThanOrEqual(positions[i - 1]!);
      }
    }
  });

  it("keeps mobile portrait single-axis so edge ports stay crisp", () => {
    const result = buildBoardSoftClipMask({
      areaWidth: 390,
      areaHeight: 844,
      leftEdge: 0,
      rightEdge: 390,
      topEdge: 125,
      bottomEdge: 575,
      topBleed: 3,
      bottomBleed: 0,
      fadeHorizontal: false,
    });

    expect(result).not.toBeNull();
    expect(result!.maskImageX).toBeNull();
    expect(result!.maskImage).toBe(result!.maskImageY);
    expect(result!.topZero).toBe(122);
    expect(result!.bottomZero).toBe(575);
    expect(result!.leftBleed).toBe(0);
    expect(result!.rightBleed).toBe(0);
    expect(result!.fadePxY).toBeGreaterThanOrEqual(24);
    expect(result!.fadePxY).toBeLessThanOrEqual(36);
  });

  it("applies compact dual-axis fades on mobile landscape viewports", () => {
    const result = buildBoardSoftClipMask({
      areaWidth: 800,
      areaHeight: 260,
      leftEdge: 185,
      rightEdge: 615,
      topEdge: 2,
      bottomEdge: 255,
      leftBleed: 2,
      rightBleed: 2,
      topBleed: 24,
      bottomBleed: 24,
      fadeHorizontal: true,
    });

    expect(result).not.toBeNull();
    expect(result!.topZero).toBe(0);
    expect(result!.bottomZero).toBe(260);
    expect(result!.leftZero).toBe(183);
    expect(result!.rightZero).toBe(617);
    expect(result!.topBleed).toBe(2);
    expect(result!.bottomBleed).toBe(5);
    expect(result!.leftBleed).toBe(2);
    expect(result!.rightBleed).toBe(2);
    expect(result!.fadePxY).toBe(18);
    expect(result!.fadePxX).toBe(24);
    expect(result!.maskImageY).toContain("rgb(0 0 0 / 0) 0px");
    expect(result!.maskImageY).toContain("rgb(0 0 0 / 0) 260px");
    expect(result!.maskImageX).toContain("rgb(0 0 0 / 0) 183px");
    expect(result!.maskImageX).toContain("rgb(0 0 0 / 0) 617px");
  });

  it("caps fade width on ultra-short viewports so ramps never cross", () => {
    const result = buildBoardSoftClipMask({
      areaWidth: 100,
      areaHeight: 80,
      leftEdge: 10,
      rightEdge: 90,
      topEdge: 10,
      bottomEdge: 70,
      fadeHorizontal: true,
    });

    expect(result).not.toBeNull();
    expect(result!.fadePxY).toBeLessThanOrEqual(60 * 0.22 + 0.001);
    expect(result!.fadePxX).toBeLessThanOrEqual(80 * 0.22 + 0.001);
    for (const gradient of [result!.maskImageY, result!.maskImageX!]) {
      const positions = extractStopPositions(gradient);
      for (let i = 1; i < positions.length; i += 1) {
        expect(positions[i]!).toBeGreaterThanOrEqual(positions[i - 1]!);
      }
    }
  });

  it("returns null for degenerate dimensions", () => {
    expect(buildBoardSoftClipMask({ areaHeight: 0, topEdge: 0, bottomEdge: 0 })).toBeNull();
    expect(buildBoardSoftClipMask({ areaHeight: 500, topEdge: 200, bottomEdge: 200 })).toBeNull();
  });
});
