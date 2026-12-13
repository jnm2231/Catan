import type { ResourceType } from "@catan/engine";
import type { DevCardTypeDto, GameActionDto } from "@catan/protocol";
import { covers, handSize, type Hand } from "./exchange.js";
import { RESOURCES } from "./resources.js";

/** Only form intents for a complete choice. The server validates availability again. */
export function cardAction(
  kind: DevCardTypeDto, bank: Hand, pick: Hand, monopoly: ResourceType | null,
): GameActionDto | null {
  switch (kind) {
    case "knight": return { type: "PLAY_KNIGHT" };
    case "road_building": return { type: "PLAY_ROAD_BUILDING" };
    case "monopoly": return monopoly ? { type: "PLAY_MONOPOLY", resource: monopoly } : null;
    case "year_of_plenty": {
      if (!covers(bank, pick) || handSize(pick) !== 2) return null;
      const resources = RESOURCES.flatMap(({ key }) => Array<ResourceType>(pick[key]).fill(key));
      return { type: "PLAY_YEAR_OF_PLENTY", resources: [resources[0]!, resources[1]!] };
    }
    case "victory_point": return null;
  }
}
