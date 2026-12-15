import { describe, expect, it } from "vitest";
import {
  applyGameAction, createInitialGameState, createSeededRng, generateBoard,
  projectStateForPlayer, type GameAction, type GameState, type ResourceHand,
} from "@catan/engine";
import { observeBot } from "./bot-board.js";
import { chooseBotActions } from "./bot-policy.js";
import { BOT_OFFER_WINDOW_MS } from "@catan/protocol";
import { nextBotWork } from "./bot-scheduler.js";

const NOW = "2026-12-11T12:00:00.000Z";
const START = Date.parse(NOW);
const IDS = ["alex", "bea", "cris", "dani"];
const players = IDS.map((playerId, seatIndex) => ({
  playerId, seatIndex, name: playerId, color: ["terracotta", "navy", "gold", "forest"][seatIndex]!,
}));

function create(seed: string) {
  const sailing=seed.startsWith("sea");
  return createInitialGameState({
    board: generateBoard({ layoutId: seed==="sea6" ? "extended_5_6" : "standard_3_4", mode: "balanced_random", seed, horizons:sailing ? { islands:3, extent:"normal" } : undefined }),
    victoryPointsToWin:sailing?14:10,
    players:seed==="sea6" ? [...players,
      { playerId:"eve",seatIndex:4,name:"Eve",color:"plum" },
      { playerId:"finn",seatIndex:5,name:"Finn",color:"teal" }] : players, randomTurnOrder: false, seed, devCardRng: createSeededRng(`independent:${seed}:dev-deck`), nowIso: NOW,
  });
}

function intents(state: GameState, playerId: string) {
  const rng = createSeededRng("policy:" + playerId + ":" + state.revision);
  return chooseBotActions(observeBot(projectStateForPlayer(state, playerId)), () => rng.next());
}

function apply(state: GameState, playerId: string, action: GameAction, now = NOW): GameState {
  const result = applyGameAction(state, playerId, action, now, {
    diceRoll: [3, 3], rng: createSeededRng("game-only"),
  });
  if (!result.ok) throw new Error(result.message);
  return result.state;
}

function finishSetup(initial: GameState) {
  let state = initial;
  while (state.phase === "SETUP_FORWARD" || state.phase === "SETUP_REVERSE") {
    const [move] = intents(state, state.activePlayerId);
    expect(move).toBeDefined();
    state = apply(state, state.activePlayerId, move!);
  }
  return state;
}

function withHand(state: GameState, playerId: string, resources: ResourceHand): GameState {
  return {
    ...state,
    players: { ...state.players, [playerId]: { ...state.players[playerId]!, resources } },
  };
}

describe("bot policy against the authoritative engine", () => {
  it("completes snake setup with valid routes and more than one production resource", () => {
    const state = finishSetup(create("bot-setup"));
    expect(state.phase).toBe("PRE_ROLL");
    expect(Object.keys(state.vertexPieces)).toHaveLength(8);
    expect(Object.keys(state.edgePieces)).toHaveLength(8);
    for (const player of Object.values(state.players)) {
      expect(Object.values(player.resources).some((count) => count > 0)).toBe(true);
    }
  });

  it("makes the same decision with different private rival hands, cards and deck order", () => {
    let state = apply(finishSetup(create("bot-privacy")), IDS[0]!, { type: "ROLL_DICE" });
    state = withHand(state, IDS[1]!, { lumber: 4, brick: 0, wool: 0, grain: 0, ore: 0 });
    state = withHand(state, IDS[2]!, { lumber: 0, brick: 4, wool: 0, grain: 0, ore: 0 });
    const first = state.players[IDS[1]!]!;
    const second = state.players[IDS[2]!]!;
    const observer = IDS[0]!;
    const original: GameState = {
      ...state,
      players: {
        ...state.players,
        [first.playerId]: { ...first, devCards: [{ id: "private-1", kind: "knight", boughtTurn: 1 }] },
      },
    };
    const alternate: GameState = {
      ...original,
      devCardDeck: [...original.devCardDeck].reverse(),
      players: {
        ...original.players,
        [first.playerId]: {
          ...first, resources: second.resources,
          devCards: [{ id: "private-2", kind: "victory_point", boughtTurn: 1 }],
        },
        [second.playerId]: { ...second, resources: first.resources },
      },
    };
    const visible = observeBot(projectStateForPlayer(original, observer));
    expect(visible).toEqual(observeBot(projectStateForPlayer(alternate, observer)));
    expect(visible).not.toHaveProperty("devCardDeck");
    expect(visible.board).not.toHaveProperty("seed");
    expect(JSON.stringify(visible)).not.toContain("private-");
    expect(intents(original, observer)).toEqual(intents(alternate, observer));
  });

  it("takes a legal winning upgrade before spending on another project", () => {
    const playerId = IDS[0]!;
    const state = apply(finishSetup(create("bot-win")), playerId, { type: "ROLL_DICE" });
    const game = withHand({ ...state, victoryPointsToWin: 3 }, playerId, {
      lumber: 3, brick: 3, wool: 3, grain: 3, ore: 3,
    });
    const move = intents(game, playerId)[0]!;
    expect(["BUILD_CITY", "BUILD_SETTLEMENT"]).toContain(move.type);
    expect(apply(game, playerId, move).winnerPlayerId).toBe(playerId);
  });

  it("chooses a full discard out of turn and returns to a legal robber phase", () => {
    const active = IDS[0]!;
    const bot = IDS[1]!;
    const started = finishSetup(create("bot-discard"));
    const state = withHand(started, bot, { lumber: 4, brick: 0, wool: 2, grain: 4, ore: 0 });
    const rolled = applyGameAction(state, active, { type: "ROLL_DICE" }, NOW, { diceRoll: [3, 4] });
    if (!rolled.ok) throw new Error(rolled.message);
    expect(nextBotWork(rolled.state, [bot], START)?.playerId).toBe(bot);
    const action = intents(rolled.state, bot)[0]!;
    expect(action.type).toBe("DISCARD_RESOURCES");
    const moved = apply(rolled.state, bot, action);
    expect(moved.phase).toBe("MOVE_ROBBER");
    expect(intents(moved, bot)).toEqual([]);
    expect(apply(moved, active, intents(moved, active)[0]!).phase).not.toBe("MOVE_ROBBER");
  });

  it("waits a bounded time for a human and answers another player's offer out of turn", () => {
    const seller = IDS[0]!;
    const buyer = IDS[1]!;
    let state = apply(finishSetup(create("bot-trade")), seller, { type: "ROLL_DICE" });
    state = withHand(state, seller, { lumber: 3, brick: 0, wool: 2, grain: 2, ore: 0 });
    state = withHand(state, buyer, { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 1 });
    const offered = apply(state, seller, {
      type: "PROPOSE_TRADE", toPlayerId: buyer,
      offering: { lumber: 2, brick: 0, wool: 2, grain: 2, ore: 0 },
      requesting: { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 1 },
    });
    expect(nextBotWork(offered, [seller], START)?.earliestAt).toBe(START + BOT_OFFER_WINDOW_MS.normal);
    expect(nextBotWork(offered, [seller, buyer], START)?.playerId).toBe(buyer);
    expect(intents(offered, seller)[0]?.type).toBe("CANCEL_TRADE");
    const answer = intents(offered, buyer)[0]!;
    expect(answer.type).toBe("ACCEPT_TRADE");
    expect(apply(offered, buyer, answer).players[buyer]?.resources.lumber).toBe(2);
    expect(intents({ ...offered, victoryPointsToWin: 3 }, buyer)[0]?.type).toBe("DECLINE_TRADE");
  });

  it.each(["mesa-norte", "mesa-sur", "mesa-este", "sea4", "sea6"])(
    "finishes a complete match with independent seeded dice (%s)",
    (seed) => {
      let state = create(seed);
      const rng = createSeededRng("test-dice:" + seed);
      const counts = new Map<string, number>();
      let now = START;
      for (let step = 0; step < 2000 && state.turnNumber < 350 && !state.winnerPlayerId; step += 1) {
        const work = nextBotWork(state, state.turnOrder, now);
        expect(work).toBeDefined();
        now = work!.earliestAt;
        const actions = intents(state, work!.playerId);
        let advanced = false;
        for (const candidate of actions) {
          const result = applyGameAction(state, work!.playerId, candidate, new Date(now).toISOString(), {
            rng,
            ...(candidate.type === "ROLL_DICE" ? { diceRoll: [rng.nextInt(1, 6), rng.nextInt(1, 6)] as const } : {}),
          });
          if (!result.ok) continue;
          state = result.state;
          counts.set(candidate.type, (counts.get(candidate.type) ?? 0) + 1);
          advanced = true;
          break;
        }
        if (!advanced) throw new Error("No legal bot action in " + state.phase);
      }
      console.info("Bot simulation", seed, {
        turn: state.turnNumber, winner: state.winnerPlayerId,
        actions: Object.fromEntries(counts),
      });
      if (seed.startsWith("sea")) expect(Object.values(state.edgePieces).some(p=>p.kind==="ship")).toBe(true);
      expect(state.winnerPlayerId).not.toBeNull();
      expect(state.phase).toBe("FINISHED");
      expect(counts.get("BUILD_SETTLEMENT")).toBeGreaterThan(0);
      expect(counts.get("BUILD_CITY")).toBeGreaterThan(0);
      expect(counts.get("PROPOSE_TRADE")).toBeGreaterThan(0);
    },
  );
});
