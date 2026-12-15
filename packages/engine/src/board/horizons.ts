import { buildBoardTopology, hexDistance, hexId, type AxialCoord } from "@catan/geometry";
import type { GameModule } from "../core/types.js";
import { createSeededRng } from "../core/prng.js";
import type { BoardState, BoardHex, TerrainType } from "./types.js";

export interface SeaOptions {
  readonly islands: number;
  readonly extent: "random" | "small" | "normal" | "large";
}

function generate(base: BoardState, options: SeaOptions): BoardState {
  const rng = createSeededRng("horizons:" + (base.generationMode === "fixed" ? base.layoutId : base.seed));
  const pick = <T>(list: readonly T[]) => list[rng.nextInt(0, list.length - 1)]!;
  const count = options.islands || rng.nextInt(2, 5);
  const reach = { random: rng.nextInt(2, 4), small: 2, normal: 3, large: 4 }[options.extent];
  const wide = base.layoutId === "extended_5_6";
  const main = base.hexes.filter(h => h.terrain !== "sea").map(h => ({ ...h, island: 0 }));
  const distance = (c: AxialCoord) => Math.min(...main.map(h => hexDistance(h.coord, c)));
  const cells: AxialCoord[] = [];
  for (let r = -8; r <= 8; r++) {
    for (let q = -9; q <= 9; q++) {
      if (Math.abs(r) <= (wide ? 5 : 4) + (reach === 4 ? 1 : 0) && distance({ q, r }) <= reach + 1)
        cells.push({ q, r });
    }
  }
  // Exclude one-edge bridges between two coastal vertices.
  const mesh = buildBoardTopology(cells);
  const shore = new Set(main.flatMap(h => mesh.hexToVertices[h.id]!));
  const spots = cells.filter(c => distance(c) >= 2 && !mesh.hexToVertices[hexId(c)]!.some(v =>
    mesh.vertexToVertices[v]!.some(n => shore.has(n))));
  const roots: AxialCoord[] = [];
  for (let i = 0; i < count; i++) {
    const candidates = spots.filter(c => distance(c) <= reach &&
      roots.every(o => hexDistance(c, o) >= 2));
    const gap = (c: AxialCoord) => Math.min(7, ...roots.map(o => hexDistance(o, c)));
    const best = Math.max(...candidates.map(gap));
    roots.push(pick(candidates.filter(c => gap(c) >= best - 1)));
  }
  const groups = roots.map(c => [c]);
  const target = Math.max(count, (wide ? 8 : 6) + rng.nextInt(0, 2));
  for (let i = count; i < target; i++) {
    const growth = groups.map(group => ({ group, choices: spots.filter(c =>
      group.some(o => hexDistance(o, c) === 1) &&
      groups.every(other => other.every(o => hexDistance(o, c) >= (group === other ? 1 : 2)))) }))
      .filter(g => g.choices.length && g.group.length < 5);
    if (!growth.length) break;
    const min = Math.min(...growth.map(g => g.group.length));
    const { group, choices } = pick(growth.filter(g => g.group.length === min));
    group.push(pick(choices));
  }
  const land: BoardHex[] = [...main];
  const resources: TerrainType[] = ["forest", "fields", "hills", "mountains", "pasture"];
  groups.forEach((group, i) => {
    const numbers = [3, 4, 5, 9, 10, 11];
    group.forEach((coord, j) => {
      const terrain = j === 0 && i < 2 ? "gold" : pick(resources);
      const n = pick(terrain === "gold" ? [5, 9] : numbers);
      numbers.splice(numbers.indexOf(n), 1);
      land.push({ id: hexId(coord), coord, island: i + 1, terrain, numberToken: n, visibility: "public" });
    });
  });
  // Convex axial envelope through the islands and the original port ring.
  const limits = [...base.hexes, ...land].map(h => h.coord);
  const planes = [(c: AxialCoord) => c.q, (c: AxialCoord) => c.r,
    (c: AxialCoord) => c.q + c.r, (c: AxialCoord) => 2 * c.q + c.r].map(f => ({
      f, min: Math.min(...limits.map(f)), max: Math.max(...limits.map(f)),
    }));
  const sea: BoardHex[] = cells.filter(c => planes.every(({ f, min, max }) => f(c) >= min && f(c) <= max)
    && !land.some(h => h.id === hexId(c))).map(coord => ({
      id: hexId(coord), coord, terrain: "sea", numberToken: null, visibility: "public",
    }));
  const pirate = pick(sea.filter(h => !base.ports.some(p => p.seaHexId === h.id)));
  return { ...base, hexes: [...land, ...sea], pirateHexId: pirate.id };
}

export const horizonsModule = {
  id: "horizons", version: "1", priority: 10, requires: ["base"], conflictsWith: [],
  minPlayers: 3, maxPlayers: 6, generate,
} satisfies GameModule & { generate: typeof generate };
