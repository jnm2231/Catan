import type { BoardHex, BoardPort } from "@catan/engine";
import { buildBoardTopology, getCoastlines, type VertexId } from "@catan/geometry";
import { HEX_SIZE, axialToPixel, pointsToSvgString, vertexIdToPixel, type Point2D } from "./hex-projection.js";

/** Only applies to regular hex edges. Every change of heading along a coast is ±60°. */
export function contour(points: readonly Point2D[], distance: number) {
  const orientation = Math.sign(points.reduce((sum, p, i) => {
    const next = points[(i + 1) % points.length]!;
    return sum + p.x * next.y - p.y * next.x;
  }, 0));
  return points.map((point, i) => {
    const previous = points[(i + points.length - 1) % points.length]!;
    const next = points[(i + 1) % points.length]!;
    // Offset along the exterior bisector so both edges remain exactly 'distance' apart.
    const factor = orientation * distance / (1.5 * HEX_SIZE);
    return {
      x: point.x + (next.y - previous.y) * factor,
      y: point.y - (next.x - previous.x) * factor,
    };
  });
}

export function projectIsland(hexes: readonly BoardHex[], ports: readonly BoardPort[]) {
  const land = hexes.filter((hex) => hex.terrain !== "sea");
  const sea = land.some(h => h.island !== undefined) ? hexes.filter(h => h.terrain === "sea") : [];
  const topology = buildBoardTopology((sea.length ? hexes : land).map((hex) => hex.coord));
  const centers = new Map<string, Point2D>(hexes.map((hex) => [hex.id, axialToPixel(hex.coord)]));
  const vertices = new Map<VertexId, Point2D>(topology.vertexIds.map((id) => [id, vertexIdToPixel(id)]));
  const edges = getCoastlines(topology).map((loop) => loop.vertices.map((id) => vertices.get(id)!));
  const curves = [5, 10, 15, 20, 25, 30].map((distance) => edges
    .map((loop) => "M" + pointsToSvgString(contour(loop, distance)) + "Z").join(" "));

  const coasts = sea.length ? getCoastlines(buildBoardTopology(land.map(h => h.coord))).map(loop =>
    "M" + pointsToSvgString(loop.vertices.map(id => vertices.get(id)!)) + "Z") : [];
  const harbours = ports.map((port) => {
    const a = vertices.get(port.vertices[0])!;
    const b = vertices.get(port.vertices[1])!;
    const sea = centers.get(port.seaHexId)!;
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    const offset = (port.kind === "generic" ? 36 : 40) / (Math.sqrt(3) * HEX_SIZE / 2);
    return {
      ...port, a, b,
      center: { x: x + (sea.x - x) * offset, y: y + (sea.y - y) * offset },
      width: port.kind === "generic" ? 42 : 56,
    };
  });

  // Keep the flag and hull clear of port labels, even with mobile-sized text.
  const piratePositions = new Map<string, Point2D & { scale: number }>(sea.map(({ id }) => {
    const center = centers.get(id)!;
    const port = harbours.find(p => p.seaHexId === id);
    if (!port) return [id, { ...center, scale: 1 }] as const;
    const above = port.center.y >= center.y;
    return [id, { x: center.x, y: center.y + (above ? -31 : 34), scale: .64 }] as const;
  }));

  // Fit the painted coast and port labels, not the invisible ring of full sea tiles.
  const positions = [...vertices.values()];
  // The axial origin of an even-width layout is displaced by half a column.
  const extent = (values: number[]) => values.length ? (Math.min(...values) + Math.max(...values)) / 2 : 0;
  const centerX = extent(positions.map((p) => p.x));
  const centerY = extent(positions.map((p) => p.y));
  const xs = positions.map((p) => Math.abs(p.x - centerX) + 37);
  const ys = positions.map((p) => Math.abs(p.y - centerY) + 38);
  for (const { center, width } of harbours) {
    xs.push(Math.abs(center.x - centerX) + width * .62 + 4);
    ys.push(Math.abs(center.y - centerY) + 21);
  }
  const bounds = {
    centerX, centerY,
    width: 2 * Math.max(HEX_SIZE, ...xs),
    height: 2 * Math.max(HEX_SIZE, ...ys),
  };
  return { piratePositions, coasts, sea, land, topology, centers, vertices, curves, harbours, bounds };
}

export type Island = ReturnType<typeof projectIsland>;
