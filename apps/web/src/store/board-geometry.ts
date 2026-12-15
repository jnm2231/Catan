import type { BoardStateDto } from "@catan/protocol";

/**
 * Snapshots are independently validated, so their arrays are always new.
 * Reuse the previous island only on exact agreement, including hidden tiles
 * and port endpoints. A seed alone is not proof of identical geometry.
 */
export function reuseBoardGeometry(previous: BoardStateDto, next: BoardStateDto): BoardStateDto {
  if (previous.layoutId !== next.layoutId || previous.generationMode !== next.generationMode ||
      previous.seed !== next.seed || previous.hexes.length !== next.hexes.length ||
      previous.ports.length !== next.ports.length) return next;

  for (const [i, hex] of next.hexes.entries()) {
    const old = previous.hexes[i]!;
    if (old.island !== hex.island || old.id !== hex.id || old.terrain !== hex.terrain || old.numberToken !== hex.numberToken ||
        old.visibility !== hex.visibility || old.coord.q !== hex.coord.q || old.coord.r !== hex.coord.r) return next;
  }
  for (const [i, port] of next.ports.entries()) {
    const old = previous.ports[i]!;
    if (old.id !== port.id || old.kind !== port.kind || old.edgeId !== port.edgeId ||
        old.landHexId !== port.landHexId || old.seaHexId !== port.seaHexId ||
        old.vertices[0] !== port.vertices[0] || old.vertices[1] !== port.vertices[1]) return next;
  }
  return previous.pirateHexId === next.pirateHexId && previous.robberHexId === next.robberHexId
    ? previous
    : { ...next, hexes: previous.hexes, ports: previous.ports };
}
