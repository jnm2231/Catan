import { z } from "zod";

export const MAX_LOBBY_BOTS = 4;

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

export const LobbyConfigSchema = z.object({
  maxPlayers: z.number().int().min(3).max(6).default(4),
  enabledModules: z.array(z.literal("base")).min(1).default(["base"]),
  boardGenerationMode: BoardGenerationModeSchema.default("classic_random"),
  seed: z.string().trim().max(32).default(""),
  victoryPointsToWin: z.number().int().min(8).max(15).default(10),
  randomTurnOrder: z.boolean().default(true),
  turnTimerSeconds: TurnTimerOptionSchema.default(null),
  fiveSixRuleSet: FiveSixRuleSetSchema.default("paired_players"),
  friendlyRobber: z.boolean().default(false),
});

export type LobbyConfig = z.infer<typeof LobbyConfigSchema>;

export const DEFAULT_LOBBY_CONFIG: LobbyConfig = LobbyConfigSchema.parse({});

export const LobbyConfigPatchSchema = z
  .object({
    maxPlayers: z.number().int().min(3).max(6),
    enabledModules: z.array(z.literal("base")).min(1),
    boardGenerationMode: BoardGenerationModeSchema,
    seed: z.string().trim().max(32),
    victoryPointsToWin: z.number().int().min(8).max(15),
    randomTurnOrder: z.boolean(),
    turnTimerSeconds: TurnTimerOptionSchema,
    fiveSixRuleSet: FiveSixRuleSetSchema,
    friendlyRobber: z.boolean(),
  })
  .partial();

export type LobbyConfigPatch = z.infer<typeof LobbyConfigPatchSchema>;
