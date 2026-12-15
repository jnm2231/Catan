import type { PlayerViewDto } from "@catan/protocol";
import { asPlayerColor } from "../../lib/player-colors.js";
import { Dialog } from "../Dialog.js";
import { LineIcon } from "../icons/LineIcon.js";
import { PlayerColorSymbol } from "../PlayerColorSymbol.js";

export function Results({ view, host, close, lobby, leave }: {
  view: PlayerViewDto;
  host: boolean;
  close: () => void;
  lobby: () => void;
  leave: () => void;
}) {
  const { winnerPlayerId } = view;
  const players = [...view.players].sort((a, b) =>
    Number(b.playerId === winnerPlayerId) - Number(a.playerId === winnerPlayerId) ||
    b.victoryPoints - a.victoryPoints || a.seatIndex - b.seatIndex);
  const winner = players.find((player) => player.playerId === winnerPlayerId);
  return (
    <Dialog title="Fin de partida" className="game-results" testId="victory-banner" onClose={close}
      footer={<>
        <button type="button" className="btn btn-outline" onClick={close}>Ver tablero</button>
        <button type="button" className="btn btn-primary" onClick={host ? lobby : leave}>
          {host ? "Volver a la sala" : "Salir"}
        </button>
      </>}>
      <div className="victory-heading">
        <LineIcon kind="crown" size={40}/>
        <h3>{winnerPlayerId === view.viewerPlayerId ? "¡Has ganado!" : `Victoria de ${winner?.name}`}</h3>
        <p>Turno {view.turnNumber} · Meta de {view.victoryPointsToWin} puntos</p>
      </div>
      <ol className="standings" data-testid="victory-breakdown-table">
        {players.map((p) => (
          <li key={p.playerId}>
            <details open={p.playerId === winnerPlayerId}>
              <summary>
                <PlayerColorSymbol color={asPlayerColor(p.color)} size={20}/>
                <strong>{p.name}</strong>
                <b>{p.victoryPoints} PV</b>
                <LineIcon kind="next" size={17}/>
              </summary>
              <dl className="facts">
                <dt>Poblados</dt><dd>{p.settlementCount} PV</dd>
                <dt>Ciudades</dt><dd>{p.cityCount * 2} PV</dd>
                {view.navigation && <><dt>Islas</dt><dd>{p.islandPoints ?? 0} PV</dd></>}
                <dt>Gran Ruta</dt><dd>{p.hasLongestRoad ? 2 : 0} PV</dd>
                <dt>Gran Ejército</dt><dd>{p.hasLargestArmy ? 2 : 0} PV</dd>
                <dt>Cartas de victoria</dt><dd>{p.revealedVpCards} PV</dd>
              </dl>
            </details>
          </li>
        ))}
      </ol>
    </Dialog>
  );
}
