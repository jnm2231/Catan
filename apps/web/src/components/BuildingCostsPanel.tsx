import type { PlayerViewDto } from "@catan/protocol";
import { projectOptions, type Purchase } from "../lib/build-options.js";
import { asPlayerColor, PLAYER_COLOR_META } from "../lib/player-colors.js";
import { Dialog } from "./Dialog.js";
import { BuildingIcon, ResourceIcon } from "./icons/GameIcons.js";

export function BuildingCostsPanel({ view, choose, close, disabled }: {
  view: PlayerViewDto;
  choose: (key: Purchase | "move") => void;
  close: () => void;
  disabled: boolean;
}) {
  const seat = view.players.find((p) => p.playerId === view.viewerPlayerId);
  const color = PLAYER_COLOR_META[asPlayerColor(seat?.color)].hex;

  return (
    <Dialog title="Construir" className={view.navigation ? "building-menu naval" : "building-menu"} onClose={close} testId="build-panel">
      <div className="projects">
        {projectOptions(view).map(({ key, label, materials, enabled, count, hint, free }) => (
          <button type="button" className="project-option" key={key} disabled={!enabled || disabled}
            data-testid={key === "dev_card" ? "buy-dev-card-btn" : `build-${key}-btn`}
            onClick={() => choose(key)}>
            <span className="project-piece"><BuildingIcon kind={key} color={color} size={38}/></span>
            <span className="project-info">
              <strong>{label}</strong>
              <span className="project-cost">
                {free ? <span>Gratis en pruebas</span> : materials.map((m) =>
                  <span key={m.key} data-missing={m.missing > 0} title={m.needed + " de " + m.label.toLowerCase()}>
                    <ResourceIcon kind={m.key} size={22}/>
                    <b>{m.needed}</b>
                    <span className="sr-only"> de {m.label}</span>
                  </span>)}
              </span>
              <small>{hint}</small>
            </span>
            <span className="cost-action-supply" title={key === "dev_card" ? "En el mazo" : "Disponibles"}>{count}</span>
          </button>
        ))}
      </div>
      {Boolean(view.navigation?.moves.length) && <button className="btn btn-outline move-ship"
        disabled={disabled} onClick={() => choose("move")}>Mover un barco</button>}
    </Dialog>
  );
}
