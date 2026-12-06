import { describe, expect, it } from "vitest";
import {
  edgeId,
  getHexEdges,
  getHexNeighbors,
  getHexVertices,
  hexDistance,
  hexId,
  vertexId,
} from "./axial.js";

describe("@catan/geometry axial canonical identifiers", () => {
  it("produces unique canonical hex IDs and 6 neighbors", () => {
    const center = { q: 0, r: 0 };
    expect(hexId(center)).toBe("H:0,0");

    const neighbors = getHexNeighbors(center);
    expect(neighbors).toHaveLength(6);
    for (const neighbor of neighbors) {
      expect(hexDistance(center, neighbor)).toBe(1);
    }
  });

  it("shares identical canonical VertexIds across adjacent hexes", () => {
    const hCenter = getHexVertices({ q: 0, r: 0 });
    const hNorthEast = getHexVertices({ q: 1, r: -1 });
    const hNorthWest = getHexVertices({ q: 0, r: -1 });

    // Top vertex N of (0,0) must match SE corner of NW neighbor (0,-1)
    // and SW corner of NE neighbor (1,-1)
    const topCenter = vertexId({ q: 0, r: 0 }, "N");
    expect(hCenter).toContain(topCenter);
    expect(hNorthEast).toContain(topCenter);
    expect(hNorthWest).toContain(topCenter);
  });

  it("shares identical canonical EdgeIds across adjacent hexes", () => {
    const eCenter = getHexEdges({ q: 0, r: 0 });
    const eEast = getHexEdges({ q: 1, r: 0 });
    const eNorthEast = getHexEdges({ q: 1, r: -1 });

    const sharedEast = edgeId({ q: 0, r: 0 }, "E");
    const sharedNE = edgeId({ q: 0, r: 0 }, "NE");

    expect(eCenter).toContain(sharedEast);
    expect(eEast).toContain(sharedEast);
    expect(eCenter).toContain(sharedNE);
    expect(eNorthEast).toContain(sharedNE);
  });
});
