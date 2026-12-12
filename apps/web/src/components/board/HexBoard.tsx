import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import type { BoardHex } from "@catan/engine";
import {
  type EdgeId,
  type HexId,
  type VertexId,
} from "@catan/geometry";
import type {
  BoardStateDto,
  PlayerColor,
  PlayerViewDto,
} from "@catan/protocol";
import { TileHighlight } from "../../animations/TileHighlight.js";
import type {
  HexScreenBridge,
  PlacedPiecesAnimState,
  RobberGlideState,
} from "../../animations/animation-types.js";
import {
  computeArcControlPoint,
  easeInOutCubic,
  evalQuadraticBezier,
} from "../../animations/animation-utils.js";
import type { Point2D } from "../../lib/hex-projection.js";
import { projectIsland } from "../../lib/island-projection.js";
import { PLAYER_COLOR_META } from "../../lib/player-colors.js";
import { RobberMark } from "../icons/PieceMarks.js";
import { Sea } from "../art/Sea.js";
import { RoadPiece, TownPiece } from "./PieceArt.js";
import { useBoardCamera } from "./useBoardCamera.js";
import { IslandArt } from "./IslandArt.js";

export type BoardSelection =
  | { kind: "vertex"; id: VertexId }
  | { kind: "edge"; id: EdgeId }
  | null;

export type BuildMode = "none" | "road" | "settlement" | "city";

interface HexBoardProps {
  board: BoardStateDto;
  gameView: PlayerViewDto | null;
  selection: BoardSelection;
  buildMode?: BuildMode;
  highlightedNumber?: number | null;
  placedPieces?: PlacedPiecesAnimState | null;
  robberAnim?: RobberGlideState | null;
  onSelect: (selection: BoardSelection) => void;
  onPlaceSettlement?: (vertexId: VertexId) => void;
  onPlaceRoad?: (edgeId: EdgeId) => void;
  onBuildRoad?: (edgeId: EdgeId) => void;
  onBuildSettlement?: (vertexId: VertexId) => void;
  onBuildCity?: (vertexId: VertexId) => void;
  onMoveRobber?: (hexId: HexId) => void;
  onPlaceFreeRoad?: (edgeId: EdgeId) => void;
  mobileHud?: boolean;
  onRegisterBridge?: (bridge: HexScreenBridge | null) => void;
}

function getPlayerColorHex(color: string | undefined): string {
  if (color && color in PLAYER_COLOR_META) {
    return PLAYER_COLOR_META[color as PlayerColor].hex;
  }
  return "#c2442c";
}

interface TokensLayerProps {
  compact: boolean;
  landHexes: readonly BoardHex[];
  hexCenterById: Map<string, Point2D>;
  activeRobberHexId: HexId | null;
  highlightedNumber: number | null;
  isMoveRobberPhase: boolean;
  legalRobberHexSet: Set<HexId>;
  robberGroupRef: RefObject<SVGGElement | null>;
  activeRobberCenter: Point2D | null;
  onMoveRobber: ((hexId: HexId) => void) | undefined;
}

const TokensLayer = memo(function TokensLayer({
  compact,
  landHexes,
  hexCenterById,
  activeRobberHexId,
  highlightedNumber,
  isMoveRobberPhase,
  legalRobberHexSet,
  robberGroupRef,
  activeRobberCenter,
  onMoveRobber,
}: TokensLayerProps) {
  return (
    <g
      data-layer="tokens"
      pointerEvents={isMoveRobberPhase ? undefined : "none"}
    >
      {landHexes.map((hex) => {
        const center = hexCenterById.get(hex.id)!;
        const isRobber = activeRobberHexId === hex.id;
        const isHighlighted =
          !isRobber &&
          highlightedNumber !== null &&
          hex.numberToken !== null &&
          hex.numberToken === highlightedNumber;

        return (
          <g
            key={hex.id}
            transform={`translate(${center.x.toFixed(2)}, ${center.y.toFixed(2)})`}
          >
            {hex.numberToken !== null && (
              <g pointerEvents="none" aria-hidden="true">
                <TileHighlight
                  numberToken={hex.numberToken}
                  compact={compact}
                  blocked={isRobber}
                  isHighlighted={isHighlighted}
                />
              </g>
            )}

            {isMoveRobberPhase && legalRobberHexSet.has(hex.id) && (
              <circle
                cx="0"
                cy="0"
                r="25"
                fill="rgba(184, 41, 29, 0.2)"
                stroke="#ffd166"
                strokeWidth="2.8"
                strokeDasharray="5 3"
                pointerEvents="auto"
                style={{ cursor: "pointer" }}
                data-legal-robber-hex={hex.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveRobber?.(hex.id);
                }}
              />
            )}
          </g>
        );
      })}

      {activeRobberHexId && activeRobberCenter && (
        <g
          ref={robberGroupRef}
          transform={`translate(${activeRobberCenter.x.toFixed(2)}, ${(activeRobberCenter.y - 1).toFixed(2)})`}
          aria-label="Ladrón"
          data-robber-hex={activeRobberHexId}
          pointerEvents="none"
        >
          <g transform={landHexes.some((h) => h.id === activeRobberHexId && h.numberToken) ? "translate(0 -14)" : "scale(1.13)"}>
            <RobberMark/>
          </g>
        </g>
      )}
    </g>
  );
});

interface InteractiveEdgesLayerProps {
  edgeIds: readonly EdgeId[];
  edgeToVertices: Readonly<Record<EdgeId, readonly [VertexId, VertexId]>>;
  vertexPositions: Map<VertexId, Point2D>;
  selection: BoardSelection;
  legalEdgeSet: Set<EdgeId>;
  viewerColorHex: string;
  isSetupPhase: boolean;
  isRoadBuildingPhase: boolean;
  isMainPhase: boolean;
  buildMode: BuildMode;
  onSelect: (selection: BoardSelection) => void;
  onPlaceRoad: ((edgeId: EdgeId) => void) | undefined;
  onPlaceFreeRoad: ((edgeId: EdgeId) => void) | undefined;
  onBuildRoad: ((edgeId: EdgeId) => void) | undefined;
}

const InteractiveEdgesLayer = memo(function InteractiveEdgesLayer({
  edgeIds,
  edgeToVertices,
  vertexPositions,
  selection,
  legalEdgeSet,
  viewerColorHex,
  isSetupPhase,
  isRoadBuildingPhase,
  isMainPhase,
  buildMode,
  onSelect,
  onPlaceRoad,
  onPlaceFreeRoad,
  onBuildRoad,
}: InteractiveEdgesLayerProps) {
  const [hoveredLegalEdge, setHoveredLegalEdge] = useState<EdgeId | null>(null);

  useEffect(() => {
    if (hoveredLegalEdge && !legalEdgeSet.has(hoveredLegalEdge)) {
      setHoveredLegalEdge(null);
    }
  }, [hoveredLegalEdge, legalEdgeSet]);

  return (
    <g data-layer="edges">
      {edgeIds.map((eId) => {
        const [vA, vB] = edgeToVertices[eId]!;
        const pA = vertexPositions.get(vA)!;
        const pB = vertexPositions.get(vB)!;
        const isSelected = selection?.kind === "edge" && selection.id === eId;
        const isLegal = legalEdgeSet.has(eId);
        const isHoveredLegal = isLegal && hoveredLegalEdge === eId;
        const dx = pB.x - pA.x;
        const dy = pB.y - pA.y;
        const inset = 0.17;
        const lx1 = pA.x + dx * inset;
        const ly1 = pA.y + dy * inset;
        const lx2 = pB.x - dx * inset;
        const ly2 = pB.y - dy * inset;
        const mx = (pA.x + pB.x) / 2;
        const my = (pA.y + pB.y) / 2;

        return (
          <g key={eId} className="board-edge-node">
            {isLegal && !isHoveredLegal && (
              <g className="edge-legal-guide" pointerEvents="none">
                <line
                  x1={lx1}
                  y1={ly1}
                  x2={lx2}
                  y2={ly2}
                  stroke="#102a40"
                  strokeWidth={13.5}
                  strokeLinecap="round"
                  opacity={0.88}
                />
                <line
                  x1={lx1}
                  y1={ly1}
                  x2={lx2}
                  y2={ly2}
                  stroke="#ffd166"
                  strokeWidth={8.5}
                  strokeLinecap="round"
                />
                <line
                  x1={lx1}
                  y1={ly1}
                  x2={lx2}
                  y2={ly2}
                  stroke="#9b2f13"
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeDasharray="4 6"
                />
                <circle
                  cx={mx}
                  cy={my}
                  r={4.2}
                  fill="#fff8e1"
                  stroke="#9b2f13"
                  strokeWidth={1.8}
                />
              </g>
            )}
            {isLegal && isHoveredLegal && (
              <line
                x1={lx1}
                y1={ly1}
                x2={lx2}
                y2={ly2}
                stroke="#102a40"
                strokeWidth={13}
                strokeLinecap="round"
                opacity={0.55}
                pointerEvents="none"
              />
            )}
            {!isLegal && (
              <line
                className={`edge-hover-visual ${isSelected ? "is-selected" : ""}`}
                x1={pA.x}
                y1={pA.y}
                x2={pB.x}
                y2={pB.y}
                stroke={isSelected ? "#ffd166" : "#ffffff"}
                strokeWidth={isSelected ? 7 : 5}
                strokeLinecap="round"
                pointerEvents="none"
              />
            )}
            {isHoveredLegal && (
              <RoadPiece pA={pA} pB={pB} colorHex={viewerColorHex} ghost />
            )}
            <line
              x1={pA.x}
              y1={pA.y}
              x2={pB.x}
              y2={pB.y}
              stroke="transparent"
              strokeWidth="15"
              strokeLinecap="round"
              style={{ cursor: "pointer" }}
              data-edge-id={eId}
              data-legal-edge={isLegal ? "true" : undefined}
              onMouseEnter={isLegal ? () => setHoveredLegalEdge(eId) : undefined}
              onMouseLeave={
                isLegal
                  ? () =>
                      setHoveredLegalEdge((curr) => (curr === eId ? null : curr))
                  : undefined
              }
              onClick={(e) => {
                e.stopPropagation();
                onSelect({ kind: "edge", id: eId });
                if (!isLegal) {
                  return;
                }
                if (isSetupPhase && onPlaceRoad) {
                  onPlaceRoad(eId);
                } else if (isRoadBuildingPhase && onPlaceFreeRoad) {
                  onPlaceFreeRoad(eId);
                } else if (isMainPhase && buildMode === "road" && onBuildRoad) {
                  onBuildRoad(eId);
                }
              }}
            />
          </g>
        );
      })}
    </g>
  );
});

interface InteractiveVerticesLayerProps {
  vertexIds: readonly VertexId[];
  vertexPositions: Map<VertexId, Point2D>;
  vertexPieces: PlayerViewDto["vertexPieces"] | undefined;
  selection: BoardSelection;
  legalVertexSet: Set<VertexId>;
  legalCitySet: Set<VertexId>;
  viewerColorHex: string;
  isSetupPhase: boolean;
  isMainPhase: boolean;
  buildMode: BuildMode;
  onSelect: (selection: BoardSelection) => void;
  onPlaceSettlement: ((vertexId: VertexId) => void) | undefined;
  onBuildSettlement: ((vertexId: VertexId) => void) | undefined;
  onBuildCity: ((vertexId: VertexId) => void) | undefined;
}

const InteractiveVerticesLayer = memo(function InteractiveVerticesLayer({
  vertexIds,
  vertexPositions,
  vertexPieces,
  selection,
  legalVertexSet,
  legalCitySet,
  viewerColorHex,
  isSetupPhase,
  isMainPhase,
  buildMode,
  onSelect,
  onPlaceSettlement,
  onBuildSettlement,
  onBuildCity,
}: InteractiveVerticesLayerProps) {
  const [hoveredLegalVertex, setHoveredLegalVertex] = useState<VertexId | null>(
    null,
  );

  useEffect(() => {
    if (
      hoveredLegalVertex &&
      !legalVertexSet.has(hoveredLegalVertex) &&
      !legalCitySet.has(hoveredLegalVertex)
    ) {
      setHoveredLegalVertex(null);
    }
  }, [hoveredLegalVertex, legalVertexSet, legalCitySet]);

  return (
    <g data-layer="vertices">
      {vertexIds.map((vId) => {
        const p = vertexPositions.get(vId)!;
        const isSelected = selection?.kind === "vertex" && selection.id === vId;
        const isLegal = legalVertexSet.has(vId);
        const isLegalCity = legalCitySet.has(vId);
        const isLegalAny = isLegal || isLegalCity;
        const isHoveredLegal = isLegalAny && hoveredLegalVertex === vId;
        const hasPiece = Boolean(vertexPieces?.[vId]);

        return (
          <g key={vId} className="board-vertex-node">
            {!hasPiece && (isLegal || isSelected) && (
              <circle
                className={`vertex-dot-visual ${isLegal ? "is-legal" : ""} ${isSelected ? "is-selected" : ""}`}
                cx={p.x}
                cy={p.y}
                r={
                  isLegal
                    ? isHoveredLegal
                      ? 10
                      : 7.5
                    : isSelected
                      ? 8
                      : 4
                }
                fill={
                  isLegal || isSelected
                    ? "#ffd166"
                    : "rgba(248, 242, 228, 0.48)"
                }
                stroke={
                  isLegal
                    ? "#9b2f13"
                    : isSelected
                      ? "#c25432"
                      : "rgba(31, 36, 40, 0.4)"
                }
                strokeWidth={isLegal || isSelected ? 2.2 : 1.1}
                pointerEvents="none"
              />
            )}
            {isLegalCity && (
              <circle
                cx={p.x}
                cy={p.y}
                r={isHoveredLegal ? 16 : 14}
                fill="rgba(255, 209, 102, 0.24)"
                stroke="#ffd166"
                strokeWidth="2.6"
                strokeDasharray={isHoveredLegal ? undefined : "4 3"}
                pointerEvents="none"
              />
            )}
            {isLegal && isHoveredLegal && !hasPiece && (
              <TownPiece
                center={p}
                colorHex={viewerColorHex}
                ghost
              />
            )}
            {isLegalCity && isHoveredLegal && (
              <TownPiece city center={p} colorHex={viewerColorHex} ghost />
            )}
            <circle
              cx={p.x}
              cy={p.y}
              r="14"
              fill="transparent"
              style={{ cursor: "pointer" }}
              data-vertex-id={vId}
              data-legal-vertex={isLegal ? "true" : undefined}
              data-legal-city={isLegalCity ? "true" : undefined}
              onMouseEnter={
                isLegalAny ? () => setHoveredLegalVertex(vId) : undefined
              }
              onMouseLeave={
                isLegalAny
                  ? () =>
                      setHoveredLegalVertex((curr) =>
                        curr === vId ? null : curr,
                      )
                  : undefined
              }
              onClick={(e) => {
                e.stopPropagation();
                onSelect({ kind: "vertex", id: vId });
                if (isLegal) {
                  if (isSetupPhase && onPlaceSettlement) {
                    onPlaceSettlement(vId);
                  } else if (
                    isMainPhase &&
                    buildMode === "settlement" &&
                    onBuildSettlement
                  ) {
                    onBuildSettlement(vId);
                  }
                } else if (
                  isLegalCity &&
                  isMainPhase &&
                  buildMode === "city" &&
                  onBuildCity
                ) {
                  onBuildCity(vId);
                }
              }}
            />
          </g>
        );
      })}
    </g>
  );
});

interface PiecesLayerProps {
  edgePieces: PlayerViewDto["edgePieces"] | undefined;
  vertexPieces: PlayerViewDto["vertexPieces"] | undefined;
  edgeToVertices: Readonly<Record<EdgeId, readonly [VertexId, VertexId]>>;
  vertexPositions: Map<VertexId, Point2D>;
  playerColorById: Map<string, string>;
  placedPieces: PlacedPiecesAnimState | null;
}

const PiecesLayer = memo(function PiecesLayer({
  edgePieces,
  vertexPieces,
  edgeToVertices,
  vertexPositions,
  playerColorById,
  placedPieces,
}: PiecesLayerProps) {
  return (
    <g data-layer="pieces" pointerEvents="none" aria-hidden="true">
      {edgePieces &&
        Object.entries(edgePieces).map(([eIdRaw, piece]) => {
          const eId = eIdRaw as EdgeId;
          const verts = edgeToVertices[eId];
          if (!verts) {
            return null;
          }
          const pA = vertexPositions.get(verts[0]);
          const pB = vertexPositions.get(verts[1]);
          if (!pA || !pB) {
            return null;
          }
          const isNewRoad = placedPieces?.roadEdgeIds.includes(eId) ?? false;
          return (
            <g
              key={eId}
              data-piece-road={eId}
              className={isNewRoad ? "road-place-pop" : undefined}
            >
              <RoadPiece
                pA={pA}
                pB={pB}
                colorHex={playerColorById.get(piece.playerId) ?? "#c2442c"}
              />
            </g>
          );
        })}

      {vertexPieces &&
        Object.entries(vertexPieces).map(([vIdRaw, piece]) => {
          const vId = vIdRaw as VertexId;
          const pos = vertexPositions.get(vId);
          if (!pos) {
            return null;
          }
          const colorHex = playerColorById.get(piece.playerId) ?? "#c2442c";
          if (piece.kind === "city") {
            const isNewCity =
              placedPieces?.cityVertexIds.includes(vId) ?? false;
            return (
              <g key={vId} data-piece-city={vId}>
                {isNewCity && (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="16"
                    className="piece-place-ripple"
                    fill="none"
                    stroke="#ffd166"
                    strokeWidth="2.8"
                  />
                )}
                <g className={isNewCity ? "piece-place-pop" : undefined}>
                  <TownPiece city center={pos} colorHex={colorHex} />
                </g>
              </g>
            );
          }
          const isNewSettlement =
            placedPieces?.settlementVertexIds.includes(vId) ?? false;
          return (
            <g key={vId} data-piece-settlement={vId}>
              {isNewSettlement && (
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r="14"
                  className="piece-place-ripple"
                  fill="none"
                  stroke="#ffd166"
                  strokeWidth="2.4"
                />
              )}
              <g className={isNewSettlement ? "piece-place-pop" : undefined}>
                <TownPiece center={pos} colorHex={colorHex} />
              </g>
            </g>
          );
        })}
    </g>
  );
});

export const HexBoard = memo(function HexBoard({
  board,
  gameView,
  selection,
  buildMode = "none",
  highlightedNumber = null,
  placedPieces = null,
  robberAnim = null,
  onSelect,
  onPlaceSettlement,
  onPlaceRoad,
  onBuildRoad,
  onBuildSettlement,
  onBuildCity,
  onMoveRobber,
  onPlaceFreeRoad,
  onRegisterBridge,
  mobileHud = false,
}: HexBoardProps) {
  const boardKey = `${board.layoutId}:${board.seed}:${board.generationMode}`;
  const island = useMemo(() => projectIsland(board.hexes, board.ports), [board.hexes, board.ports]);
  const { land: landHexes, topology: landTopology, centers: hexCenterById, vertices: vertexPositions } = island;
  const camera = useBoardCamera(boardKey, island, onRegisterBridge);
  const recenterTouch = useRef<{ id: number; x: number; y: number } | null>(null);
  const robberGroupRef = useRef<SVGGElement | null>(null);
  const playerColorById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of gameView?.players ?? []) {
      map.set(p.playerId, getPlayerColorHex(p.color));
    }
    return map;
  }, [gameView?.players]);

  const activeRobberHexId = gameView?.board.robberHexId ?? board.robberHexId;
  const activeRobberCenter = activeRobberHexId
    ? hexCenterById.get(activeRobberHexId) ?? null
    : null;

  useEffect(() => {
    const group = robberGroupRef.current;
    if (!group || !activeRobberCenter) {
      return;
    }

    if (!robberAnim || robberAnim.durationMs <= 0) {
      group.setAttribute(
        "transform",
        `translate(${activeRobberCenter.x.toFixed(2)}, ${(activeRobberCenter.y - 1).toFixed(2)})`,
      );
      return;
    }

    const fromCenter = hexCenterById.get(robberAnim.fromHexId);
    const toCenter = hexCenterById.get(robberAnim.toHexId);
    if (!fromCenter || !toCenter) {
      group.setAttribute(
        "transform",
        `translate(${activeRobberCenter.x.toFixed(2)}, ${(activeRobberCenter.y - 1).toFixed(2)})`,
      );
      return;
    }

    const startTime = performance.now();
    const ctrl = computeArcControlPoint(fromCenter, toCenter, 0);
    let rafId = 0;

    const tick = (now: number) => {
      const rawT = Math.min(
        1,
        Math.max(0, (now - startTime) / Math.max(1, robberAnim.durationMs)),
      );
      const eased = easeInOutCubic(rawT);
      const pos = evalQuadraticBezier(fromCenter, ctrl, toCenter, eased);
      const scale = 1 + Math.sin(rawT * Math.PI) * 0.22;
      group.setAttribute(
        "transform",
        `translate(${pos.x.toFixed(2)}, ${(pos.y - 1).toFixed(2)}) scale(${scale.toFixed(3)})`,
      );
      if (rawT < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        group.setAttribute(
          "transform",
          `translate(${toCenter.x.toFixed(2)}, ${(toCenter.y - 1).toFixed(2)})`,
        );
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      group.setAttribute(
        "transform",
        `translate(${activeRobberCenter.x.toFixed(2)}, ${(activeRobberCenter.y - 1).toFixed(2)})`,
      );
    };
  }, [robberAnim, activeRobberCenter, hexCenterById]);

  const viewerColorHex = gameView
    ? (playerColorById.get(gameView.viewerPlayerId) ?? "#c2442c")
    : "#c2442c";

  const isSetupPhase =
    gameView?.phase === "SETUP_FORWARD" || gameView?.phase === "SETUP_REVERSE";
  const isMainPhase = gameView?.phase === "MAIN";
  const isRoadBuildingPhase = gameView?.phase === "ROAD_BUILDING";
  const isMoveRobberPhase = gameView?.phase === "MOVE_ROBBER";

  const legalRobberHexSet = useMemo(() => {
    if (isMoveRobberPhase) {
      return new Set<HexId>(gameView?.legalRobberHexes ?? []);
    }
    return new Set<HexId>();
  }, [isMoveRobberPhase, gameView?.legalRobberHexes]);

  const legalVertexSet = useMemo(() => {
    if (isSetupPhase) {
      return new Set<VertexId>(gameView?.legalVertices ?? []);
    }
    if (isMainPhase && buildMode === "settlement") {
      return new Set<VertexId>(gameView?.legalSettlementVertices ?? []);
    }
    return new Set<VertexId>();
  }, [
    isSetupPhase,
    isMainPhase,
    buildMode,
    gameView?.legalVertices,
    gameView?.legalSettlementVertices,
  ]);

  const legalCitySet = useMemo(() => {
    if (isMainPhase && buildMode === "city") {
      return new Set<VertexId>(gameView?.legalCityVertices ?? []);
    }
    return new Set<VertexId>();
  }, [isMainPhase, buildMode, gameView?.legalCityVertices]);

  const legalEdgeSet = useMemo(() => {
    if (isSetupPhase) {
      return new Set<EdgeId>(gameView?.legalEdges ?? []);
    }
    if ((isMainPhase && buildMode === "road") || isRoadBuildingPhase) {
      return new Set<EdgeId>(gameView?.legalRoadEdges ?? []);
    }
    return new Set<EdgeId>();
  }, [
    isSetupPhase,
    isMainPhase,
    isRoadBuildingPhase,
    buildMode,
    gameView?.legalEdges,
    gameView?.legalRoadEdges,
  ]);

  return (
    <div
      ref={camera.stage}
      className="board-stage"
      data-testid="hex-board-stage"
    >
      <Sea compass />
      <div ref={camera.fit} className="board-fit" aria-hidden="true"/>
      <svg
        ref={camera.svg}
        className="board-svg"
        {...camera.gestures}
        onClickCapture={(event) => {
          if (camera.moved.current && event.detail > 0) event.stopPropagation();
        }}
        role="group"
        aria-label="Tablero hexagonal de Hexia"
      >
        <g ref={camera.world}>
          <IslandArt island={island} compact={mobileHud} />
          <TokensLayer
            compact={mobileHud}
            landHexes={landHexes}
            hexCenterById={hexCenterById}
            activeRobberHexId={activeRobberHexId}
            highlightedNumber={highlightedNumber}
            isMoveRobberPhase={isMoveRobberPhase}
            legalRobberHexSet={legalRobberHexSet}
            robberGroupRef={robberGroupRef}
            activeRobberCenter={activeRobberCenter}
            onMoveRobber={onMoveRobber}
          />

          <InteractiveEdgesLayer
            edgeIds={landTopology.edgeIds}
            edgeToVertices={landTopology.edgeToVertices}
            vertexPositions={vertexPositions}
            selection={selection}
            legalEdgeSet={legalEdgeSet}
            viewerColorHex={viewerColorHex}
            isSetupPhase={isSetupPhase}
            isRoadBuildingPhase={isRoadBuildingPhase}
            isMainPhase={isMainPhase}
            buildMode={buildMode}
            onSelect={onSelect}
            onPlaceRoad={onPlaceRoad}
            onPlaceFreeRoad={onPlaceFreeRoad}
            onBuildRoad={onBuildRoad}
          />

          <InteractiveVerticesLayer
            vertexIds={landTopology.vertexIds}
            vertexPositions={vertexPositions}
            vertexPieces={gameView?.vertexPieces}
            selection={selection}
            legalVertexSet={legalVertexSet}
            legalCitySet={legalCitySet}
            viewerColorHex={viewerColorHex}
            isSetupPhase={isSetupPhase}
            isMainPhase={isMainPhase}
            buildMode={buildMode}
            onSelect={onSelect}
            onPlaceSettlement={onPlaceSettlement}
            onBuildSettlement={onBuildSettlement}
            onBuildCity={onBuildCity}
          />

          <PiecesLayer
            edgePieces={gameView?.edgePieces}
            vertexPieces={gameView?.vertexPieces}
            edgeToVertices={landTopology.edgeToVertices}
            vertexPositions={vertexPositions}
            playerColorById={playerColorById}
            placedPieces={placedPieces}
          />
        </g>
      </svg>
      {mobileHud && (
        <button
          type="button"
          className="mobile-recenter-button"
          data-testid="recenter-board-btn"
          aria-label="Recentrar tablero"
          onPointerDown={(event) => {
            if (event.pointerType !== "touch" || !event.isPrimary) return;
            recenterTouch.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          }}
          onPointerUp={(event) => {
            const start = recenterTouch.current;
            if (!start || start.id !== event.pointerId) return;
            recenterTouch.current = null;
            // A browser can suppress the compatibility click after a board gesture.
            if (Math.hypot(event.clientX - start.x, event.clientY - start.y) <= 8) {
              camera.recenter();
            }
          }}
          onPointerCancel={() => { recenterTouch.current = null; }}
          onClick={camera.recenter}
        >
          <span aria-hidden="true">⊙</span>
        </button>
      )}
    </div>
  );
});
