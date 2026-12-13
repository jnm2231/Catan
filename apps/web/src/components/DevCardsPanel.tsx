import { useEffect, useMemo, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { GameActionDto, PlayerViewDto } from "@catan/protocol";
import { buildDevCardStacks, type DevCardStack } from "../lib/dev-card-stacks.js";
import { DevCardDetails } from "./DevCardDetails.js";
import { Dialog } from "./Dialog.js";
import { DevCardArt } from "./icons/DevCardArt.js";
import { useCardDrag, type DraggedDevCardState } from "./useCardDrag.js";

export type { DraggedDevCardState };

interface DevCardsPanelProps {
  hidden: boolean;
  onClose: (() => void) | undefined;
  gameView: PlayerViewDto;
  isMyTurn: boolean;
  disabled: boolean;
  onSendAction: (action: GameActionDto) => void;
  boardDropZoneRef: RefObject<HTMLDivElement | null>;
  onDragStateChange: (drag: DraggedDevCardState | null) => void;
  dragged: DraggedDevCardState | null;
}

export function DevCardsPanel({
  hidden, onClose, gameView, isMyTurn, disabled, onSendAction,
  boardDropZoneRef, onDragStateChange, dragged,
}: DevCardsPanelProps) {
  const [picked, select] = useState<string | null>(null);
  const stacks = useMemo(() => buildDevCardStacks(gameView, isMyTurn), [gameView, isMyTurn]);
  const selected = stacks.find((stack) => stack.key === picked);
  const count = gameView.myDevCards.length;
  const mobile = Boolean(onClose);

  useEffect(() => {
    if (hidden || !selected || gameView.phase === "DISCARD" || gameView.phase === "FINISHED") select(null);
  }, [gameView.phase, hidden, selected]);

  function play(action: GameActionDto) {
    if (disabled) return;
    onSendAction(action);
    select(null);
    onClose?.();
  }

  function drop(stack: DevCardStack) {
    if (disabled || hidden || mobile || !stacks.some((s) => s.key === stack.key && s.status.playable)) return;
    if (stack.kind === "knight") play({ type: "PLAY_KNIGHT" });
    else if (stack.kind === "road_building") play({ type: "PLAY_ROAD_BUILDING" });
    else select(stack.key);
  }

  const drag = useCardDrag(boardDropZoneRef, onDragStateChange, drop);
  if (hidden) return null;

  const deck = <span className="deck-count" data-testid="dev-deck-count">Mazo · {gameView.devCardDeckCount}</span>;
  const hand = (
    <div className="card-list" data-testid="dev-hand" id="development-hand">
      {count === 0 && <p>Sin cartas en la mano.</p>}
      {stacks.map((stack) => {
        const { key, kind, status, bucket, meta } = stack;
        const draggable = !disabled && !mobile && status.playable;
        return (
          <button type="button" className="hand-entry" key={key} data-testid={"dev-card-" + kind}
            data-stack-bucket={bucket} data-draggable={draggable} aria-haspopup="dialog"
            onClick={(event) => {
              if (event.detail === 0 || !drag.suppressClick.current) select(key);
            }}
            onPointerDown={(event) => drag.start(event, stack, draggable)}
            onPointerMove={drag.move} onPointerUp={drag.end}
            onPointerCancel={drag.end} onLostPointerCapture={drag.end}>
            <DevCardArt kind={kind} />
            <span>
              <strong>{meta.shortTitle}</strong>
              <small>{status.pillLabel}</small>
            </span>
            {stack.count > 1 && <b data-testid="dev-stack-count">×{stack.count}</b>}
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      {onClose ? (
        <Dialog title={`Mis cartas (${count})`} onClose={onClose} className="card-collection" testId="dev-cards-panel">
          {deck}{hand}
        </Dialog>
      ) : (
        <section className="card-shelf" data-testid="dev-cards-panel" aria-label="Mis cartas de desarrollo">
          <div className="shelf-heading"><h3>Desarrollo</h3>{deck}</div>
          {hand}
        </section>
      )}
      {!mobile && createPortal(
        <div ref={drag.ghost} aria-hidden="true" hidden={!dragged} className="card-ghost" data-testid="dev-card-drag-ghost">
          {dragged && <DevCardArt kind={dragged.kind} size={76}/>}
        </div>,
        document.fullscreenElement ?? document.body,
      )}
      {selected && <DevCardDetails key={selected.key} stack={selected} view={gameView}
        disabled={disabled} close={() => select(null)} play={play}/>}
    </>
  );
}
