import type { PlayerViewDto } from "@catan/protocol";
import { asPlayerColor } from "../lib/player-colors.js";
import { historyByTurn } from "../lib/turn-presentation.js";
import { Dialog } from "./Dialog.js";
import { PlayerColorSymbol } from "./PlayerColorSymbol.js";
import { LineIcon } from "./icons/LineIcon.js";

export function ActionLogDrawer({ view, close }: { view: PlayerViewDto; close: () => void }) {
  const groups = historyByTurn(view.events, view.turnNumber);
  return (
    <Dialog title="Historial" onClose={close} testId="action-log" className="journal">
      {[...groups].map(([number, items]) => (
        <section key={number}>
          <h3 className="hud-eyebrow">{number ? "Turno " + number : "Colocación inicial"}</h3>
          <ol>
            {items.map((event) => {
              const player = view.players.find((p) => p.playerId === event.playerId);
              return (
                <li key={event.id} data-event={event.type}>
                  {player ? <PlayerColorSymbol color={asPlayerColor(player.color)} size={16}/> : <LineIcon kind="history" size={16}/>}
                  <span>{event.message}</span>
                </li>
              );
            })}
          </ol>
        </section>))}
      {!groups.size && <p>Aún no hay movimientos.</p>}
      {groups.size > 0 && !view.events.some((event) => event.type === "GAME_STARTED") &&
        <p>Se muestran los últimos {view.events.length} acontecimientos.</p>}
    </Dialog>
  );
}
