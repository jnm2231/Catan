import type { PlayerViewDto } from "@catan/protocol";
import { asPlayerColor } from "../../lib/player-colors.js";
import { RESOURCES } from "../../lib/resources.js";
import { productionByPlayer } from "../../lib/turn-presentation.js";
import { PlayerColorSymbol } from "../PlayerColorSymbol.js";
import { ResourceIcon } from "../icons/ResourceArt.js";

type Player = PlayerViewDto["players"][number];
interface SummaryProps {
  view: PlayerViewDto;
  message: string;
}

function Recipient({ player, me }: { player: Player; me: string }) {
  return <>
    <PlayerColorSymbol color={asPlayerColor(player.color)} size={16}/>
    <strong>{player.playerId === me ? "Tú" : player.name}</strong>
  </>;
}

/** Keep the same bounded space as a normal three-line turn message. */
export function PayoutSummary({ view, message }: SummaryProps) {
  const gains = productionByPlayer(view.lastProduction);
  const me = view.viewerPlayerId;
  const rows = view.players.filter((p) => gains.has(p.playerId))
    .sort((a, b) => Number(b.playerId === me) - Number(a.playerId === me))
    .map((player) => {
      const hand = gains.get(player.playerId)!;
      return { player, hand, items: RESOURCES.filter(({ key }) => hand[key] > 0) };
    });
  if (!rows.length) return <span className="latest-description">{message}</span>;

  const inline = rows.length > 1 && rows.length <= 3 && rows.every(({ items }) => items.length === 1);
  return (
    <span className="payout-summary" role="img" aria-label={message} title={message} data-inline={inline}>
      {rows.slice(0, rows.length > 3 ? 2 : 3).map(({ player, hand, items }) => (
        <span key={player.playerId} className="payout-row" data-payout={player.playerId} data-count={items.length}>
          <Recipient player={player} me={me}/>
          {items.map(({ key, label }) => (
            <span className="payout-material" key={key} title={label}>
              <ResourceIcon kind={key} size={22}/>
              <b>+{hand[key]}</b>
            </span>
          ))}
        </span>
      ))}
      {rows.length > 3 && <span className="other-recipients">y {rows.length - 2} más</span>}
      {rows.length > 1 && !inline && <span className="more-compact">y {rows.length - 1} más</span>}
    </span>
  );
}

export function StealSummary({ view, message }: SummaryProps) {
  const steal = view.lastSteal;
  if (!steal) return <span className="latest-description">{message}</span>;
  const from = view.players.find((p) => p.playerId === steal.victimPlayerId);
  const to = view.players.find((p) => p.playerId === steal.thiefPlayerId);
  if (!from || !to) return <span className="latest-description">{message}</span>;
  const material = RESOURCES.find(({ key }) => key === steal.resource);
  const detail = material ? `${message} Carta robada: ${material.label}.` : message;
  return (
    <span className="steal-summary" data-testid="steal-summary" role="img" aria-label={detail} title={detail}>
      <span className="stolen-card">Robo {material && <ResourceIcon kind={material.key} size={20}/>}</span>
      <span className="steal-row" data-lost={from.playerId}>
        <Recipient player={from} me={view.viewerPlayerId}/><b>−1</b>
      </span>
      <span className="steal-row" data-received={to.playerId}>
        <Recipient player={to} me={view.viewerPlayerId}/><b>+1</b>
      </span>
    </span>
  );
}
