import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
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
  TileHighlightState,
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
  producingHexIds?: ReadonlySet<string>;
  tileHighlight?: TileHighlightState | null;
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
  onRegisterBridge?: (bridge: HexScreenBridge | null) => void;
}

const MIN_ZOOM = 0.55;
const MAX_ZOOM = 2.4;
const VIEWPORT_W = 860;
const VIEWPORT_H = 660;

function getPlayerColorHex(color: string | undefined): string {
  if (color && color in PLAYER_COLOR_META) {
    return PLAYER_COLOR_META[color as PlayerColor].hex;
  }
  return "#c2442c";
}

export function HexBoard({
  board,
  gameView,
  selection,
  buildMode = "none",
  producingHexIds,
  tileHighlight = null,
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
}: HexBoardProps) {
  const landHexes = useMemo(
    () => board.hexes.filter((h) => h.terrain !== "sea"),
    [board.hexes],
  );
  const seaHexes = useMemo(
    () => board.hexes.filter((h) => h.terrain === "sea"),
    [board.hexes],
  );

  const landTopology = useMemo(
    () => buildBoardTopology(landHexes.map((h) => h.coord)),
    [landHexes],
  );

  const hexCenterById = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    for (const h of board.hexes) {
      map.set(h.id, axialToPixel(h.coord, HEX_SIZE));
    }
    return map;
  }, [board.hexes]);

  const boardKey = `${board.layoutId}:${board.seed}`;
  const bounds = useMemo(
    () => computeBoardBounds(board.hexes.map((h) => h.coord), HEX_SIZE),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boardKey],
  );

  const computeInitialCamera = useCallback(() => {
    const fitScale = Math.min(
      1.25,
      Math.max(
        MIN_ZOOM,
        Math.min(
          (VIEWPORT_W - 40) / bounds.width,
          (VIEWPORT_H - 40) / bounds.height,
        ),
      ),
    );
    return {
      x: VIEWPORT_W / 2 - bounds.centerX * fitScale,
      y: VIEWPORT_H / 2 - bounds.centerY * fitScale,
      scale: fitScale,
    };
  }, [bounds]);

  const [camera, setCamera] = useState(computeInitialCamera);
  const [hoveredVertex, setHoveredVertex] = useState<VertexId | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<EdgeId | null>(null);
  const lastBoardKeyRef = useRef<string>(boardKey);

  useEffect(() => {
    if (lastBoardKeyRef.current !== boardKey) {
      lastBoardKeyRef.current = boardKey;
      setCamera(computeInitialCamera());
    }
  }, [boardKey, computeInitialCamera]);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
    moved: boolean;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const worldGroupRef = useRef<SVGGElement | null>(null);
  const robberGroupRef = useRef<SVGGElement | null>(null);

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
    (factor: number, pivotX: number, pivotY: number) => {
      setCamera((prev) => {
        const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: pivotX - (pivotX - prev.x) * ratio,
          y: pivotY - (pivotY - prev.y) * ratio,
        };
      });
    },
    [],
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
      const scaleX = VIEWPORT_W / rect.width;
      const scaleY = VIEWPORT_H / rect.height;
      const pivotX = (event.clientX - rect.left) * scaleX;
      const pivotY = (event.clientY - rect.top) * scaleY;
      const factor = event.deltaY < 0 ? 1.12 : 0.89;
      zoomByFactor(factor, pivotX, pivotY);
    };
    svg.addEventListener("wheel", onNativeWheel, { passive: false });
    return () => {
      svg.removeEventListener("wheel", onNativeWheel);
    };
  }, [zoomByFactor]);

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) {
      return;
    }
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      camX: camera.x,
      camY: camera.y,
      moved: false,
    };
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const svg = svgRef.current;
    if (!svg) {
      return;
    }
    const dxScreen = event.clientX - drag.startX;
    const dyScreen = event.clientY - drag.startY;
    if (Math.hypot(dxScreen, dyScreen) > 5) {
      drag.moved = true;
    }
    if (!drag.moved) {
      return;
    }
    const rect = svg.getBoundingClientRect();
    const dxSvg = dxScreen * (VIEWPORT_W / rect.width);
    const dySvg = dyScreen * (VIEWPORT_H / rect.height);
    setCamera((prev) => ({
      ...prev,
      x: drag.camX + dxSvg,
      y: drag.camY + dySvg,
    }));
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const vertexPositions = useMemo(() => {
    const map = new Map<VertexId, { x: number; y: number }>();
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
    <div className="board-stage" data-testid="hex-board-stage">
      <div className="board-controls">
        <button
          type="button"
          className="btn btn-outline btn-xs"
          onClick={() => zoomByFactor(1.18, VIEWPORT_W / 2, VIEWPORT_H / 2)}
          aria-label="Acercar tablero"
        >
          +
        </button>
        <button
          type="button"
          className="btn btn-outline btn-xs"
          onClick={() => zoomByFactor(0.85, VIEWPORT_W / 2, VIEWPORT_H / 2)}
          aria-label="Alejar tablero"
        >
          −
        </button>
        <button
          type="button"
          className="btn btn-outline btn-xs"
          onClick={() => setCamera(computeInitialCamera())}
        >
          Centrar
        </button>
        <span className="zoom-readout" data-testid="board-zoom-label">
          {Math.round(camera.scale * 100)}%
        </span>
      </div>

      <svg
        ref={svgRef}
        className="board-svg"
        viewBox={`0 0 ${VIEWPORT_W} ${VIEWPORT_H}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="img"
        aria-label="Tablero hexagonal de Hexia"
      >
        <rect
          x="0"
          y="0"
          width={VIEWPORT_W}
          height={VIEWPORT_H}
          fill="#0c2a3e"
        />

        <g
          ref={worldGroupRef}
          transform={`translate(${camera.x.toFixed(2)}, ${camera.y.toFixed(2)}) scale(${camera.scale.toFixed(4)})`}
        >
          {/* Capa 1: Océano */}
          <g data-layer="ocean">
            {seaHexes.map((hex) => {
              const center = hexCenterById.get(hex.id)!;
              return (
                <g
                  key={hex.id}
                  transform={`translate(${center.x.toFixed(2)}, ${center.y.toFixed(2)})`}
                >
                  <polygon
                    points={pointsToSvgString(
                      getHexCornerPoints({ x: 0, y: 0 }, HEX_SIZE),
                    )}
                    fill={TERRAIN_FILLS.sea}
                    stroke="#1c5980"
                    strokeWidth="1.5"
                  />
                  <TerrainMotif terrain="sea" />
                  <title>{`Océano (${hex.id})`}</title>
                </g>
              );
            })}
          </g>

          {/* Capa 2: Terrenos */}
          <g data-layer="terrain">
            {landHexes.map((hex) => {
              const center = hexCenterById.get(hex.id)!;
              return (
                <g
                  key={hex.id}
                  data-hex-id={hex.id}
                  transform={`translate(${center.x.toFixed(2)}, ${center.y.toFixed(2)})`}
                >
                  <polygon
                    points={pointsToSvgString(
                      getHexCornerPoints({ x: 0, y: 0 }, HEX_SIZE),
                    )}
                    fill={TERRAIN_FILLS[hex.terrain]}
                    stroke="#f0e3c6"
                    strokeWidth="3"
                  />
                  <TerrainMotif terrain={hex.terrain} />
                </g>
              );
            })}
          </g>

          {/* Capa 3: Puertos ilustrados */}
          <g data-layer="ports">
            {board.ports.map((port) => {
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

          {/* Capa 4: Fichas numéricas, ladrón y resaltado de producción */}
          <g data-layer="tokens">
            {landHexes.map((hex) => {
              const center = hexCenterById.get(hex.id)!;
              const activeRobberHexId =
                gameView?.board.robberHexId ?? board.robberHexId;
              const isRobber = activeRobberHexId === hex.id;
              const isProducing = producingHexIds?.has(hex.id) ?? false;
              const isRolledNumber =
                !isRobber &&
                tileHighlight !== null &&
                hex.numberToken !== null &&
                hex.numberToken === tileHighlight.rolledNumber;
              const isHot = hex.numberToken === 6 || hex.numberToken === 8;
              const pips =
                hex.numberToken !== null
                  ? (NUMBER_PIPS[hex.numberToken] ?? 0)
                  : 0;

              return (
                <g
                  key={hex.id}
                  transform={`translate(${center.x.toFixed(2)}, ${center.y.toFixed(2)})`}
                >
                  <TileHighlight
                    isRolledNumber={isRolledNumber}
                    isProducing={isProducing}
                  />
                  {hex.numberToken !== null && (
                    <>
                      <circle
                        cx="0"
                        cy="0"
                        r="19"
                        fill="#f8f1df"
                        stroke="#b59e72"
                        strokeWidth="2"
                      />
                      <text
                        x="0"
                        y="3"
                        textAnchor="middle"
                        fontSize="16"
                        fontWeight="800"
                        fontFamily="Georgia, serif"
                        fill={isHot ? "#b8291d" : "#1f2428"}
                      >
                        {hex.numberToken}
                      </text>
                      <text
                        x="0"
                        y="13"
                        textAnchor="middle"
                        fontSize="7"
                        letterSpacing="1"
                        fill={isHot ? "#b8291d" : "#4e565e"}
                      >
                        {"•".repeat(pips)}
                      </text>
                    </>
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

          {/* Capa 5: Aristas interactivas y resaltado legal */}
          <g data-layer="edges">
            {landTopology.edgeIds.map((eId) => {
              const [vA, vB] = landTopology.edgeToVertices[eId]!;
              const pA = vertexPositions.get(vA)!;
              const pB = vertexPositions.get(vB)!;
              const isSelected =
                selection?.kind === "edge" && selection.id === eId;
              const isHovered = hoveredEdge === eId;
              const isLegal = legalEdgeSet.has(eId);

              return (
                <g key={eId}>
                  {(isLegal || isSelected || isHovered) && (
                    <line
                      x1={pA.x}
                      y1={pA.y}
                      x2={pB.x}
                      y2={pB.y}
                      stroke={
                        isSelected
                          ? "#ffd166"
                          : isLegal
                            ? "#ffe082"
                            : "#ffffff"
                      }
                      strokeWidth={isLegal ? 8 : isSelected ? 7 : 5}
                      strokeLinecap="round"
                      strokeDasharray={isLegal && !isHovered ? "6 4" : undefined}
                      opacity={isLegal ? 0.85 : 0.9}
                      pointerEvents="none"
                    />
                  )}
                  {isLegal && isHovered && (
                    <RoadPiece25D
                      pA={pA}
                      pB={pB}
                      colorHex={viewerColorHex}
                      ghost
                    />
                  )}
                  <line
                    x1={pA.x}
                    y1={pA.y}
                    x2={pB.x}
                    y2={pB.y}
                    stroke="transparent"
                    strokeWidth="14"
                    strokeLinecap="round"
                    style={{ cursor: "pointer" }}
                    data-edge-id={eId}
                    data-legal-edge={isLegal ? "true" : undefined}
                    onMouseEnter={() => setHoveredEdge(eId)}
                    onMouseLeave={() =>
                      setHoveredEdge((curr) => (curr === eId ? null : curr))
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

          {/* Capa 6: Vértices interactivos y resaltado legal */}
          <g data-layer="vertices">
            {landTopology.vertexIds.map((vId) => {
              const p = vertexPositions.get(vId)!;
              const isSelected =
                selection?.kind === "vertex" && selection.id === vId;
              const isHovered = hoveredVertex === vId;
              const isLegal = legalVertexSet.has(vId);
              const isLegalCity = legalCitySet.has(vId);
              const hasPiece = Boolean(gameView?.vertexPieces[vId]);

              return (
                <g key={vId}>
                  {!hasPiece && (
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isLegal ? (isHovered ? 10 : 7.5) : isSelected ? 8 : isHovered ? 7 : 4}
                      fill={
                        isLegal
                          ? "#ffd166"
                          : isSelected
                            ? "#ffd166"
                            : isHovered
                              ? "#ffffff"
                              : "rgba(248, 242, 228, 0.48)"
                      }
                      stroke={
                        isLegal
                          ? "#9b2f13"
                          : isSelected || isHovered
                            ? "#c25432"
                            : "rgba(31, 36, 40, 0.4)"
                      }
                      strokeWidth={isLegal ? 2.2 : isSelected ? 2.2 : 1.1}
                      pointerEvents="none"
                    />
                  )}
                  {isLegalCity && (
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isHovered ? 16 : 14}
                      fill="rgba(255, 209, 102, 0.24)"
                      stroke="#ffd166"
                      strokeWidth="2.6"
                      strokeDasharray={isHovered ? undefined : "4 3"}
                      pointerEvents="none"
                    />
                  )}
                  {isLegal && isHovered && !hasPiece && (
                    <SettlementPiece25D
                      center={p}
                      colorHex={viewerColorHex}
                      ghost
                    />
                  )}
                  {isLegalCity && isHovered && (
                    <CityPiece25D
                      center={p}
                      colorHex={viewerColorHex}
                      ghost
                    />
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
                    onMouseEnter={() => setHoveredVertex(vId)}
                    onMouseLeave={() =>
                      setHoveredVertex((curr) => (curr === vId ? null : curr))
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

          {/* Capa 7: Piezas colocadas 2.5D */}
          <g data-layer="pieces">
            {gameView &&
              Object.entries(gameView.edgePieces).map(([eIdRaw, piece]) => {
                const eId = eIdRaw as EdgeId;
                const verts = landTopology.edgeToVertices[eId];
                if (!verts) {
                  return null;
                }
                const pA = vertexPositions.get(verts[0]);
                const pB = vertexPositions.get(verts[1]);
                if (!pA || !pB) {
                  return null;
                }
                const isNewRoad =
                  placedPieces?.roadEdgeIds.includes(eId) ?? false;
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

            {gameView &&
              Object.entries(gameView.vertexPieces).map(([vIdRaw, piece]) => {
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
                          pointerEvents="none"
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
                        pointerEvents="none"
                      />
                    )}
                    <g
                      className={isNewSettlement ? "piece-place-pop" : undefined}
                    >
                      <SettlementPiece25D center={pos} colorHex={colorHex} />
                    </g>
                  </g>
                );
              })}
          </g>
        </g>
      </svg>
    </div>
  );
}
