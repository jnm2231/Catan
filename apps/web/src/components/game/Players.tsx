import { IslandMedal } from "../icons/PieceMarks.js";
import type { CSSProperties } from "react";
import type { PlayerViewDto, RoomInfo } from "@catan/protocol";
import type { AnimationManagerResult } from "../../animations/useAnimationManager.js";
import type { AnimationMode } from "../../lib/animation-prefs.js";
import { useLayoutMotion } from "../../lib/use-layout-motion.js";
import { asPlayerColor, PLAYER_COLOR_META } from "../../lib/player-colors.js";
import { BoardAwardCards } from "../BoardAwardCards.js";
import { Dialog } from "../Dialog.js";
import { PlayerColorSymbol } from "../PlayerColorSymbol.js";
import { LineIcon } from "../icons/LineIcon.js";

type Player = PlayerViewDto["players"][number];

export function Players({ view, room, anim, mode, inspect }: {
  mode: AnimationMode;
  view: PlayerViewDto;
  room: RoomInfo;
  anim: AnimationManagerResult;
  inspect: (id: string) => void;
}) {
  const layout = useLayoutMotion<HTMLDivElement>(`${view.longestRoadHolderId},${view.largestArmyHolderId}`, mode);
  return (
    <section className="game-players" aria-label="Jugadores" data-testid="game-players-panel">
      <div className="crew-heading">
        <h2 className="hud-eyebrow">Jugadores</h2>
        <span>Meta · {view.victoryPointsToWin} PV</span>
      </div>
      <div ref={layout} className="roster" data-size={view.players.length}>
        {view.players.map((p) => {
          const seat = room.players.find((s) => s.playerId === p.playerId);
          const own = p.playerId === view.viewerPlayerId;
          const active = view.activePlayerId === p.playerId && view.phase !== "FINISHED";
          const color = asPlayerColor(p.color);
          const cards = anim.getDisplayedPlayerCardCount(p.playerId, p.resourceCount);
          const hidden = own && view.phase !== "FINISHED" ? view.myTotalVictoryPoints - p.victoryPoints : 0;
          const pulse = anim.playerCardPulses[p.playerId] ?? 0;
          const offline = seat && !seat.connected && !seat.isBot;
          return (
            <article key={p.playerId} data-flow="" className="player-strip-card" data-active={active}
              data-testid={`game-player-${p.name}`} data-player-id={p.playerId}
              data-knights-played={p.knightsPlayed} data-road-length={p.roadLength}
              style={{ "--seat-color": PLAYER_COLOR_META[color].hex } as CSSProperties}>
              <button type="button" className="inspect-player" onClick={() => inspect(p.playerId)}
                aria-haspopup="dialog" aria-current={active ? "step" : undefined} title={p.name}
                data-wide-counts={p.victoryPoints > 9 || p.devCardCount > 9 || p.knightsPlayed > 9}>
                <PlayerColorSymbol color={color} size={17}/>
                <span className="seat-name">
                  <strong>{p.name}</strong>
                  {own && <span className="self-name">Tú</span>}
                  {seat?.isBot && !p.name.startsWith("Bot ") && <small>Bot</small>}
                  {offline && <span className="seat-offline" role="img" aria-label="Sin conexión"/>}
                </span>
                <span className="seat-count">
                  <span className="seat-resources" title="Cartas de recurso" data-testid={own ? "my-total-cards" : undefined}>
                    <LineIcon kind="resources"/>
                    <span key={pulse} className={pulse ? "is-counter-pop" : ""}>{cards}</span>
                    <span className="sr-only">{cards === 1 ? " carta de recurso" : " cartas de recurso"}</span>
                  </span>
                  <span title="Cartas de desarrollo" data-testid="seat-development" role="img"
                    aria-label={`Cartas de desarrollo: ${p.devCardCount}`}>
                    <LineIcon kind="dev_card"/>{p.devCardCount}
                  </span>
                  <span title="Caballeros jugados" data-testid="seat-knights" role="img"
                    aria-label={`Caballeros jugados: ${p.knightsPlayed}`}>
                    <LineIcon kind="knight"/>{p.knightsPlayed}
                  </span>
                </span>
                <span className="seat-score">
                  <b>{p.victoryPoints}<span className="points-unit"> PV</span></b>
                  {hidden > 0 && <span className="private-points" title="Puntos ocultos" data-testid="my-hidden-vp-tag">(+{hidden})</span>}
                </span>
              </button>
              <BoardAwardCards compact view={view} playerId={p.playerId}
                pendingAwardKinds={anim.pendingAwardsByPlayer[p.playerId]}
                recentlyLandedKinds={anim.recentlyLandedAwardsByPlayer[p.playerId]}/>
              {anim.vpPopups.filter((vp) => vp.playerId === p.playerId).map((vp) => (
                <span key={vp.id} className="vp-popup-badge" aria-hidden="true">+{vp.delta} PV{vp.isLocalHidden && " oculto"}</span>
              ))}
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function PlayerDetails({ player, room, view, close, trade }: {
  player: Player;
  room: RoomInfo;
  view: PlayerViewDto;
  close: () => void;
  trade: (target: string) => void;
}) {
  const seat = room.players.find((s) => s.playerId === player.playerId);
  const own = view.viewerPlayerId === player.playerId;
  const hidden = own ? view.myTotalVictoryPoints - player.victoryPoints : 0;
  const canTrade = view.phase === "PRE_ROLL" || view.phase === "MAIN";
  const label = seat?.isBot ? "Bot" : seat?.connected ? "En vivo" : "Sin conexión";
  return (
    <Dialog title={player.name} className="player-details" onClose={close}
      footer={canTrade && <button type="button" data-testid={own ? "offer-all" : `trade-player-${player.name}`}
        className="btn btn-primary" onClick={() => trade(own ? "all" : player.playerId)}>
        <LineIcon kind="trade"/>{own ? "Oferta general" : "Comerciar"}
      </button>}>
      <div className="detail-score">
        <PlayerColorSymbol color={asPlayerColor(player.color)}/>
        <span>{label}{own && " · Tú"}</span>
        <strong>{player.victoryPoints} / {view.victoryPointsToWin} PV</strong>
      </div>
      {hidden > 0 && <p>Además, tienes {hidden} {hidden === 1 ? "punto oculto" : "puntos ocultos"}.</p>}
      <dl className="facts">
        <dt><LineIcon kind="resources" size={16}/> Cartas de recurso</dt><dd>{player.resourceCount}</dd>
        <dt><LineIcon kind="dev_card" size={16}/> Cartas de desarrollo</dt><dd>{player.devCardCount}</dd>
        {view.navigation && <><dt><IslandMedal/> Islas</dt><dd>{player.islandPoints ?? 0} PV</dd></>}
        <dt>Poblados</dt><dd>{player.settlementCount}</dd>
        <dt>Ciudades</dt><dd>{player.cityCount}</dd>
        <dt>Longitud de la ruta</dt><dd>{player.roadLength}{player.hasLongestRoad && " · Gran Ruta"}</dd>
        <dt><LineIcon kind="knight" size={16}/> Caballeros jugados</dt><dd>{player.knightsPlayed}{player.hasLargestArmy && " · Gran Ejército"}</dd>
      </dl>
    </Dialog>
  );
}
