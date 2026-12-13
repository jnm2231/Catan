import type { ResourceType } from "@catan/engine";
import type { PlayerViewDto } from "@catan/protocol";
import { CounterAnimation } from "../../animations/CounterAnimation.js";
import type { AnimationManagerResult } from "../../animations/useAnimationManager.js";
import { RESOURCES } from "../../lib/resources.js";
import { ResourceIcon } from "../icons/ResourceArt.js";

export function Inventory({ anim, view, bank }: {
  anim: AnimationManagerResult;
  view: PlayerViewDto;
  bank: (kind: ResourceType) => void;
}) {
  return (
    <section className="inventory" aria-label="Tus recursos" data-testid="my-hand-panel"
      data-animating-resources={anim.isAnimatingResources}>
      {RESOURCES.map(({ key, label }) => {
        const badges = anim.spendBadges.filter((b) => b.resource === key);
        const ratio = view.tradeRates[key];
        return (
          <button type="button" className="inventory-card" key={key} data-testid={"my-resource-" + key}
            data-double={anim.displayedResources[key] >= 10}
            data-change={badges.length ? (badges.at(-1)!.delta > 0 ? "gain" : "spend") : undefined}
            aria-label={`${label} · ${view.myResources[key]} en mano. Banco a ${ratio} por uno`}
            title={`Comerciar con el banco · ${label} ${ratio} por uno`}
            aria-haspopup="dialog" onClick={() => bank(key)}>
            <ResourceIcon kind={key} size={36}/>
            <CounterAnimation value={anim.displayedResources[key]} pulseKey={anim.resourcePulses[key] ?? 0}
              badges={badges}/>
            <span className="material-name">{label}</span>
          </button>
        );
      })}
    </section>
  );
}
