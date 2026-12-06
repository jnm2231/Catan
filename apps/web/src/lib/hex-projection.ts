import {
  type AxialCoord,
  type VertexId,
  parseVertexId,
} from "@catan/geometry";

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export const HEX_SIZE = 62;
const SQRT3 = Math.sqrt(3);

/** Converts pointy-top axial coordinates (q, r) to 2D SVG coordinates. */
export function axialToPixel(
  coord: AxialCoord,
  size: number = HEX_SIZE,
): Point2D {
  return {
    x: size * SQRT3 * (coord.q + coord.r / 2),
    y: size * 1.5 * coord.r,
  };
}

/** Converts a canonical VertexId directly to 2D SVG coordinates. */
export function vertexIdToPixel(
  id: VertexId,
  size: number = HEX_SIZE,
): Point2D {
  const { q, r, dir } = parseVertexId(id);
  const center = axialToPixel({ q, r }, size);
  return {
    x: center.x,
    y: dir === "N" ? center.y - size : center.y + size,
  };
}

/** Returns the 6 corner points of a pointy-top hex centered at `center`. */
export function getHexCornerPoints(
  center: Point2D,
  size: number = HEX_SIZE,
): readonly Point2D[] {
  const points: Point2D[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angleRad = (Math.PI / 180) * (60 * i - 90);
    points.push({
      x: center.x + size * Math.cos(angleRad),
      y: center.y + size * Math.sin(angleRad),
    });
  }
  return points;
}

export function pointsToSvgString(points: readonly Point2D[]): string {
  return points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
}

export interface BoardBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
}

export function computeBoardBounds(
  coords: readonly AxialCoord[],
  size: number = HEX_SIZE,
): BoardBounds {
  if (coords.length === 0) {
    return {
      minX: -size,
      minY: -size,
      maxX: size,
      maxY: size,
      width: size * 2,
      height: size * 2,
      centerX: 0,
      centerY: 0,
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const halfWidth = (SQRT3 / 2) * size;

  for (const coord of coords) {
    const c = axialToPixel(coord, size);
    minX = Math.min(minX, c.x - halfWidth);
    maxX = Math.max(maxX, c.x + halfWidth);
    minY = Math.min(minY, c.y - size);
    maxY = Math.max(maxY, c.y + size);
  }

  const padding = size * 0.45;
  const pMinX = minX - padding;
  const pMinY = minY - padding;
  const pMaxX = maxX + padding;
  const pMaxY = maxY + padding;

  return {
    minX: pMinX,
    minY: pMinY,
    maxX: pMaxX,
    maxY: pMaxY,
    width: pMaxX - pMinX,
    height: pMaxY - pMinY,
    centerX: (pMinX + pMaxX) / 2,
    centerY: (pMinY + pMaxY) / 2,
  };
}
