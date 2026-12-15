import { planVoyage } from "./bot-navigation.js";
import {
  BUILDING_COSTS,
  SHIP_COST,
  DEV_CARD_COST,
  RESOURCE_TYPES,
  TERRAIN_TO_RESOURCE,
  addResources,
  computeLongestRoadLength,
  countResources,
  createEmptyResourceHand,
  hasResources,
  subtractResources,
  type DevCardType,
  type GameAction,
  type PlayerPublicSummary,
  type ResourceHand,
  type ResourceType,
} from "@catan/engine";
import type { EdgeId, VertexId } from "@catan/geometry";
import { analyzeBoard, pips, type BotBoard, type BotObservation } from "./bot-board.js";

const MAX_MAIN_EVENTS = 14;

interface Project {
  readonly action: GameAction;
  readonly cost: ResourceHand;
  readonly value: number;
  readonly roads: number;
  readonly canAct: boolean;
}

function best<T>(items: readonly T[], rate: (item: T) => number, random: () => number): T | undefined {
  let choice: T | undefined;
  let highest = -Infinity;
  for (const item of items) {
    const score = rate(item) + random() * 0.002;
    if (score > highest) {
      highest = score;
      choice = item;
    }
  }
  return choice;
}

function cards(resource: ResourceType, count: number): ResourceHand {
  return { ...createEmptyResourceHand(), [resource]: count };
}

function costAfterRoads(cost: ResourceHand, extraRoads: number): ResourceHand {
  return { ...cost, brick: cost.brick + extraRoads, lumber: cost.lumber + extraRoads };
}

function deficit(hand: ResourceHand, cost: ResourceHand, production: ResourceHand): number {
  return RESOURCE_TYPES.reduce(
    (total, resource) => total + Math.max(0, cost[resource] - hand[resource]) *
      (1 + 2 / (2 + production[resource])),
    0,
  );
}

function threat(player: PlayerPublicSummary, board: BotBoard, target: number): number {
  const production = countResources(board.production(player.playerId));
  return 0.55 * player.victoryPoints +
    0.14 * player.resourceCount +
    0.05 * production +
    0.20 * player.devCardCount +
    (player.roadLength >= 4 && !player.hasLongestRoad ? 0.55 : 0) +
    (player.knightsPlayed >= 2 && !player.hasLargestArmy ? 0.65 : 0) +
    (player.victoryPoints + player.devCardCount >= target - 1 ? 2.75 : 0);
}

function opening(view: BotObservation, board: BotBoard, random: () => number): GameAction[] {
  const voyage = planVoyage(view);
  const myId = view.viewerPlayerId;
  const supply = board.production(myId);
  const numbers = board.productiveNumbers(myId);

  const expansionValue = (vertex: VertexId) => {
    const sites = new Set((board.topology.vertexToVertices[vertex] ?? []).flatMap(
      (next) => board.topology.vertexToVertices[next] ?? [],
    ));
    sites.delete(vertex);
    return [...sites].filter(board.openSite).reduce(
      (bestSite, site) => Math.max(bestSite, board.siteValue(site, supply, numbers)), 0,
    );
  };
  const scoreSite = (vertex: VertexId) =>
    board.siteValue(vertex, supply, numbers) + 0.20 * expansionValue(vertex);

  if (view.setupSubStep === "PLACE_SETTLEMENT") {
    const vertex = best(view.legalVertices, (candidate) => {
      let value = scoreSite(candidate);
      if (voyage && view.phase==="SETUP_REVERSE") {
        value += Math.max(0, 17-2*(voyage.distance.get(candidate) ?? Infinity));
      }
      if (view.phase === "SETUP_REVERSE") {
        for (const hex of board.adjacentHexes(candidate)) {
          const resource = TERRAIN_TO_RESOURCE[hex.terrain];
          if (resource && view.bank[resource] > 0) {
            value += 1.2 + (resource === "lumber" || resource === "brick" ? 0.8 : 0);
          }
        }
      } else {
        // Look ahead to a complementary second site that obeys distance.
        const projected = addResources(supply, board.vertexProduction(candidate, true));
        const complementNumbers = new Set(numbers);
        for (const hex of board.adjacentHexes(candidate)) {
          if (hex.numberToken !== null) complementNumbers.add(hex.numberToken);
        }
        const neighbors = board.topology.vertexToVertices[candidate] ?? [];
        const complement = view.legalVertices.reduce((score, other) =>
          other === candidate || neighbors.includes(other)
            ? score
            : Math.max(score, board.siteValue(other, projected, complementNumbers)), 0,
        );
        value += complement * 0.38;
      }
      return value;
    }, random);
    return vertex ? [{ type: "PLACE_INITIAL_SETTLEMENT", vertexId: vertex }] : [];
  }

  if (voyage?.ship && voyage.steps(voyage.ship)<6)
    return [{type:"PLACE_INITIAL_ROAD", edgeId:voyage.ship, ship:true}];
  const edge = best(view.legalEdges, (candidate) => {
    const endpoint = board.topology.edgeToVertices[candidate]?.find((vertex) => !view.vertexPieces[vertex]);
    if (!endpoint) return 0;
    return (board.topology.vertexToVertices[endpoint] ?? []).filter(board.openSite).reduce(
      (value, vertex) => Math.max(value, scoreSite(vertex)), 0,
    );
  }, random);
  return edge ? [{ type: "PLACE_INITIAL_ROAD", edgeId: edge }] : [];
}

function roadAwardCandidates(view: BotObservation, board: BotBoard, me: PlayerPublicSummary, edges: readonly EdgeId[]): Project[] {
  if (me.hasLongestRoad || me.roadLength < 3) return [];
  const rivalLength = Math.max(4, ...view.players.filter(
    (player) => player.playerId !== me.playerId,
  ).map((player) => player.roadLength));
  const threshold = rivalLength + 1;
  if (me.roadLength < threshold - 2) return [];

  return edges.flatMap((edge) => {
    const length = computeLongestRoadLength({
      vertexPieces: view.vertexPieces,
      edgePieces: { ...view.edgePieces, [edge]: { kind: "road", playerId: me.playerId } },
    }, me.playerId, board.topology);
    if (length <= me.roadLength) return [];
    const winsAward = length >= threshold;
    return [{
      action: { type: "BUILD_ROAD", edgeId: edge } as const,
      cost: BUILDING_COSTS.road,
      roads: 0,
      value: winsAward
        ? view.myTotalVictoryPoints + 2 >= view.victoryPointsToWin ? 100 : 19
        : 5,
      canAct: view.legalRoadEdges.includes(edge),
    }];
  });
}

function projectsFor(view: BotObservation, board: BotBoard, me: PlayerPublicSummary, production: ResourceHand): Project[] {
  const projects: Project[] = [];
  const voyage = planVoyage(view);
  if (voyage && me.pieceSupply.settlements) {
    for (const vertexId of voyage.ports) {
      if (!board.topology.vertexIds.includes(vertexId)) continue;
      if (view.legalSettlementVertices.includes(vertexId) || (board.topology.vertexToEdges[vertexId] ?? [])
          .some(e=>view.edgePieces[e]?.playerId===me.playerId)) {
        projects.push({ action:{type:"BUILD_SETTLEMENT",vertexId}, value:45, roads:0, cost:BUILDING_COSTS.settlement,
          canAct:view.legalSettlementVertices.includes(vertexId) });
      }
    }
    if (voyage.ship && !voyage.canSettle && voyage.steps(voyage.ship)<6) {
      const free = view.phase==="ROAD_BUILDING";
      projects.push({ action:{type:free?"PLACE_FREE_ROAD":"BUILD_ROAD",edgeId:voyage.ship,ship:true},
        cost:SHIP_COST, value:23-2*voyage.steps(voyage.ship), roads:0, canAct:free || hasResources(view.myResources,SHIP_COST) });
    }
  }
  const numbers = board.productiveNumbers(me.playerId);
  const atMatchPoint = view.myTotalVictoryPoints + 1 >= view.victoryPointsToWin;
  const freeRoad = view.phase === "ROAD_BUILDING";
  const roadEdges = view.legalRoadEdges;
  if (me.pieceSupply.settlements > 0) {
    for (const route of board.routeOptions(me.playerId, Math.min(3, me.pieceSupply.roads))) {
      const edge = route.edges[0];
      const roads = route.edges.length;
      const effectiveRoads = freeRoad ? Math.max(0, roads - view.freeRoadsRemaining) : roads;
      const cost = costAfterRoads(BUILDING_COSTS.settlement, effectiveRoads);
      const enemyRoads = (board.topology.vertexToEdges[route.vertex] ?? []).filter((adjacent) => {
        const owner = view.edgePieces[adjacent]?.playerId;
        return owner && owner !== me.playerId;
      }).length;
      projects.push({
        action: edge
          ? { type: freeRoad ? "PLACE_FREE_ROAD" : "BUILD_ROAD", edgeId: edge }
          : { type: "BUILD_SETTLEMENT", vertexId: route.vertex },
        cost,
        roads,
        value: (!edge && atMatchPoint ? 100 : 8) +
          0.38 * board.siteValue(route.vertex, production, numbers) + 0.7 * enemyRoads,
        canAct: edge
          ? roadEdges.includes(edge) &&
            (freeRoad || hasResources(view.myResources, cost) || deficit(view.myResources, cost, production) <= 1.75)
          : view.legalSettlementVertices.includes(route.vertex),
      });
    }
  }
  if (freeRoad) {
    return projects.filter((project) => project.action.type === "PLACE_FREE_ROAD");
  }

  if (me.pieceSupply.cities > 0) {
    for (const vertex of board.topology.vertexIds) {
      const piece = view.vertexPieces[vertex];
      if (piece?.playerId !== me.playerId || piece.kind !== "settlement") continue;
      projects.push({
        action: { type: "BUILD_CITY", vertexId: vertex },
        cost: BUILDING_COSTS.city,
        roads: 0,
        value: (atMatchPoint ? 100 : 8.5) + 0.64 * countResources(board.vertexProduction(vertex)),
        canAct: view.legalCityVertices.includes(vertex),
      });
    }
  }

  if (view.devCardDeckCount > 0) {
    const armyGain = !me.hasLargestArmy && me.knightsPlayed >= Math.max(2, view.largestArmySize);
    projects.push({
      action: { type: "BUY_DEV_CARD" },
      cost: DEV_CARD_COST,
      roads: 0,
      value: 6.5 + (armyGain ? 2 : 0) + (atMatchPoint ? 6 : 0) -
        Math.min(3, view.myDevCards.filter((card) => card.kind !== "victory_point").length) * 0.8,
      canAct: view.canBuyDevCard,
    });
  }
  projects.push(...roadAwardCandidates(view, board, me, board.roadOptions(me.playerId)));
  return projects;
}

function projectPriority(project: Project, view: BotObservation, supply: ResourceHand): number {
  return project.value / (1 + project.roads * 0.52 + deficit(view.myResources, project.cost, supply) * 0.39);
}

function discard(view: BotObservation, needed: number, reserve: ResourceHand, production: ResourceHand, random: () => number): GameAction {
  const hand = { ...view.myResources };
  const dropped = createEmptyResourceHand();
  for (let i = 0; i < needed; i += 1) {
    const resource = best(RESOURCE_TYPES.filter((key) => hand[key] > 0), (key) => (
      (hand[key] > reserve[key] ? 8 : 0) + hand[key] * 0.25 + production[key] * 0.12
    ), random);
    if (!resource) break;
    hand[resource] -= 1;
    dropped[resource] += 1;
  }
  return { type: "DISCARD_RESOURCES", resources: dropped };
}

function developmentAction(
  view: BotObservation,
  board: BotBoard,
  me: PlayerPublicSummary,
  reserve: ResourceHand,
  production: ResourceHand,
  random: () => number,
): GameAction | undefined {
  if (view.playedDevCardThisTurn) return undefined;
  const playable = (kind: DevCardType) => view.myDevCards.some(
    (card) => card.kind === kind && card.boughtTurn < view.turnNumber,
  );
  const canClaimArmy = !me.hasLargestArmy && me.knightsPlayed + 1 >= Math.max(3, view.largestArmySize + 1);
  const blockedMyProduction = view.board.robberHexId !== null &&
    board.topology.hexToVertices[view.board.robberHexId]?.some(
      (vertex) => view.vertexPieces[vertex]?.playerId === me.playerId && board.adjacentHexes(vertex).some(
        (hex) => hex.id === view.board.robberHexId && pips(hex) > 0,
      ),
    );
  if (playable("knight") && (canClaimArmy || blockedMyProduction || view.phase === "MAIN")) {
    return { type: "PLAY_KNIGHT" };
  }
  if (view.phase !== "MAIN") return undefined;

  if (playable("road_building") && me.pieceSupply.roads > 0) {
    const route = board.routeOptions(me.playerId).find((item) => item.edges.length > 0);
    if (route || roadAwardCandidates(view, board, me, board.roadOptions(me.playerId)).length > 0) {
      return { type: "PLAY_ROAD_BUILDING" };
    }
  }

  if (playable("year_of_plenty")) {
    const pairs = RESOURCE_TYPES.flatMap((first, index) =>
      RESOURCE_TYPES.slice(index).filter((second) =>
        view.bank[first] >= (first === second ? 2 : 1) && view.bank[second] >= 1,
      ).map((second) => [first, second] as const),
    );
    const pair = best(pairs, ([first, second]) => {
      const incoming = addResources(cards(first, 1), cards(second, 1));
      return -deficit(addResources(view.myResources, incoming), reserve, production) +
        0.08 * (1 / (1 + production[first]) + 1 / (1 + production[second]));
    }, random);
    if (pair) return { type: "PLAY_YEAR_OF_PLENTY", resources: pair };
  }

  if (playable("monopoly")) {
    const rivals = view.players.filter((player) => player.playerId !== me.playerId);
    const expected = new Map(rivals.map((player) => [player.playerId, board.production(player.playerId)]));
    const estimated = (resource: ResourceType) => rivals.reduce(
      (total, player) => total + board.expectedCards(player.playerId, resource, expected.get(player.playerId)!),
      0,
    );
    const resource = best(RESOURCE_TYPES, (key) => (
      estimated(key) * 0.4 + Math.min(estimated(key), Math.max(0, reserve[key] - view.myResources[key]))
    ), random);
    if (resource && estimated(resource) >= 2) return { type: "PLAY_MONOPOLY", resource };
  }
  return undefined;
}

function respondToOffer(
  view: BotObservation,
  board: BotBoard,
  offer: NonNullable<BotObservation["activeTradeOffer"]>,
  reserve: ResourceHand,
  supply: ResourceHand,
): GameAction[] {
  const decline = { type: "DECLINE_TRADE", tradeId: offer.id } as const;
  if (!hasResources(view.myResources, offer.requesting)) return [decline];
  const updated = addResources(subtractResources(view.myResources, offer.requesting), offer.offering);
  const received = countResources(offer.offering);
  const paid = countResources(offer.requesting);
  const improvement = deficit(view.myResources, reserve, supply) - deficit(updated, reserve, supply);
  const scarcityGain = RESOURCE_TYPES.reduce(
    (sum, resource) => sum + (offer.offering[resource] - offer.requesting[resource]) / (1 + supply[resource]),
    0,
  );
  const rival = view.players.find((player) => player.playerId === offer.fromPlayerId);
  if (rival && rival.victoryPoints + rival.devCardCount >= view.victoryPointsToWin - 1) {
    return [decline];
  }
  const threshold = rival && threat(rival, board, view.victoryPointsToWin) > 6 ? 1.5 : 0.55;
  const benefit = improvement + 0.65 * (received - paid) + 0.4 * scarcityGain;
  return benefit >= threshold ? [{ type: "ACCEPT_TRADE", tradeId: offer.id }, decline] : [decline];
}

function tradeActions(view: BotObservation, board: BotBoard, reserve: ResourceHand, supply: ResourceHand, random: () => number): GameAction[] {
  const hand = view.myResources;
  const wanted = RESOURCE_TYPES.filter((resource) => hand[resource] < reserve[resource]);
  const surplus = RESOURCE_TYPES.filter((resource) => hand[resource] > reserve[resource]);
  const before = deficit(hand, reserve, supply);
  const rivals = view.players.filter((player) => player.playerId !== view.viewerPlayerId && player.resourceCount > 0);
  const offers: { action: GameAction; value: number }[] = [];
  for (const receive of wanted) {
    for (const give of surplus) {
      const rate = view.tradeRates[give];
      if (hand[give] - reserve[give] >= rate && view.bank[receive] >= 1) {
        const updated = addResources(subtractResources(hand, cards(give, rate)), cards(receive, 1));
        const improvement = before - deficit(updated, reserve, supply);
        const value = improvement + (hasResources(updated, reserve) ? 0.8 : 0) -
          0.3 * (rate - 1) - 0.055 * supply[receive];
        if (value >= 0.65) offers.push({ action: { type: "TRADE_BANK", give, receive }, value });
      }
      if (view.madeOffer) continue;

      for (const target of rivals) {
        // A trade should not supply a potential winning build to a contender.
        if (target.victoryPoints + target.devCardCount >= view.victoryPointsToWin - 1) continue;
        const targetSupply = board.production(target.playerId);
        const probability = board.expectedCards(target.playerId, receive, targetSupply);
        if (probability < 0.58) continue;
        const bonus = hand[give] - reserve[give] >= 2 && rate > 2 &&
          targetSupply[give] <= targetSupply[receive] ? 1 : 0;
        const value = (1 + 2 / (2 + supply[receive])) * 0.55 +
          Math.min(2, probability) * 0.27 + 0.25 / (1 + targetSupply[give]) -
          0.07 * threat(target, board, view.victoryPointsToWin) - 0.04 * supply[receive] -
          bonus * 0.12;
        if (value < 0.65) continue;
        offers.push({
          action: {
            type: "PROPOSE_TRADE", toPlayerId: target.playerId,
            offering: cards(give, 1 + bonus), requesting: cards(receive, 1),
          },
          value,
        });
      }
    }
  }
  const choice = best(offers, (offer) => offer.value, random);
  return choice ? [choice.action] : [];
}

/** Returns a bounded list of intents, ordered with a legal fallback where possible. */
export function chooseBotActions(view: BotObservation, random: () => number): GameAction[] {
  if (view.phase === "FINISHED") return [];
  const myId = view.viewerPlayerId;
  if (view.phase === "GOLD") {
    const resource = best(RESOURCE_TYPES.filter(r => view.bank[r]>0), r => -view.myResources[r], random);
    return view.navigation?.goldPlayer === myId && resource ? [{type:"TAKE_GOLD", resource}] : [];
  }
  const active = view.activePlayerId === myId;
  const pending = view.pendingDiscards[myId];
  const offer = view.activeTradeOffer;
  const recipient = view.phase === "MAIN" && offer && offer.fromPlayerId !== myId &&
    (offer.toPlayerId === null || offer.toPlayerId === myId) && !offer.declinedBy.includes(myId);
  if (!active && pending === undefined && !recipient) return [];

  const me = view.players.find((player) => player.playerId === myId);
  if (!me) return [];
  const board = analyzeBoard(view);
  if (view.phase === "SETUP_FORWARD" || view.phase === "SETUP_REVERSE") {
    return opening(view, board, random);
  }

  const supply = board.production(myId);
  const projects = projectsFor(view, board, me, supply);
  const plan = best(projects, (project) => projectPriority(project, view, supply), random);
  const reserve = plan?.cost ?? { ...BUILDING_COSTS.city, brick: 1, lumber: 1, wool: 1 };
  if (view.phase === "DISCARD") {
    return pending === undefined ? [] : [discard(view, pending, reserve, supply, random)];
  }
  if (recipient) return respondToOffer(view, board, offer, reserve, supply);

  if (view.phase === "MOVE_ROBBER") {
    const pirate = planVoyage(view)?.pirate;
    if (pirate && random()<.45) return [{ type:"MOVE_ROBBER", hexId:pirate }];
    const threats = new Map(view.players.map((player) => [player.playerId, threat(player, board, view.victoryPointsToWin)]));
    const hex = best(view.legalRobberHexes, (id) => {
      const token = board.hexes.get(id);
      if (!token) return 0;
      return (board.topology.hexToVertices[id] ?? []).reduce((value, vertex) => {
        const piece = view.vertexPieces[vertex];
        if (!piece) return value;
        const impact = pips(token) * (piece.kind === "city" ? 2 : 1);
        return value + impact * (piece.playerId === myId ? -4 : 0.35 + (threats.get(piece.playerId) ?? 0) * 0.22);
      }, 0);
    }, random);
    return hex ? [{ type: "MOVE_ROBBER", hexId: hex }] : [];
  }
  if (view.phase === "STEAL_ROBBER") {
    const victim = best(view.players.filter((player) => view.robberVictimIds.includes(player.playerId)), (player) => {
      const need = RESOURCE_TYPES.filter((resource) => view.myResources[resource] < reserve[resource]);
      const production = board.production(player.playerId);
      const helpful = need.reduce((sum, resource) => sum + board.expectedCards(player.playerId, resource, production), 0);
      return threat(player, board, view.victoryPointsToWin) + helpful * 0.20;
    }, random);
    return victim ? [{ type: "STEAL_RESOURCE", targetPlayerId: victim.playerId }] : [];
  }

  if (view.phase === "ROAD_BUILDING") {
    const award = roadAwardCandidates(view, board, me, view.legalRoadEdges).find((project) => project.value >= 19);
    if (award?.action.type === "BUILD_ROAD") {
      return [{ type: "PLACE_FREE_ROAD", edgeId: award.action.edgeId }];
    }
    if (plan?.canAct && plan.action.type === "PLACE_FREE_ROAD") return [plan.action];
    if (!view.legalRoadEdges.length && view.navigation?.sites[0]) return [{type:"PLACE_FREE_ROAD",ship:true,edgeId:view.navigation.sites[0]}];
    return view.legalRoadEdges.slice(0, 1).map((edgeId) => ({ type: "PLACE_FREE_ROAD", edgeId }));
  }

  const development = developmentAction(view, board, me, reserve, supply, random);
  if (view.phase === "PRE_ROLL") {
    return development ? [development, { type: "ROLL_DICE" }] : [{ type: "ROLL_DICE" }];
  }
  if (view.phase !== "MAIN") return [];
  if (offer?.fromPlayerId === myId) return [{ type: "CANCEL_TRADE", tradeId: offer.id }, { type: "END_TURN" }];
  if (view.actionsSinceRoll >= MAX_MAIN_EVENTS) return [{ type: "END_TURN" }];

  const instantWin = projects.find((project) => project.canAct && project.value >= 100);
  const progress = best(projects.filter((project) => project.canAct), (project) =>
    projectPriority(project, view, supply), random);
  const worthwhile = progress && (
    progress === plan || !plan || projectPriority(progress, view, supply) >= projectPriority(plan, view, supply) * 0.86
  );
  const winningKnight = development?.type === "PLAY_KNIGHT" &&
    !me.hasLargestArmy && me.knightsPlayed + 1 >= Math.max(3, view.largestArmySize + 1) &&
    view.myTotalVictoryPoints + 2 >= view.victoryPointsToWin;
  const winningRoadCard = development?.type === "PLAY_ROAD_BUILDING" && projects.some(
    (project) => project.action.type === "BUILD_ROAD" && project.value >= 100,
  );
  const voyage = planVoyage(view);
  const winningDevelopment = winningKnight || winningRoadCard;
  return [
    ...(winningDevelopment ? [development] : []),
    ...(instantWin ? [instantWin.action] : []),
    ...(voyage?.shift && !voyage.canSettle ? [{type:"MOVE_SHIP" as const,...voyage.shift}] : []),
    ...(worthwhile && progress !== instantWin ? [progress.action] : []),
    ...(development && !winningDevelopment ? [development] : []),
    ...tradeActions(view, board, reserve, supply, random),
    { type: "END_TURN" },
  ];
}
