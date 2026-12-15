import { z } from "zod";

// One seat always belongs to a human host, even on the extended board.
export const MAX_LOBBY_BOTS = 5;

export const BotPaceSchema = z.enum(["calm", "normal", "fast"]);
export type BotPace = z.infer<typeof BotPaceSchema>;

/** Shared presentation scale, independent of the client's motion preference. */
export const BOT_PACE_SCALE: Readonly<Record<BotPace, number>> = {
  calm: 1.45, normal: 1, fast: 0.58,
};

export const BOT_OFFER_WINDOW_MS: Readonly<Record<BotPace, number>> = {
  calm: 16_000, normal: 11_000, fast: 7_000,
};

export function lobbyBotLimit(capacity: number, humans: number): number {
  return Math.max(0, Math.min(MAX_LOBBY_BOTS, capacity - humans));
}

export function botGameMinimum(capacity: number): number {
  return capacity >= 5 ? 5 : 3;
}

export const PLAYER_COLORS = [
  "terracotta",
  "navy",
  "gold",
  "forest",
  "plum",
  "teal",
] as const;

export const PlayerColorSchema = z.enum(PLAYER_COLORS);
export type PlayerColor = z.infer<typeof PlayerColorSchema>;

export const BoardGenerationModeSchema = z.enum([
  "fixed",
  "classic_random",
  "balanced_random",
]);
export type BoardGenerationMode = z.infer<typeof BoardGenerationModeSchema>;

export const FiveSixRuleSetSchema = z.enum([
  "paired_players",
  "special_building_phase",
]);
export type FiveSixRuleSet = z.infer<typeof FiveSixRuleSetSchema>;

export const TurnTimerOptionSchema = z.union([
  z.null(),
  z.literal(60),
  z.literal(90),
  z.literal(120),
  z.literal(180),
]);
export type TurnTimerOption = z.infer<typeof TurnTimerOptionSchema>;

const Modules = z.array(z.enum(["base","horizons"])).min(1).max(2)
  .refine(ids => ids[0] === "base" && (ids.length === 1 || ids[1] === "horizons"));
const IslandCount = z.number().int().min(0).max(5).refine(n=>n!==1);
const Extent = z.enum(["random","small","normal","large"]);
const Target = z.number().int().min(8).max(16);

export const LobbyConfigSchema = z.object({
  maxPlayers: z.number().int().min(3).max(6).default(4),
  enabledModules: Modules.default(["base"]),
  islands: IslandCount.default(0),
  extent: Extent.default("random"),
  boardGenerationMode: BoardGenerationModeSchema.default("classic_random"),
  seed: z.string().trim().max(32).default(""),
  victoryPointsToWin: Target.default(10),
  randomTurnOrder: z.boolean().default(true),
  turnTimerSeconds: TurnTimerOptionSchema.default(null),
  fiveSixRuleSet: FiveSixRuleSetSchema.default("paired_players"),
  friendlyRobber: z.boolean().default(false),
  botPace: BotPaceSchema.default("normal"),
});

export type LobbyConfig = z.infer<typeof LobbyConfigSchema>;

export const DEFAULT_LOBBY_CONFIG: LobbyConfig = LobbyConfigSchema.parse({});

export const LobbyConfigPatchSchema = z
  .object({
    maxPlayers: z.number().int().min(3).max(6),
    enabledModules: Modules,
    islands: IslandCount,
    extent: Extent,
    boardGenerationMode: BoardGenerationModeSchema,
    seed: z.string().trim().max(32),
    victoryPointsToWin: Target,
    randomTurnOrder: z.boolean(),
    turnTimerSeconds: TurnTimerOptionSchema,
    fiveSixRuleSet: FiveSixRuleSetSchema,
    friendlyRobber: z.boolean(),
    botPace: BotPaceSchema,
  })
  .partial();

export type LobbyConfigPatch = z.infer<typeof LobbyConfigPatchSchema>;
