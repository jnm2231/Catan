import { describe, expect, it } from "vitest";
import {
  type AxialCoord,
  parseEdgeId,
  parseHexId,
  parseVertexId,
} from "./axial.js";
import { buildBoardTopology, getCoastlines, getPerimeterSeaCoords } from "./topology.js";

function makeRadiusCoords(radius: number): AxialCoord[] {
  const coords: AxialCoord[] = [];
  for (let q = -radius; q <= radius; q += 1) {
    const rMin = Math.max(-radius, -q - radius);
    const rMax = Math.min(radius, -q + radius);
    for (let r = rMin; r <= rMax; r += 1) {
      coords.push({ q, r });
    }
  }
  return coords;
}

function makeExtended56Coords(): AxialCoord[] {
  // Official 30-hex Catan 5-6 player land shape: rows of 3,4,5,6,5,4,3
  const rows: Array<{ r: number; qStart: number; qEnd: number }> = [
    { r: -3, qStart: 1, qEnd: 3 },
    { r: -2, qStart: 0, qEnd: 3 },
    { r: -1, qStart: -1, qEnd: 3 },
    { r: 0, qStart: -2, qEnd: 3 },
    { r: 1, qStart: -2, qEnd: 2 },
    { r: 2, qStart: -2, qEnd: 1 },
    { r: 3, qStart: -2, qEnd: 0 },
  ];
  const coords: AxialCoord[] = [];
  for (const row of rows) {
    for (let q = row.qStart; q <= row.qEnd; q += 1) {
      coords.push({ q, r: row.r });
    }
  }
  return coords;
}

describe("@catan/geometry board topology", () => {
  it("parses canonical hex, vertex, and edge IDs accurately", () => {
    expect(parseHexId("H:-2,3")).toEqual({ q: -2, r: 3 });
    expect(parseVertexId("V:1,-2:N")).toEqual({ q: 1, r: -2, dir: "N" });
    expect(parseEdgeId("E:0,-1:SE")).toEqual({ q: 0, r: -1, dir: "SE" });
  });

  it("produces exact 54 vertices and 72 edges for the standard 19-hex board", () => {
    const land = makeRadiusCoords(2);
    expect(land).toHaveLength(19);

    const topo = buildBoardTopology(land);
    expect(topo.hexIds).toHaveLength(19);
    expect(topo.vertexIds).toHaveLength(54);
    expect(topo.edgeIds).toHaveLength(72);

    // Euler formula V - E + F = 1 for connected planar patch
    expect(topo.vertexIds.length - topo.edgeIds.length + topo.hexIds.length).toBe(
      1,
    );

    const sea = getPerimeterSeaCoords(land);
    expect(sea).toHaveLength(18);
  });

  it("produces exact 80 vertices and 109 edges for the 30-hex 5-6p board", () => {
    const land = makeExtended56Coords();
    expect(land).toHaveLength(30);

    const topo = buildBoardTopology(land);
    expect(topo.hexIds).toHaveLength(30);
    expect(topo.vertexIds).toHaveLength(80);
    expect(topo.edgeIds).toHaveLength(109);
    expect(topo.vertexIds.length - topo.edgeIds.length + topo.hexIds.length).toBe(
      1,
    );

    const sea = getPerimeterSeaCoords(land);
    expect(sea).toHaveLength(22);
  });

  it("supports disconnected irregular multi-island layouts without duplicate IDs", () => {
    const islands: AxialCoord[] = [
      // Island A (3 hexes)
      { q: 0, r: 0 },
      { q: 1, r: 0 },
      { q: 0, r: 1 },
      // Island B (2 hexes, separated by sea)
      { q: 4, r: -2 },
      { q: 5, r: -2 },
    ];
    const topo = buildBoardTopology(islands);
    expect(topo.hexIds).toHaveLength(5);
    expect(new Set(topo.vertexIds).size).toBe(topo.vertexIds.length);
    expect(new Set(topo.edgeIds).size).toBe(topo.edgeIds.length);

    // 2 disconnected components -> Euler V - E + F = 2
    expect(topo.vertexIds.length - topo.edgeIds.length + topo.hexIds.length).toBe(
      2,
    );

    for (const eId of topo.edgeIds) {
      const [vA, vB] = topo.edgeToVertices[eId]!;
      expect(vA).not.toBe(vB);
      expect(topo.vertexToVertices[vA]).toContain(vB);
      expect(topo.vertexToVertices[vB]).toContain(vA);
    }

    const sea = getPerimeterSeaCoords(islands);
    expect(sea.length).toBeGreaterThan(10);
  });
});

describe("getCoastlines", () => {
  it("orders each outer edge once without joining separate land patches", () => {
    const topology = buildBoardTopology([...makeRadiusCoords(2), { q: 7, r: 0 }]);
    const contours = getCoastlines(topology);
    expect(contours.map(({ edges }) => edges.length)).toEqual([30, 6]);
    for (const { edges, vertices } of contours) {
      expect(new Set(vertices).size).toBe(edges.length);
      edges.forEach((edge, i) => {
        expect(topology.edgeToHexes[edge]).toHaveLength(1);
        expect(topology.edgeToVertices[edge]).toEqual(expect.arrayContaining([
          vertices[i], vertices[(i + 1) % vertices.length],
        ]));
      });
    }
  });
});
