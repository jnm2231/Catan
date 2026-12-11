import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
import { NUMBER_PIPS } from "@catan/engine";
import {
  type EdgeId,
  type HexId,
  type VertexId,
  buildBoardTopology,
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
import {
  HEX_SIZE,
  axialToPixel,
  computeBoardBounds,
  getHexCornerPoints,
  pointsToSvgString,
  vertexIdToPixel,
  type Point2D,
} from "../../lib/hex-projection.js";
import { PLAYER_COLOR_META } from "../../lib/player-colors.js";
import { CityPiece25D, RoadPiece25D, SettlementPiece25D } from "./PieceArt.js";
import { PortAsset } from "./PortAsset.js";
import { TERRAIN_FILLS, TerrainMotif } from "./TerrainArt.js";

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

interface Camera {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

const MIN_ZOOM = 0.55;
const MAX_ZOOM = 2.4;
const VIEWPORT_W = 860;
const VIEWPORT_H = 660;
const DESKTOP_VIEWBOX = `0 0 ${VIEWPORT_W} ${VIEWPORT_H}`;

const HEX_CORNER_POINTS_STR = pointsToSvgString(
  getHexCornerPoints({ x: 0, y: 0 }, HEX_SIZE),
);

function getPlayerColorHex(color: string | undefined): string {
  if (color && color in PLAYER_COLOR_META) {
    return PLAYER_COLOR_META[color as PlayerColor].hex;
  }
  return "#c2442c";
}

function formatWorldTransform(cam: Camera): string {
  return `translate(${cam.x.toFixed(2)}, ${cam.y.toFixed(2)}) scale(${cam.scale.toFixed(4)})`;
}

interface StaticBoardLayersProps {
  seaHexes: readonly BoardStateDto["hexes"][number][];
  landHexes: readonly BoardStateDto["hexes"][number][];
  ports: BoardStateDto["ports"];
  hexCenterById: Map<string, Point2D>;
  vertexPositions: Map<VertexId, Point2D>;
}

const StaticBoardLayers = memo(function StaticBoardLayers({
  seaHexes,
  landHexes,
  ports,
  hexCenterById,
  vertexPositions,
}: StaticBoardLayersProps) {
  return (
    <>
      {/* Capa 1: Océano (no hit-test / no a11y nodes) */}
      <g data-layer="ocean" pointerEvents="none" aria-hidden="true">
        {seaHexes.map((hex) => {
          const center = hexCenterById.get(hex.id)!;
          return (
            <g
              key={hex.id}
              transform={`translate(${center.x.toFixed(2)}, ${center.y.toFixed(2)})`}
            >
              <polygon
                points={HEX_CORNER_POINTS_STR}
                fill={TERRAIN_FILLS.sea}
                stroke="#1c5980"
                strokeWidth="1.5"
              />
              <TerrainMotif terrain="sea" />
            </g>
          );
        })}
      </g>

      {/* Capa 2: Terrenos (no hit-test) */}
      <g data-layer="terrain" pointerEvents="none" aria-hidden="true">
        {landHexes.map((hex) => {
          const center = hexCenterById.get(hex.id)!;
          return (
            <g
              key={hex.id}
              data-hex-id={hex.id}
              transform={`translate(${center.x.toFixed(2)}, ${center.y.toFixed(2)})`}
            >
              <polygon
                points={HEX_CORNER_POINTS_STR}
                fill={TERRAIN_FILLS[hex.terrain]}
                stroke="#f0e3c6"
                strokeWidth="3"
              />
              <TerrainMotif terrain={hex.terrain} />
            </g>
          );
        })}
      </g>

      {/* Capa 3: Puertos ilustrados (no hit-test) */}
      <g data-layer="ports" pointerEvents="none" aria-hidden="true">
        {ports.map((port) => {
          const seaCenter = hexCenterById.get(port.seaHexId);
          const pA = vertexPositions.get(port.vertices[0]);
          const pB = vertexPositions.get(port.vertices[1]);
          if (!seaCenter || !pA || !pB) {
            return null;
          }
          return (
            <PortAsset
              key={port.id}
              id={port.id}
              kind={port.kind}
              pA={pA}
              pB={pB}
              seaCenter={seaCenter}
            />
          );
        })}
      </g>
    </>
  );
});

interface TokensLayerProps {
  landHexes: readonly BoardStateDto["hexes"][number][];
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
        const isHot = hex.numberToken === 6 || hex.numberToken === 8;
        const pips =
          hex.numberToken !== null ? (NUMBER_PIPS[hex.numberToken] ?? 0) : 0;

        return (
          <g
            key={hex.id}
            transform={`translate(${center.x.toFixed(2)}, ${center.y.toFixed(2)})`}
          >
            {hex.numberToken !== null && (
              <g pointerEvents="none" aria-hidden="true">
                <TileHighlight
                  numberToken={hex.numberToken}
                  pips={pips}
                  isHot={isHot}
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
          <ellipse cx="0" cy="14" rx="9" ry="4" fill="#2c2a29" />
          <path
            d="M-6,13 L-4,-3 L4,-3 L6,13 Z"
            fill="#3b3836"
            stroke="#f8f2e4"
            strokeWidth="1.2"
          />
          <circle
            cx="0"
            cy="-7"
            r="5.5"
            fill="#3b3836"
            stroke="#f8f2e4"
            strokeWidth="1.2"
          />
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
              <RoadPiece25D pA={pA} pB={pB} colorHex={viewerColorHex} ghost />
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
            {!hasPiece && (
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
              <SettlementPiece25D
                center={p}
                colorHex={viewerColorHex}
                ghost
              />
            )}
            {isLegalCity && isHoveredLegal && (
              <CityPiece25D center={p} colorHex={viewerColorHex} ghost />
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
              <RoadPiece25D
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
                  <CityPiece25D center={pos} colorHex={colorHex} />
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
                <SettlementPiece25D center={pos} colorHex={colorHex} />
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
  const boardKey = `${board.layoutId}:${board.seed}:${board.generationMode}:${board.hexes.length}:${board.ports.length}:${board.hexes.map((h) => `${h.terrain[0] ?? ""}${h.numberToken ?? ""}`).join(",")}`;

  const landHexes = useMemo(
    () => board.hexes.filter((h) => h.terrain !== "sea"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boardKey],
  );
  const seaHexes = useMemo(
    () => board.hexes.filter((h) => h.terrain === "sea"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boardKey],
  );
  const staticPorts = useMemo(
    () => board.ports,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boardKey],
  );

  const landTopology = useMemo(
    () => buildBoardTopology(landHexes.map((h) => h.coord)),
    [landHexes],
  );

  const hexCenterById = useMemo(() => {
    const map = new Map<string, Point2D>();
    for (const h of board.hexes) {
      map.set(h.id, axialToPixel(h.coord, HEX_SIZE));
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardKey]);

  const bounds = useMemo(
    () => computeBoardBounds(board.hexes.map((h) => h.coord), HEX_SIZE),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boardKey],
  );

  const computeInitialCamera = useCallback((): Camera => {
    const fitScale = Math.min(
      1.18,
      Math.max(
        MIN_ZOOM,
        Math.min(
          (VIEWPORT_W - 60) / bounds.width,
          (VIEWPORT_H - 90) / bounds.height,
        ),
      ),
    );
    return {
      x: VIEWPORT_W / 2 - bounds.centerX * fitScale,
      y: VIEWPORT_H / 2 - bounds.centerY * fitScale - 14,
      scale: fitScale,
    };
  }, [bounds]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportFitRef = useRef<HTMLDivElement | null>(null);
  const [mobileViewBox, setMobileViewBox] = useState(DESKTOP_VIEWBOX);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const fit = viewportFitRef.current;
    if (!mobileHud || !stage || !fit) return;

    const fitBoardToHud = () => {
      const stageRect = stage.getBoundingClientRect();
      const fitRect = fit.getBoundingClientRect();
      const pixelsPerUnit = Math.min(
        fitRect.width / VIEWPORT_W,
        fitRect.height / VIEWPORT_H,
      );
      if (pixelsPerUnit <= 0) return;

      // Keep the camera in the same coordinates as the desktop board. Extending
      // its viewBox to the whole stage lets the world render behind the HUD.
      const centerX = fitRect.left - stageRect.left + fitRect.width / 2;
      const centerY = fitRect.top - stageRect.top + fitRect.height / 2;
      setMobileViewBox([
        VIEWPORT_W / 2 - centerX / pixelsPerUnit,
        VIEWPORT_H / 2 - centerY / pixelsPerUnit,
        stageRect.width / pixelsPerUnit,
        stageRect.height / pixelsPerUnit,
      ].join(" "));
    };

    fitBoardToHud();
    const observer = new ResizeObserver(fitBoardToHud);
    observer.observe(stage);
    observer.observe(fit);
    window.addEventListener("resize", fitBoardToHud);
    window.screen.orientation?.addEventListener("change", fitBoardToHud);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fitBoardToHud);
      window.screen.orientation?.removeEventListener("change", fitBoardToHud);
    };
  }, [mobileHud]);
  const worldGroupRef = useRef<SVGGElement | null>(null);
  const robberGroupRef = useRef<SVGGElement | null>(null);

  const cameraRef = useRef<Camera>(computeInitialCamera());
  const rafCamRef = useRef<number>(0);
  const lastBoardKeyRef = useRef<string>(boardKey);

  const applyCameraDom = useCallback((cam: Camera) => {
    worldGroupRef.current?.setAttribute("transform", formatWorldTransform(cam));
    stageRef.current?.setAttribute(
      "data-zoom-percent",
      String(Math.round(cam.scale * 100)),
    );
  }, []);

  const scheduleCameraApply = useCallback(() => {
    if (rafCamRef.current) {
      return;
    }
    rafCamRef.current = window.requestAnimationFrame(() => {
      rafCamRef.current = 0;
      applyCameraDom(cameraRef.current);
    });
  }, [applyCameraDom]);

  useEffect(() => {
    return () => {
      if (rafCamRef.current) {
        window.cancelAnimationFrame(rafCamRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (lastBoardKeyRef.current !== boardKey) {
      lastBoardKeyRef.current = boardKey;
      const nextCam = computeInitialCamera();
      cameraRef.current = nextCam;
      applyCameraDom(nextCam);
    }
  }, [boardKey, computeInitialCamera, applyCameraDom]);

  const touchPointers = useRef(new Map<number, Point2D>());
  const touchMoved = useRef(false);
  const recenterTouch = useRef<{ id: number; x: number; y: number } | null>(null);

  const recenter = () => {
    touchPointers.current.clear();
    touchMoved.current = false;
    const nextCam = computeInitialCamera();
    cameraRef.current = nextCam;
    applyCameraDom(nextCam);
  };

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
    scaleX: number;
    scaleY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (!onRegisterBridge) {
      return undefined;
    }
    onRegisterBridge({
      hexToScreen: (hexId: string) => {
        const svg = svgRef.current;
        const world = worldGroupRef.current;
        const center = hexCenterById.get(hexId);
        if (!svg || !world || !center) {
          return null;
        }
        const ctm = world.getScreenCTM();
        if (!ctm) {
          return null;
        }
        const pt = svg.createSVGPoint();
        pt.x = center.x;
        pt.y = center.y;
        const screenPt = pt.matrixTransform(ctm);
        return { x: screenPt.x, y: screenPt.y };
      },
    });
    return () => {
      onRegisterBridge(null);
    };
  }, [onRegisterBridge, hexCenterById]);

  const zoomByFactor = useCallback(
    (factor: number, pivotX: number, pivotY: number, immediate = false) => {
      const prev = cameraRef.current;
      const nextScale = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, prev.scale * factor),
      );
      const ratio = nextScale / prev.scale;
      const nextCam: Camera = {
        scale: nextScale,
        x: pivotX - (pivotX - prev.x) * ratio,
        y: pivotY - (pivotY - prev.y) * ratio,
      };
      cameraRef.current = nextCam;
      if (immediate) {
        applyCameraDom(nextCam);
      } else {
        scheduleCameraApply();
      }
    },
    [applyCameraDom, scheduleCameraApply],
  );

  // Use a native non-passive wheel listener on the playable SVG area so zooming
  // never leaks into page scrolling while leaving scrolling outside the board intact.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) {
      return;
    }
    const onNativeWheel = (event: globalThis.WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const factor = event.deltaY < 0 ? 1.12 : 0.89;
      const matrix = mobileHud ? svg.getScreenCTM()?.inverse() : undefined;
      const pivot = matrix
        ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix)
        : {
            x: (event.clientX - rect.left) * VIEWPORT_W / rect.width,
            y: (event.clientY - rect.top) * VIEWPORT_H / rect.height,
          };
      zoomByFactor(factor, pivot.x, pivot.y);
    };
    svg.addEventListener("wheel", onNativeWheel, { passive: false });
    return () => {
      svg.removeEventListener("wheel", onNativeWheel);
    };
  }, [mobileHud, zoomByFactor]);

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) {
      return;
    }
    const touches = touchPointers.current;
    if (touches.size === 0) touchMoved.current = false;

    if (event.pointerType === "touch") {
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.size > 1) touchMoved.current = true;
      return;
    }
    const svg = svgRef.current;
    if (!svg) {
      return;
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const matrix = mobileHud ? svg.getScreenCTM()?.inverse() : undefined;
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y,
      scaleX: matrix?.a ?? VIEWPORT_W / rect.width,
      scaleY: matrix?.d ?? VIEWPORT_H / rect.height,
      moved: false,
    };
  };

  const handleTouchMove = (event: PointerEvent<SVGSVGElement>) => {
    const touches = touchPointers.current;
    const [first, second] = touches.keys();
    const previous = touches.get(event.pointerId);
    const matrix = event.currentTarget.getScreenCTM()?.inverse();
    if (!previous || !matrix || (event.pointerId !== first && event.pointerId !== second)) {
      return;
    }

    const next = { x: event.clientX, y: event.clientY };
    if (!touchMoved.current && Math.hypot(next.x - previous.x, next.y - previous.y) <= 5) {
      return;
    }

    const otherId = event.pointerId === first ? second : first;
    const other = otherId === undefined ? undefined : touches.get(otherId);
    const previousCenter = other
      ? new DOMPoint((previous.x + other.x) / 2, (previous.y + other.y) / 2)
      : new DOMPoint(previous.x, previous.y);
    const nextCenter = other
      ? new DOMPoint((next.x + other.x) / 2, (next.y + other.y) / 2)
      : new DOMPoint(next.x, next.y);
    const pivot = previousCenter.matrixTransform(matrix);
    const destination = nextCenter.matrixTransform(matrix);

    if (other) {
      const previousDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
      const nextDistance = Math.hypot(next.x - other.x, next.y - other.y);
      if (previousDistance > 0 && nextDistance > 0) {
        zoomByFactor(nextDistance / previousDistance, pivot.x, pivot.y);
      }
    }
    cameraRef.current = {
      ...cameraRef.current,
      x: cameraRef.current.x + destination.x - pivot.x,
      y: cameraRef.current.y + destination.y - pivot.y,
    };
    touches.set(event.pointerId, next);
    touchMoved.current = true;
    scheduleCameraApply();
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerType === "touch") {
      handleTouchMove(event);
      return;
    }
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const dxScreen = event.clientX - drag.startX;
    const dyScreen = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dxScreen, dyScreen) <= 5) {
      return;
    }
    drag.moved = true;
    cameraRef.current = {
      ...cameraRef.current,
      x: drag.camX + dxScreen * drag.scaleX,
      y: drag.camY + dyScreen * drag.scaleY,
    };
    scheduleCameraApply();
  };

  const handlePointerUp = (event: PointerEvent<SVGSVGElement>) => {
    touchPointers.current.delete(event.pointerId);
    dragStateRef.current = null;
  };

  const vertexPositions = useMemo(() => {
    const map = new Map<VertexId, Point2D>();
    for (const vId of landTopology.vertexIds) {
      map.set(vId, vertexIdToPixel(vId, HEX_SIZE));
    }
    return map;
  }, [landTopology.vertexIds]);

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
      ref={stageRef}
      className="board-stage"
      data-testid="hex-board-stage"
      data-zoom-percent={Math.round(cameraRef.current.scale * 100)}
    >
      {mobileHud && (
        <div ref={viewportFitRef} className="mobile-board-fit" aria-hidden="true" />
      )}
      <svg
        ref={svgRef}
        className="board-svg"
        viewBox={mobileHud ? mobileViewBox : DESKTOP_VIEWBOX}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={handlePointerUp}
        onClickCapture={(event) => {
          if (touchMoved.current && event.detail > 0) event.stopPropagation();
        }}
        onDoubleClick={recenter}
        role="img"
        aria-label="Tablero hexagonal de Hexia"
      >
        <g
          ref={worldGroupRef}
          transform={formatWorldTransform(cameraRef.current)}
        >
          <StaticBoardLayers
            seaHexes={seaHexes}
            landHexes={landHexes}
            ports={staticPorts}
            hexCenterById={hexCenterById}
            vertexPositions={vertexPositions}
          />

          <TokensLayer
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
              recenter();
            }
          }}
          onPointerCancel={() => { recenterTouch.current = null; }}
          onClick={recenter}
        >
          <span aria-hidden="true">⊙</span>
        </button>
      )}
    </div>
  );
});
