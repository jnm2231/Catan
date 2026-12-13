import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { LineIcon } from "./icons/LineIcon.js";

interface DialogProps {
  title: string;
  onClose?: (() => void) | undefined;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  testId?: string;
  closeTestId?: string;
  contentTestId?: string;
}

/** Native modality keeps focus, touch and keyboard input off the board underneath. */
export function Dialog({ title, onClose, children, footer, className = "", testId, closeTestId, contentTestId }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const outside = useRef(false);

  useLayoutEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-testid={testId}
      className={`dialog ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
      onPointerDown={(event) => { outside.current = event.target === event.currentTarget; }}
      onClick={(event) => {
        if (outside.current && event.target === event.currentTarget) onClose?.();
        outside.current = false;
      }}
    >
      <div className="dialog-inner">
        <header className="dialog-head">
          <h2 id={titleId}>{title}</h2>
          {onClose && (
            <button type="button" className="icon-btn" onClick={onClose} data-testid={closeTestId} aria-label="Cerrar">
              <LineIcon kind="close"/>
            </button>
          )}
        </header>
        <div className="dialog-content" data-testid={contentTestId}>{children}</div>
        {footer && <footer className="dialog-footer">{footer}</footer>}
      </div>
    </dialog>
  );
}

export function ConfirmDialog({ title, confirm, onConfirm, onClose, children }: {
  title: string; confirm: string; onConfirm: () => void; onClose: () => void; children: ReactNode;
}) {
  return (
    <Dialog title={title} onClose={onClose} className="confirm-dialog" footer={<>
      <button type="button" className="btn btn-outline" onClick={onClose}>Cancelar</button>
      <button type="button" className="btn btn-primary" data-testid="confirm-action" onClick={onConfirm}>{confirm}</button>
    </>}>
      <p>{children}</p>
    </Dialog>
  );
}
