import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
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
import { traceComponentCommit } from "../../diagnostics/performance-trace.js";
import type { Point2D } from "../../lib/hex-projection.js";
import type { Island } from "../../lib/island-projection.js";
import type { BoardSelection, LocationId, TargetMap } from "../../lib/placements.js";
import { LineIcon } from "../icons/LineIcon.js";
import { BoardTargets } from "./BoardTargets.js";
import { PLAYER_COLOR_META } from "../../lib/player-colors.js";
import { PirateMark, RobberMark } from "../icons/PieceMarks.js";
import { Sea } from "../art/Sea.js";
import { RoadPiece, TownPiece } from "./PieceArt.js";
import { useBoardCamera } from "./useBoardCamera.js";
import { IslandArt } from "./IslandArt.js";

export type { BoardSelection, BuildMode } from "../../lib/placements.js";

interface HexBoardProps {
  board: BoardStateDto;
  gameView: PlayerViewDto | null;
  selection: BoardSelection;
  island: Island;
  targets: TargetMap;
  aimed: LocationId | null;
  choose: (id: LocationId, preview: boolean) => void;
  highlightedNumber?: number | null;
  placedPieces?: PlacedPiecesAnimState | null;
  robberAnim?: RobberGlideState | null;
  onSelect: (selection: BoardSelection) => void;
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
  robberGroupRef: RefObject<SVGGElement | null>;
  activeRobberCenter: Point2D | null;
}

const TokensLayer = memo(function TokensLayer({
  compact,
  landHexes,
  hexCenterById,
  activeRobberHexId,
  highlightedNumber,
  robberGroupRef,
  activeRobberCenter,
}: TokensLayerProps) {
  useLayoutEffect(() => traceComponentCommit("TokensLayer"));
  return (
    <g
      data-layer="tokens"
      pointerEvents="none"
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
  useLayoutEffect(() => traceComponentCommit("PiecesLayer"));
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
              <RoadPiece ship={piece.kind === "ship"}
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
  island,
  targets,
  aimed,
  choose,
  highlightedNumber = null,
  placedPieces = null,
  robberAnim = null,
  onSelect,
  onRegisterBridge,
  mobileHud = false,
}: HexBoardProps) {
  const boardKey = `${board.layoutId}:${board.seed}:${board.generationMode}`;
  const { land: landHexes, topology: landTopology, centers: hexCenterById, vertices: vertexPositions } = island;
  const { width, height, centerX, centerY } = island.bounds;
  const traceEnabled = Boolean(gameView?.previewTools);
  const camera = useBoardCamera(boardKey, island, onRegisterBridge, traceEnabled);
  useLayoutEffect(() => {
    if (traceEnabled) traceComponentCommit("HexBoard");
  });
  const recenterTouch = useRef<{ id: number; x: number; y: number } | null>(null);
  const robberGroupRef = useRef<SVGGElement | null>(null);
  const playerColorById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of gameView?.players ?? []) {
      map.set(p.playerId, getPlayerColorHex(p.color));
    }
    return map;
  }, [gameView?.players]);

  const pirate = board.pirateHexId && island.piratePositions.get(board.pirateHexId);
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

  return (
    <div
      ref={camera.stage}
      className="board-stage"
      data-testid="hex-board-stage"
    >
      <Sea compass />
      <div ref={camera.fit} className="board-fit" aria-hidden="true"/>
      <div
        ref={camera.surface}
        className="board-svg"
        {...camera.gestures}
        onFocusCapture={(event) => camera.reveal(event.target)}
        onKeyDown={(event) => {
          if (event.key === "+" || event.key === "=") camera.zoom(1.2);
          if (event.key === "-") camera.zoom(1 / 1.2);
          if (event.key === "Home") camera.recenter();
        }}
        onClickCapture={(event) => {
          if (camera.moved.current && event.detail > 0) event.stopPropagation();
          else if (selection && (event.target === event.currentTarget || event.target === camera.world.current)) onSelect(null);
        }}
        role="group"
        aria-label="Tablero hexagonal de Hexia"
      >
        <div className="board-clip" ref={camera.clip}>
          <svg
            className="board-island"
            data-island=""
            ref={camera.world}
            viewBox={`${centerX - width / 2} ${centerY - height / 2} ${width} ${height}`}
          >
            <IslandArt island={island} compact={mobileHud} />
            <TokensLayer
              compact={mobileHud}
              landHexes={landHexes}
              hexCenterById={hexCenterById}
              activeRobberHexId={activeRobberHexId}
              highlightedNumber={highlightedNumber}
              robberGroupRef={robberGroupRef}
              activeRobberCenter={activeRobberCenter}
            />
            <PiecesLayer
              edgePieces={gameView?.edgePieces}
              vertexPieces={gameView?.vertexPieces}
              edgeToVertices={landTopology.edgeToVertices}
              vertexPositions={vertexPositions}
              playerColorById={playerColorById}
              placedPieces={placedPieces}
            />
            {pirate && <g data-pirate={board.pirateHexId} pointerEvents="none"
              transform={`translate(${pirate.x} ${pirate.y}) scale(${pirate.scale})`}><PirateMark/></g>}
            <BoardTargets consumeTap={camera.consumeTap} island={island} color={viewerColorHex} selection={selection} onSelect={onSelect}
              targets={targets} aimed={aimed} choose={choose}/>
          </svg>
        </div>
      </div>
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
          <LineIcon kind="fit" size={20}/>
        </button>
      )}
    </div>
  );
});
