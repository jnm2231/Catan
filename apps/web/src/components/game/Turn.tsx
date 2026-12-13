import type { PlayerViewDto } from "@catan/protocol";
import { DiceAnimation } from "../../animations/DiceAnimation.js";
import type { DiceAnimationState } from "../../animations/animation-types.js";
import { asPlayerColor, PLAYER_COLOR_META } from "../../lib/player-colors.js";
import { RESOURCES } from "../../lib/resources.js";
import { isSetup, productionByPlayer, recentEvent, turnInstruction } from "../../lib/turn-presentation.js";
import type { BuildMode } from "../../lib/placements.js";
import { BuildingIcon, ResourceIcon } from "../icons/GameIcons.js";
import { LineIcon } from "../icons/LineIcon.js";

function LatestPlay({ view }: { view: PlayerViewDto }) {
  const event = recentEvent(view.events);
  if (!event) return null;
  if (event.type === "RESOURCES_PRODUCED" && view.lastProduction.length) {
    const gains = productionByPlayer(view.lastProduction);
    const mine = gains.get(view.viewerPlayerId);
    if (mine) {
      const positive = RESOURCES.filter((r) => mine[r.key] > 0);
      return <span className="turn-payout" title={event.message}>
        {positive.map(({ key, label }) => (
          <span key={key}><ResourceIcon kind={key} size={26}/>
            <b>+{mine[key]}</b>
            <span className={positive.length > 1 ? "sr-only" : "gain-label"}> de {label.toLowerCase()}</span>
          </span>
        ))}
      </span>;
    }
  }
  if (event.type === "DICE_ROLLED" && view.lastRoll?.total !== 7) return <>Sin reparto</>;
  return <span className="latest-description">{event.message}</span>;
}

export function Turn({ view, mode, dice, disabled, roll, history }: {
  view: PlayerViewDto;
  mode: BuildMode;
  dice: DiceAnimationState | null;
  disabled: boolean;
  roll: () => void;
  history: () => void;
}) {
  const active = view.players.find((p) => p.playerId === view.activePlayerId);
  const own = view.viewerPlayerId === active?.playerId;
  const setup = isSetup(view.phase);
  const robber = view.phase === "DISCARD" || view.phase === "MOVE_ROBBER" || view.phase === "STEAL_ROBBER";
  const winner = view.players.find((player) => player.playerId === view.winnerPlayerId);
  const name = winner ? (winner.playerId === view.viewerPlayerId ? "Has ganado" : winner.name)
    : own ? "Tu turno" : active?.name;
  const instruction = turnInstruction(view, mode);
  const before = view.phase === "PRE_ROLL";
  const latest = view.events.at(-1);
  const rollNow = view.lastRoll?.turnNumber === view.turnNumber ? view.lastRoll : null;
  const faces = <DiceAnimation key={view.turnNumber} lastRoll={rollNow} diceAnim={dice}/>;
  return (
    <section className="game-turn-readout" data-testid="turn-controls" data-own={own} data-setup={setup}>
      <div className="turn-title" data-testid="turn-banner" aria-live="polite">
        <h2 className="hud-eyebrow">{setup ? "Inicio" : "Turno " + view.turnNumber}</h2>
        <strong title={name} key={view.activePlayerId}>{name}</strong>
        <span key={instruction} className="turn-instruction" data-testid={robber ? "robber-panel" : undefined}>
          {robber && <span className="sr-only">Ladrón activo · </span>}
          {instruction}
        </span>
      </div>
      {setup ? (
        <div className="setup-hint">
          <BuildingIcon kind={view.setupSubStep === "PLACE_ROAD" ? "road" : "settlement"} size={42}
            color={PLAYER_COLOR_META[asPlayerColor(active?.color)].hex}/>
          <span key={view.setupSubStep}>{view.setupSubStep === "PLACE_ROAD" ? "Junto al nuevo poblado" : "En un cruce libre"}</span>
        </div>
      ) : before ? (
        <button type="button" className="dice-stage" aria-label="Tirar dados desde el marcador"
          data-testid="roll-dice-readout-btn" disabled={disabled || !own} onClick={roll}
          data-roll-trigger="">{faces}</button>
      ) : <div className="dice-stage">{faces}</div>}
      {!setup && <button type="button" className="turn-event" onClick={history} aria-label="Ver el historial de la partida">
        <span key={dice ? "rolling" : latest?.id} aria-live="polite">{dice ? "Tirando…" : <LatestPlay view={view}/>}</span>
        <LineIcon kind="next" size={15}/>
      </button>}
    </section>
  );
}
