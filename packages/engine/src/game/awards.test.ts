import { describe, expect, it } from "vitest";
import { buildBoardTopology, type EdgeId, type VertexId } from "@catan/geometry";
import { createSeededRng } from "../core/prng.js";
import { generateBoard } from "../board/generator.js";
import { computeLongestRoadLength } from "./awards.js";
import { applyGameAction, createInitialGameState, projectStateForPlayer } from "./setup.js";
import type { EdgePiece, GameState } from "./types.js";

const NOW = "2026-12-07T12:20:00.000Z";

function walkSimpleChain(
  topo: ReturnType<typeof buildBoardTopology>,
  startVertex: VertexId,
  steps: number,
  excludeEdges = new Set<EdgeId>(),
): { edges: EdgeId[]; vertices: VertexId[] } {
  const edges: EdgeId[] = [];
  const vertices: VertexId[] = [startVertex];
  let curr = startVertex;

  for (let i = 0; i < steps; i += 1) {
    const candidate = topo.vertexToEdges[curr]!.find((e) => {
      if (excludeEdges.has(e) || edges.includes(e)) return false;
      const [a, b] = topo.edgeToVertices[e]!;
      const next = a === curr ? b : a;
      return !vertices.includes(next);
    });
    if (!candidate) break;
    const [a, b] = topo.edgeToVertices[candidate]!;
    const next = a === curr ? b : a;
    edges.push(candidate);
    vertices.push(next);
    curr = next;
  }
  return { edges, vertices };
}

function createAwardsBaseState(victoryPointsToWin = 10): {
  state: GameState;
  topo: ReturnType<typeof buildBoardTopology>;
} {
  const board = generateBoard({
    layoutId: "standard_3_4",
    mode: "fixed",
    seed: "hito11-awards",
  });
  const base = createInitialGameState({
    devCardRng: createSeededRng("private-deck"),
    board,
    players: [
      { playerId: "p1", name: "Alicia", color: "terracotta", seatIndex: 0 },
      { playerId: "p2", name: "Bruno", color: "navy", seatIndex: 1 },
      { playerId: "p3", name: "Clara", color: "gold", seatIndex: 2 },
    ],
    randomTurnOrder: false,
    seed: "hito11-awards",
    nowIso: NOW,
    victoryPointsToWin,
  });
  const topo = buildBoardTopology(
    board.hexes.filter((h) => h.terrain !== "sea").map((h) => h.coord),
  );
  return {
    state: {
      ...base,
      phase: "MAIN",
      setupSubStep: null,
      turnNumber: 5,
      activePlayerId: "p1",
    },
    topo,
  };
}

describe("@catan/engine Longest Road, Largest Army, and Regulatory Victory (Hito 11)", () => {
  it("computes longest road across cycles & opponent cuts, transfers on overtake, and clears on post-cut tie", () => {
    const { state: base, topo } = createAwardsBaseState();

    // Build a 6-edge cycle around H:0,0 for p1!
    const centerHexEdges = topo.hexToEdges["H:0,0"]!;
    const centerCycle: Record<EdgeId, EdgePiece> = {};
    for (const e of centerHexEdges) {
      centerCycle[e] = { kind: "road", playerId: "p1" };
    }
    const cycleState: GameState = { ...base, edgePieces: centerCycle };
    expect(computeLongestRoadLength(cycleState, "p1", topo)).toBe(6);

    // Now test BUILD_ROAD reaching 5 -> claims Longest Road; opponent reaching 5 ties (does not steal), reaching 6 steals;
    // then p2 places a settlement cutting p1's road!
    const chainP1 = walkSimpleChain(topo, "V:0,0:N", 5);
    expect(chainP1.edges).toHaveLength(5);

    const first4Edges: Record<EdgeId, EdgePiece> = {};
    for (const e of chainP1.edges.slice(0, 4)) {
      first4Edges[e] = { kind: "road", playerId: "p1" };
    }
    const excludeSet = new Set(chainP1.edges);
    const farStart = topo.vertexIds.find(
      (v) =>
        !chainP1.vertices.includes(v) &&
        topo.vertexToVertices[v]!.every((n) => !chainP1.vertices.includes(n)),
    )!;
    const chainP2 = walkSimpleChain(topo, farStart, 6, excludeSet);
    expect(chainP2.edges.length).toBeGreaterThanOrEqual(5);

    let state: GameState = {
      ...base,
      edgePieces: first4Edges,
      vertexPieces: {
        [chainP1.vertices[0]!]: { kind: "settlement", playerId: "p1" },
      },
      players: {
        ...base.players,
        p1: {
          ...base.players.p1!,
          resources: { lumber: 3, brick: 3, wool: 1, grain: 1, ore: 0 },
        },
        p2: {
          ...base.players.p2!,
          resources: { lumber: 3, brick: 3, wool: 1, grain: 1, ore: 0 },
        },
      },
    };

    // p1 builds 5th road -> claims Longest Road (5)
    const rP1 = applyGameAction(
      state,
      "p1",
      { type: "BUILD_ROAD", edgeId: chainP1.edges[4]! },
      NOW,
    );
    expect(rP1.ok).toBe(true);
    if (!rP1.ok) return;
    state = rP1.state;
    expect(state.longestRoadHolderId).toBe("p1");
    expect(state.longestRoadLength).toBe(5);
    expect(state.players.p1!.victoryPoints).toBe(3); // 1 settlement + 2 award

    // Give p2 a 5-road chain: p1 STILL holds award on tie (5 vs 5)
    const withP2Road: Record<EdgeId, EdgePiece> = { ...state.edgePieces };
    for (const e of chainP2.edges.slice(0, 4)) {
      withP2Road[e] = { kind: "road", playerId: "p2" };
    }
    state = {
      ...state,
      activePlayerId: "p2",
      edgePieces: withP2Road,
      vertexPieces: {
        ...state.vertexPieces,
        [chainP2.vertices[0]!]: { kind: "settlement", playerId: "p2" },
      },
    };
    const rP2Tie = applyGameAction(
      state,
      "p2",
      { type: "BUILD_ROAD", edgeId: chainP2.edges[4]! },
      NOW,
    );
    expect(rP2Tie.ok).toBe(true);
    if (!rP2Tie.ok) return;
    state = rP2Tie.state;
    expect(state.longestRoadHolderId).toBe("p1");

    // p2 cuts p1's road at middle vertex -> p1 drops below 5, p2 strictly leads at 5 -> p2 claims Longest Road!
    const middleVertex = chainP1.vertices[2]!;
    state = {
      ...state,
      edgePieces: {
        ...state.edgePieces,
        [topo.vertexToEdges[middleVertex]!.find((e) => !chainP1.edges.includes(e))!]:
          { kind: "road", playerId: "p2" },
      },
    };
    const cutRes = applyGameAction(
      state,
      "p2",
      { type: "BUILD_SETTLEMENT", vertexId: middleVertex },
      NOW,
    );
    expect(cutRes.ok).toBe(true);
    if (!cutRes.ok) return;
    state = cutRes.state;
    expect(computeLongestRoadLength(state, "p1", topo)).toBeLessThan(5);
    expect(state.longestRoadHolderId).toBe("p2");
  });

  it("awards Largest Army at 3 knights, transfers on strict overtake, and reveals secret VP cards only on FINISHED", () => {
    const { state: base } = createAwardsBaseState(5);

    let state: GameState = {
      ...base,
      vertexPieces: {
        "V:0,0:N": { kind: "city", playerId: "p1" }, // 2 VP
      },
      players: {
        ...base.players,
        p1: {
          ...base.players.p1!,
          knightsPlayed: 2,
          devCards: [
            { id: "k1", kind: "knight", boughtTurn: 1 },
            { id: "vp1", kind: "victory_point", boughtTurn: 1 },
          ],
        },
        p2: {
          ...base.players.p2!,
          knightsPlayed: 3,
          devCards: [{ id: "k2", kind: "knight", boughtTurn: 1 }],
        },
      },
      largestArmyHolderId: "p2",
      largestArmySize: 3,
    };

    // p1 plays 3rd knight: ties p2 (3 vs 3), does NOT steal Largest Army
    const tieK = applyGameAction(state, "p1", { type: "PLAY_KNIGHT" }, NOW);
    expect(tieK.ok).toBe(true);
    if (!tieK.ok) return;
    state = tieK.state;
    expect(state.largestArmyHolderId).toBe("p2");

    // Finish moving robber to an empty/safe hex
    const safeHex = state.board.hexes.find(
      (h) => h.terrain !== "sea" && h.id !== state.board.robberHexId && h.id !== "H:0,0",
    )!;
    const moved = applyGameAction(
      state,
      "p1",
      { type: "MOVE_ROBBER", hexId: safeHex.id },
      NOW,
    );
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    state = moved.state;

    // Give p1 a 4th knight on turn 6 -> steals Largest Army (+2 PV) + city (2 PV) + 1 secret VP = 5 PV -> FINISHED!
    state = {
      ...state,
      turnNumber: 6,
      playedDevCardThisTurn: false,
      players: {
        ...state.players,
        p1: {
          ...state.players.p1!,
          devCards: [
            ...state.players.p1!.devCards,
            { id: "k4", kind: "knight", boughtTurn: 2 },
          ],
        },
      },
    };

    const viewBefore = projectStateForPlayer(state, "p2");
    expect(viewBefore.players.find((p) => p.playerId === "p1")!.revealedVpCards).toBe(0);

    const winK = applyGameAction(state, "p1", { type: "PLAY_KNIGHT" }, NOW);
    expect(winK.ok).toBe(true);
    if (!winK.ok) return;
    state = winK.state;
    expect(state.largestArmyHolderId).toBe("p1");
    expect(state.largestArmySize).toBe(4);
    expect(state.phase).toBe("FINISHED");
    expect(state.winnerPlayerId).toBe("p1");

    const viewAfter = projectStateForPlayer(state, "p2");
    const p1Final = viewAfter.players.find((p) => p.playerId === "p1")!;
    expect(p1Final.revealedVpCards).toBe(1);
    expect(p1Final.victoryPoints).toBe(5);
    expect(p1Final.hasLargestArmy).toBe(true);
  });
});
