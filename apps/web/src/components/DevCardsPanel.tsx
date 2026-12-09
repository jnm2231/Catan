import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import type {
  DevCardTypeDto,
  GameActionDto,
  PlayerViewDto,
  ResourceHandDto,
} from "@catan/protocol";
import {
  buildDevCardStacks,
  type DevCardStack,
} from "../lib/dev-card-stacks.js";
import { SectionIcon } from "./icons/GameIcons.js";

export interface DraggedDevCardState {
  readonly kind: DevCardTypeDto;
  readonly title: string;
  readonly isOverBoard: boolean;
}

interface DevCardsPanelProps {
  gameView: PlayerViewDto;
  isMyTurn: boolean;
  onSendAction: (action: GameActionDto) => void;
  boardDropZoneRef?: RefObject<HTMLDivElement | null>;
  onDragStateChange?: (drag: DraggedDevCardState | null) => void;
}

type ResourceKey = keyof ResourceHandDto;

const RESOURCE_OPTIONS: readonly {
  readonly key: ResourceKey;
  readonly label: string;
}[] = [
  { key: "lumber", label: "Madera" },
  { key: "brick", label: "Arcilla" },
  { key: "wool", label: "Lana" },
  { key: "grain", label: "Trigo" },
  { key: "ore", label: "Mineral" },
];

const DRAG_THRESHOLD_PX = 8;

interface DragSession {
  readonly stackKey: string;
  readonly kind: DevCardTypeDto;
  readonly title: string;
  readonly shortTitle: string;
  readonly startX: number;
  readonly startY: number;
  readonly currentX: number;
  readonly currentY: number;
  readonly active: boolean;
  readonly isOverBoard: boolean;
}

function isPointInsideRect(
  x: number,
  y: number,
  rect: DOMRect | undefined,
): boolean {
  if (!rect) {
    return false;
  }
  return (
    x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
  );
}

export function DevCardsPanel({
  gameView,
  isMyTurn,
  onSendAction,
  boardDropZoneRef,
  onDragStateChange,
}: DevCardsPanelProps) {
  const [selectedStackKey, setSelectedStackKey] = useState<string | null>(null);
  const [dragTriggeredModal, setDragTriggeredModal] = useState(false);
  const [yopRes1, setYopRes1] = useState<ResourceKey>("ore");
  const [yopRes2, setYopRes2] = useState<ResourceKey>("grain");
  const [monoRes, setMonoRes] = useState<ResourceKey>("lumber");
  const [dragSession, setDragSession] = useState<DragSession | null>(null);

  const dragSessionRef = useRef<DragSession | null>(null);
  const suppressNextClickRef = useRef(false);

  const cards = gameView.myDevCards;
  const myKnightsPlayed =
    gameView.players.find((p) => p.playerId === gameView.viewerPlayerId)
      ?.knightsPlayed ?? 0;

  const stacks = useMemo(
    () => buildDevCardStacks(gameView, isMyTurn),
    [gameView, isMyTurn],
  );

  const stacksRef = useRef<readonly DevCardStack[]>(stacks);
  stacksRef.current = stacks;
  const onSendActionRef = useRef(onSendAction);
  onSendActionRef.current = onSendAction;
  const onDragStateChangeRef = useRef(onDragStateChange);
  onDragStateChangeRef.current = onDragStateChange;
  const boardDropZoneRefLatest = useRef(boardDropZoneRef);
  boardDropZoneRefLatest.current = boardDropZoneRef;

  const selectedStack = selectedStackKey
    ? stacks.find((s) => s.key === selectedStackKey) ?? null
    : null;

  const updateDragSession = useCallback((next: DragSession | null) => {
    dragSessionRef.current = next;
    setDragSession(next);
    if (next && next.active) {
      onDragStateChangeRef.current?.({
        kind: next.kind,
        title: next.title,
        isOverBoard: next.isOverBoard,
      });
    } else {
      onDragStateChangeRef.current?.(null);
    }
  }, []);

  useEffect(() => {
    if (selectedStackKey && !selectedStack) {
      setSelectedStackKey(null);
      setDragTriggeredModal(false);
    }
  }, [selectedStackKey, selectedStack]);

  useEffect(() => {
    if (!selectedStack) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedStackKey(null);
        setDragTriggeredModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedStack]);

  const hasDragSession = dragSession !== null;
  const isDragActive = dragSession?.active === true;

  useEffect(() => {
    if (!isDragActive) {
      return;
    }
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = "none";
    return () => {
      document.body.style.userSelect = prevUserSelect;
    };
  }, [isDragActive]);

  useEffect(() => {
    if (!hasDragSession) {
      return;
    }

    const handlePointerMove = (event: globalThis.PointerEvent) => {
      const current = dragSessionRef.current;
      if (!current) {
        return;
      }
      const dist = Math.hypot(
        event.clientX - current.startX,
        event.clientY - current.startY,
      );
      const active = current.active || dist >= DRAG_THRESHOLD_PX;
      const rect =
        boardDropZoneRefLatest.current?.current?.getBoundingClientRect();
      const isOverBoard = active
        ? isPointInsideRect(event.clientX, event.clientY, rect)
        : false;

      updateDragSession({
        ...current,
        currentX: event.clientX,
        currentY: event.clientY,
        active,
        isOverBoard,
      });
    };

    const handlePointerUp = () => {
      const current = dragSessionRef.current;
      if (!current) {
        return;
      }

      if (current.active) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);

        if (current.isOverBoard) {
          const matchingStack = stacksRef.current.find(
            (s) => s.key === current.stackKey,
          );
          if (matchingStack?.status.playable) {
            if (current.kind === "knight") {
              onSendActionRef.current({ type: "PLAY_KNIGHT" });
            } else if (current.kind === "road_building") {
              onSendActionRef.current({ type: "PLAY_ROAD_BUILDING" });
            } else if (
              current.kind === "year_of_plenty" ||
              current.kind === "monopoly"
            ) {
              setDragTriggeredModal(true);
              setSelectedStackKey(current.stackKey);
            }
          }
        }
      }

      updateDragSession(null);
    };

    const handlePointerCancel = () => {
      updateDragSession(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        updateDragSession(null);
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [hasDragSession, updateDragSession]);

  if (
    gameView.phase === "SETUP_FORWARD" ||
    gameView.phase === "SETUP_REVERSE"
  ) {
    return null;
  }

  const handleCloseModal = () => {
    setSelectedStackKey(null);
    setDragTriggeredModal(false);
  };

  const handlePlayAction = (action: GameActionDto) => {
    onSendAction(action);
    setSelectedStackKey(null);
    setDragTriggeredModal(false);
  };

  const handleStackPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    stack: DevCardStack,
  ) => {
    if (!stack.status.playable || event.button !== 0) {
      return;
    }
    updateDragSession({
      stackKey: stack.key,
      kind: stack.kind,
      title: stack.meta.title,
      shortTitle: stack.meta.shortTitle,
      startX: event.clientX,
      startY: event.clientY,
      currentX: event.clientX,
      currentY: event.clientY,
      active: false,
      isOverBoard: false,
    });
  };

  const handleStackClick = (stackKey: string) => {
    if (suppressNextClickRef.current) {
      return;
    }
    setDragTriggeredModal(false);
    setSelectedStackKey(stackKey);
  };

  const selectedIsPlayed = selectedStack?.bucket === "played";

  return (
    <section
      className="lobby-card compact-card dev-hand-panel"
      data-testid="dev-cards-panel"
    >
      <div
        className="room-title-row"
        style={{ justifyContent: "space-between", marginBottom: "0.45rem" }}
      >
        <span className="panel-heading-row">
          <SectionIcon kind="dev_card" size={18} />
          <h3 className="panel-section-title">Mis cartas de desarrollo</h3>
        </span>
        <span className="roll-pill">
          {cards.length} en mano
          {myKnightsPlayed > 0 ? ` · ${myKnightsPlayed} cab.` : ""}
        </span>
      </div>

      {stacks.length === 0 ? (
        <div className="dev-hand-empty">
          <span>Sin cartas en mano. Cómpralas desde el panel de costes.</span>
        </div>
      ) : (
        <>
          <div className="dev-hand-strip" role="list">
            {stacks.map((stack) => {
              const bucketClass =
                stack.bucket === "playable"
                  ? "is-playable"
                  : stack.bucket === "played"
                    ? "is-played"
                    : "is-locked";
              const isDraggingThis =
                dragSession?.active === true &&
                dragSession.stackKey === stack.key;

              return (
                <button
                  key={stack.key}
                  type="button"
                  role="listitem"
                  data-testid={
                    stack.bucket === "played"
                      ? "dev-card-knight-played"
                      : `dev-card-${stack.kind}`
                  }
                  data-stack-bucket={stack.bucket}
                  data-stack-count={stack.count}
                  className={`dev-physical-card ${bucketClass} ${
                    stack.count > 1 ? "has-stack" : ""
                  } ${isDraggingThis ? "is-dragging-source" : ""}`}
                  onPointerDown={(e) => handleStackPointerDown(e, stack)}
                  onClick={() => handleStackClick(stack.key)}
                >
                  {stack.count > 1 && (
                    <span
                      className="dev-stack-count-badge"
                      data-testid="dev-stack-count"
                      aria-label={`${stack.count} cartas`}
                    >
                      ×{stack.count}
                    </span>
                  )}
                  <div className="dev-card-art-placeholder" aria-hidden="true">
                    <span>Ilustración</span>
                    <span>de la carta</span>
                  </div>
                  <strong className="dev-physical-title">
                    {stack.meta.shortTitle}
                  </strong>
                  <span
                    className={`dev-card-status-pill ${
                      stack.status.playable
                        ? "is-ready"
                        : stack.bucket === "played"
                          ? "is-played-pill"
                          : ""
                    }`}
                  >
                    {stack.status.pillLabel}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="dev-hand-hint">
            Arrastra una carta disponible al tablero para jugarla, o púlsala
            para ver detalles.
          </p>
        </>
      )}

      {dragSession?.active && (
        <div
          className={`dev-card-drag-ghost ${
            dragSession.isOverBoard ? "is-over-board" : ""
          }`}
          data-testid="dev-card-drag-ghost"
          aria-hidden="true"
          style={{
            transform: `translate3d(${dragSession.currentX}px, ${dragSession.currentY}px, 0) translate(-50%, -50%) rotate(${dragSession.isOverBoard ? -2 : -5}deg) scale(${dragSession.isOverBoard ? 1.07 : 1.03})`,
          }}
        >
          <div className="dev-card-art-placeholder">
            <span>Ilustración</span>
            <span>de la carta</span>
          </div>
          <strong className="dev-physical-title">{dragSession.shortTitle}</strong>
          <span className="dev-card-status-pill is-ready">
            {dragSession.isOverBoard ? "Soltar para jugar" : "Arrastrar"}
          </span>
        </div>
      )}

      {selectedStack && (
        <div
          className="dev-card-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dev-modal-title"
          onClick={handleCloseModal}
        >
          <div
            className="dev-card-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="dev-card-modal-header">
              <div className="dev-card-modal-badges">
                <span className="roll-pill">
                  {selectedStack.meta.categoryLabel}
                </span>
                {selectedStack.count > 1 && (
                  <span className="roll-pill">
                    ×{selectedStack.count} en este mazo
                  </span>
                )}
              </div>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={handleCloseModal}
              >
                Cerrar
              </button>
            </div>

            <div className="dev-card-modal-art">
              <span>Ilustración de la carta</span>
            </div>

            {dragTriggeredModal &&
              (selectedStack.kind === "year_of_plenty" ||
                selectedStack.kind === "monopoly") && (
                <div className="dev-card-modal-drag-prompt">
                  Carta colocada en el tablero · Elige los recursos para
                  activarla.
                </div>
              )}

            <h4 id="dev-modal-title" className="dev-card-modal-title">
              {selectedStack.meta.title}
            </h4>
            <p className="dev-card-modal-desc">
              {selectedStack.meta.description}
            </p>

            <div
              className={`dev-card-modal-status ${
                selectedStack.status.playable ? "is-ready" : ""
              }`}
            >
              <strong>{selectedStack.status.pillLabel}</strong>
              <span>{selectedStack.status.reason}</span>
            </div>

            {!selectedIsPlayed && selectedStack.kind === "knight" && (
              <button
                type="button"
                className="btn btn-secondary"
                data-testid="play-knight-btn"
                disabled={!selectedStack.status.playable}
                onClick={() => handlePlayAction({ type: "PLAY_KNIGHT" })}
              >
                Jugar Caballero
              </button>
            )}

            {selectedStack.kind === "road_building" && (
              <button
                type="button"
                className="btn btn-secondary"
                data-testid="play-road-building-btn"
                disabled={!selectedStack.status.playable}
                onClick={() =>
                  handlePlayAction({ type: "PLAY_ROAD_BUILDING" })
                }
              >
                Jugar Carreteras (2 gratis)
              </button>
            )}

            {selectedStack.kind === "year_of_plenty" && (
              <div className="dev-modal-controls">
                <div className="dev-param-row">
                  <select
                    value={yopRes1}
                    aria-label="Primer recurso Abundancia"
                    disabled={!selectedStack.status.playable}
                    onChange={(e) => setYopRes1(e.target.value as ResourceKey)}
                  >
                    {RESOURCE_OPTIONS.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={yopRes2}
                    aria-label="Segundo recurso Abundancia"
                    disabled={!selectedStack.status.playable}
                    onChange={(e) => setYopRes2(e.target.value as ResourceKey)}
                  >
                    {RESOURCE_OPTIONS.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  data-testid="play-year-of-plenty-btn"
                  disabled={!selectedStack.status.playable}
                  onClick={() =>
                    handlePlayAction({
                      type: "PLAY_YEAR_OF_PLENTY",
                      resources: [yopRes1, yopRes2],
                    })
                  }
                >
                  Jugar Año de la Abundancia
                </button>
              </div>
            )}

            {selectedStack.kind === "monopoly" && (
              <div className="dev-modal-controls">
                <select
                  value={monoRes}
                  aria-label="Recurso Monopolio"
                  disabled={!selectedStack.status.playable}
                  onChange={(e) => setMonoRes(e.target.value as ResourceKey)}
                >
                  {RESOURCE_OPTIONS.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-secondary"
                  data-testid="play-monopoly-btn"
                  disabled={!selectedStack.status.playable}
                  onClick={() =>
                    handlePlayAction({
                      type: "PLAY_MONOPOLY",
                      resource: monoRes,
                    })
                  }
                >
                  Jugar Monopolio
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
