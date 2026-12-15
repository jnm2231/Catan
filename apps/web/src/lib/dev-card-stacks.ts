import { handSize } from "./exchange.js";
import type {
  DevCardTypeDto,
  PlayerDevCardDto,
  PlayerViewDto,
} from "@catan/protocol";

export interface CardMeta {
  readonly title: string;
  readonly shortTitle: string;
  readonly description: string;
  readonly categoryLabel: string;
}

/**
 * Metadata registry for playable hand cards (reusable for future Cities & Knights progress cards).
 */
export const DEV_CARD_CATALOG: Readonly<Record<DevCardTypeDto, CardMeta>> = {
  knight: {
    title: "Caballero",
    shortTitle: "Caballero",
    categoryLabel: "Desarrollo · Acción",
    description:
      "Mueve el ladrón. Si hay un rival con cartas junto a la nueva loseta, róbale una al azar. Suma un caballero a tu ejército.",
  },
  victory_point: {
    title: "Punto de Victoria",
    shortTitle: "Punto de victoria",
    categoryLabel: "Desarrollo · Pasiva",
    description:
      "Suma un punto de victoria en cuanto la compras. Solo tú lo ves hasta que termine la partida.",
  },
  road_building: {
    title: "Construcción de Carreteras",
    shortTitle: "Carreteras",
    categoryLabel: "Desarrollo · Acción",
    description:
      "Construye hasta dos caminos gratis conectados a tu red.",
  },
  year_of_plenty: {
    title: "Año de la Abundancia",
    shortTitle: "Año de abundancia",
    categoryLabel: "Desarrollo · Acción",
    description:
      "Elige dos cartas del banco. Pueden ser iguales o distintas.",
  },
  monopoly: {
    title: "Monopolio",
    shortTitle: "Monopolio",
    categoryLabel: "Desarrollo · Acción",
    description:
      "Elige un recurso. Tus rivales te darán todas sus cartas de ese tipo.",
  },
};

export interface CardPlayStatus {
  readonly playable: boolean;
  readonly pillLabel: string;
  readonly reason: string;
}

export function getCardPlayStatus(
  card: PlayerDevCardDto,
  gameView: PlayerViewDto,
  isMyTurn: boolean,
): CardPlayStatus {
  if (card.kind === "victory_point") {
    return {
      playable: false,
      pillLabel: "+1 PV · Pasiva",
      reason:
        "Las cartas de Punto de Victoria son pasivas y suman automáticamente al total.",
    };
  }
  if (card.boughtTurn >= gameView.turnNumber) {
    return {
      playable: false,
      pillLabel: "Comprada este turno",
      reason:
        "No puedes jugar una carta de desarrollo en el mismo turno en que la compras.",
    };
  }
  if (gameView.phase === "FINISHED") {
    return {
      playable: false,
      pillLabel: "Finalizada",
      reason: "La partida ya ha finalizado.",
    };
  }
  if (!isMyTurn) {
    return {
      playable: false,
      pillLabel: "En tu turno",
      reason: "Solo puedes jugar cartas de desarrollo durante tu propio turno.",
    };
  }
  if (gameView.playedDevCardThisTurn) {
    return {
      playable: false,
      pillLabel: "Una por turno",
      reason: "Ya has jugado una carta de desarrollo este turno.",
    };
  }
  if (card.kind === "knight") {
    const canKnight =
      gameView.phase === "PRE_ROLL" || gameView.phase === "MAIN";
    return canKnight
      ? {
          playable: true,
          pillLabel: "Disponible",
          reason:
            "Puedes jugarla ahora (antes o después de tirar los dados).",
        }
      : {
          playable: false,
          pillLabel: "No disponible",
          reason: "Resuelve la acción actual antes de jugar un Caballero.",
        };
  }
  if (gameView.phase === "PRE_ROLL") {
    return {
      playable: false,
      pillLabel: "Tras tirar dados",
      reason:
        "Tira primero los dados para usar esta carta en la fase principal.",
    };
  }
  if (gameView.phase !== "MAIN") {
    return {
      playable: false,
      pillLabel: "No disponible",
      reason: "Solo puede jugarse durante la fase principal de tu turno.",
    };
  }
  if (card.kind === "road_building" && !gameView.navigation?.sites.length &&
    gameView.players.find((p) => p.playerId === gameView.viewerPlayerId)?.pieceSupply.roads === 0) {
    return { playable: false, pillLabel: "Sin caminos", reason: "No te quedan caminos para colocar." };
  }
  if (card.kind === "year_of_plenty" && handSize(gameView.bank) < 2) {
    return { playable: false, pillLabel: "Banco sin existencias", reason: "Quedan menos de dos cartas en el banco." };
  }
  return {
    playable: true,
    pillLabel: "Disponible",
    reason: "Lista para utilizar durante tu fase principal.",
  };
}

export type DevCardStackBucket = "playable" | "locked" | "played";

export const DEV_CARD_KIND_ORDER: readonly DevCardTypeDto[] = [
  "knight",
  "road_building",
  "year_of_plenty",
  "monopoly",
  "victory_point",
];

export const DEV_CARD_BUCKET_ORDER: readonly DevCardStackBucket[] = [
  "playable",
  "locked",
  "played",
];

export interface DevCardStack {
  readonly key: string;
  readonly kind: DevCardTypeDto;
  readonly bucket: DevCardStackBucket;
  readonly count: number;
  readonly cards: readonly PlayerDevCardDto[];
  readonly meta: CardMeta;
  readonly status: CardPlayStatus;
}

interface UnplayedGroup {
  readonly kind: DevCardTypeDto;
  readonly bucket: "playable" | "locked";
  readonly cards: PlayerDevCardDto[];
}

export function buildDevCardStacks(
  gameView: PlayerViewDto,
  isMyTurn: boolean,
): DevCardStack[] {
  const myKnightsPlayed =
    gameView.players.find((p) => p.playerId === gameView.viewerPlayerId)
      ?.knightsPlayed ?? 0;

  const grouped = new Map<string, UnplayedGroup>();

  for (const card of gameView.myDevCards) {
    const cardStatus = getCardPlayStatus(card, gameView, isMyTurn);
    const bucket: "playable" | "locked" = cardStatus.playable
      ? "playable"
      : "locked";
    const key = `${card.kind}:${bucket}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.cards.push(card);
    } else {
      grouped.set(key, {
        kind: card.kind,
        bucket,
        cards: [card],
      });
    }
  }

  const stacks: DevCardStack[] = [];

  for (const [key, group] of grouped) {
    const sortedCards = [...group.cards].sort(
      (a, b) => a.boughtTurn - b.boughtTurn,
    );
    const representative = sortedCards[0];
    if (!representative) {
      continue;
    }
    stacks.push({
      key,
      kind: group.kind,
      bucket: group.bucket,
      count: sortedCards.length,
      cards: sortedCards,
      meta: gameView.navigation && (group.kind === "knight" || group.kind === "road_building") ?
        { ...DEV_CARD_CATALOG[group.kind], description: group.kind === "knight"
          ? "Mueve al ladrón o al pirata y roba a un rival afectado."
          : "Coloca dos tramos gratis, en cualquier combinación de caminos y barcos." }
        : DEV_CARD_CATALOG[group.kind],
      status: getCardPlayStatus(representative, gameView, isMyTurn),
    });
  }

  if (myKnightsPlayed > 0) {
    stacks.push({
      key: "knight:played",
      kind: "knight",
      bucket: "played",
      count: myKnightsPlayed,
      cards: [],
      meta: DEV_CARD_CATALOG.knight,
      status: {
        playable: false,
        pillLabel: "Jugada · Ejército",
        reason: `Caballero ya utilizado. Cuenta hacia Gran Ejército (${myKnightsPlayed} jugado${myKnightsPlayed === 1 ? "" : "s"}).`,
      },
    });
  }

  stacks.sort((a, b) => {
    const kindDiff =
      DEV_CARD_KIND_ORDER.indexOf(a.kind) -
      DEV_CARD_KIND_ORDER.indexOf(b.kind);
    if (kindDiff !== 0) {
      return kindDiff;
    }
    return (
      DEV_CARD_BUCKET_ORDER.indexOf(a.bucket) -
      DEV_CARD_BUCKET_ORDER.indexOf(b.bucket)
    );
  });

  return stacks;
}
