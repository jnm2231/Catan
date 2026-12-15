import { useLayoutEffect, useState } from "react";
import type { PlayerViewDto } from "@catan/protocol";
import { isSetup } from "../../lib/turn-presentation.js";
import { ROLL_GUARD_MS } from "../../lib/roll-guard.js";
import { LineIcon } from "../icons/LineIcon.js";

export function Commands({ threat, routeToggle, view, mobile, disabled, building, build, exchange, cards, roll, endTurn, results }: {
  threat?: { pirate:boolean; toggle:()=>void; retire:(()=>void) | undefined } | undefined;
  routeToggle?: { ship: boolean; toggle: () => void } | undefined;
  view: PlayerViewDto;
  mobile: boolean;
  disabled: boolean;
  building: boolean;
  build: () => void;
  exchange: () => void;
  cards: () => void;
  roll: () => void;
  endTurn: () => void;
  results: () => void;
}) {
  const { phase, turnNumber } = view;
  const mine = view.activePlayerId === view.viewerPlayerId;
  const canEnd = mine && phase === "MAIN";
  const [armed, arm] = useState(false);

  useLayoutEffect(() => {
    arm(false);
    if (!canEnd) return;
    const timeout = window.setTimeout(() => arm(true), ROLL_GUARD_MS);
    return () => clearTimeout(timeout);
  }, [canEnd, turnNumber]);

  const actionable = phase === "PRE_ROLL" || phase === "MAIN";
  const setup = isSetup(phase);
  const title = phase === "GOLD" ? "Mina de oro" : phase === "DISCARD" ? "Descartes" : phase === "STEAL_ROBBER" ? "Robo"
    : phase === "ROAD_BUILDING" ? (view.navigation ? "Tramos gratis" : "Caminos gratis") : phase === "MOVE_ROBBER" ? "Ladrón"
    : setup ? (view.setupSubStep === "PLACE_ROAD" ? "Camino inicial" : "Poblado inicial") : "";
  const freeRouteOnly = Boolean(view.navigation?.sites.length) && (phase === "ROAD_BUILDING"
    ? !view.legalRoadEdges.length : setup && !view.legalEdges.length);
  const waiting = !mine ? "En espera" : title;
  const hand = view.myDevCards.length;

  return (
    <nav className="commands" aria-label="Acciones de la partida">
      {threat ? <button className="cmd" aria-pressed={!threat.pirate} onClick={() => threat.pirate && threat.toggle()}>Ladrón</button> :
      <button type="button" className="cmd" data-testid="open-build-btn" onClick={build}
        aria-haspopup={building ? undefined : "dialog"} data-cancel={building}>
        {building ? "Cancelar" : "Construir"}
      </button>}
      {threat ? <button className="cmd" aria-pressed={threat.pirate} onClick={() => !threat.pirate && threat.toggle()}>Pirata</button> :
      routeToggle ? <button type="button" className="cmd" onClick={routeToggle.toggle}>
        {routeToggle.ship ? "Usar camino" : "Usar barco"}
      </button> : <button type="button" className="cmd" onClick={exchange} aria-haspopup="dialog"
        data-testid="open-general-trade-btn" disabled={!actionable || Boolean(view.activeTradeOffer)}>
        Comerciar
      </button>}
      {mobile && <button type="button" className="cmd hand-cmd" onClick={cards}
        aria-label={`Mis cartas (${hand})`} data-testid="open-dev-cards-btn" aria-haspopup="dialog">
        Cartas · {hand}
      </button>}
      {threat?.pirate && threat.retire ? <button className="cmd cmd-main" disabled={disabled} onClick={threat.retire}>Retirar pirata</button> :
      phase === "FINISHED" ? (
        <button type="button" className="cmd cmd-main btn-primary" onClick={results}>Resultados</button>
      ) : actionable ? (
        <button type="button" className={`cmd cmd-main${mine ? " btn-primary" : ""}`}
          disabled={disabled || !mine || (phase === "MAIN" && !armed)}
          data-testid={phase === "PRE_ROLL" ? "roll-dice-btn" : "end-turn-btn"}
          data-roll-trigger={phase === "PRE_ROLL" ? "" : undefined}
          onClick={phase === "PRE_ROLL" ? roll : endTurn}>
          {phase === "PRE_ROLL" ? "Tirar dados" : "Terminar turno"}
        </button>
      ) : (
        <span className="cmd-status cmd-main" data-testid="phase-status" data-mine={mine}>
          <LineIcon kind={mine ? "fit" : "history"} size={18}/>{threat?.pirate ? "Pirata" : (routeToggle?.ship || (freeRouteOnly && mine)) ? "Barco" : waiting}
        </span>
      )}
    </nav>
  );
}
