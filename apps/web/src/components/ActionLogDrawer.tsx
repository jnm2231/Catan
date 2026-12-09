import { useEffect, useState } from "react";
import type { PlayerViewDto } from "@catan/protocol";

interface ActionLogDrawerProps {
  events: PlayerViewDto["events"];
  visuallyHidden?: boolean;
}

/**
 * Compact 1-line action log strip anchored to the bottom of the right sidebar.
 * Expands upward as a floating overlay without resizing the board.
 */
export function ActionLogDrawer({
  events,
  visuallyHidden = false,
}: ActionLogDrawerProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded || visuallyHidden) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [expanded, visuallyHidden]);

  const reversedEvents = [...events].reverse();

  if (visuallyHidden) {
    return (
      <div
        className="action-log-hidden"
        aria-hidden="true"
        data-testid="action-log"
      >
        <ul>
          {reversedEvents.map((ev) => (
            <li key={ev.id}>{ev.message}</li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="action-log-anchor">
      <section
        className={`lobby-card compact-card action-log-drawer ${expanded ? "is-expanded" : ""}`}
        data-testid="action-log"
      >
        <button
          type="button"
          className="action-log-toggle"
          aria-expanded={expanded}
          data-testid="action-log-toggle"
          onClick={() => setExpanded((prev) => !prev)}
        >
          <span className="action-log-title">Historial de acciones</span>
          <span className="action-log-toggle-hint">
            {expanded ? "Contraer ⌄" : "Ampliar ↗"}
          </span>
        </button>

        <ul className="action-log-list">
          {reversedEvents.length > 0 ? (
            reversedEvents.map((ev) => <li key={ev.id}>{ev.message}</li>)
          ) : (
            <li className="action-log-empty">Sin acciones registradas aún.</li>
          )}
        </ul>
      </section>
    </div>
  );
}
