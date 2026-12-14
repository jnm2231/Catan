import { z } from "zod";
import { GameActionSchema, PlayerViewSchema } from "./game.js";
import {
  LobbyConfigPatchSchema,
  MAX_LOBBY_BOTS,
  PlayerColorSchema,
} from "./lobby-config.js";
import { RoomInfoSchema } from "./rooms.js";

export {
  BOT_PACE_SCALE,
  BOT_OFFER_WINDOW_MS,
  BotPaceSchema,
  type BotPace,
  MAX_LOBBY_BOTS,
  lobbyBotLimit,
  botGameMinimum,
  PLAYER_COLORS,
  PlayerColorSchema,
  type PlayerColor,
  BoardGenerationModeSchema,
  type BoardGenerationMode,
  FiveSixRuleSetSchema,
  type FiveSixRuleSet,
  TurnTimerOptionSchema,
  type TurnTimerOption,
  LobbyConfigSchema,
  type LobbyConfig,
  DEFAULT_LOBBY_CONFIG,
  LobbyConfigPatchSchema,
  type LobbyConfigPatch,
} from "./lobby-config.js";

export const WS_CLOSE_CODES = {
  NORMAL_LEAVE: 4000,
  INVALID_SESSION: 4001,
  REPLACED_CONNECTION: 4002,
  KICKED: 4003,
} as const;

export const WsErrorCodeSchema = z.enum([
  "INVALID_MESSAGE",
  "PROTOCOL_MISMATCH",
  "INVALID_SESSION",
  "ROOM_NOT_FOUND",
  "UNAUTHORIZED",
  "COLOR_TAKEN",
  "INVALID_CONFIG",
  "PLAYER_NOT_FOUND",
  "ILLEGAL_ACTION",
  "STALE_REVISION",
  "INTERNAL_ERROR",
]);

export type WsErrorCode = z.infer<typeof WsErrorCodeSchema>;

export const ClientWsMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("HELLO"),
    protocolVersion: z.number().int().positive(),
    sessionToken: z.string().min(16).max(128),
    // Older clients expect room.board even when a complete gameView is present.
    singleBoard: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("LOBBY_SELECT_COLOR"),
    color: PlayerColorSchema,
  }),
  z.object({
    type: z.literal("LOBBY_TOGGLE_READY"),
    ready: z.boolean(),
  }),
  z.object({
    type: z.literal("LOBBY_UPDATE_CONFIG"),
    config: LobbyConfigPatchSchema,
  }),
  z.object({
    type: z.literal("LOBBY_SET_BOTS"),
    count: z.number().int().min(0).max(MAX_LOBBY_BOTS),
  }),
  z.object({
    type: z.literal("LOBBY_KICK_PLAYER"),
    targetPlayerId: z.string().min(1),
  }),
  z.object({
    type: z.literal("LOBBY_TRANSFER_HOST"),
    targetPlayerId: z.string().min(1),
  }),
  z.object({
    type: z.literal("LOBBY_START_GAME"),
  }),
  z.object({
    type: z.literal("LOBBY_RETURN_TO_LOBBY"),
  }),
  z.object({
    type: z.literal("GAME_ACTION"),
    actionId: z.string().min(8).max(64),
    expectedRevision: z.number().int().nonnegative(),
    action: GameActionSchema,
  }),
  z.object({
    type: z.literal("LOBBY_LEAVE"),
  }),
]);

export type ClientWsMessage = z.infer<typeof ClientWsMessageSchema>;

export const ServerWsMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("WELCOME"),
    playerId: z.string().min(1),
    roomCode: z.string().min(6).max(6),
    revision: z.number().int().nonnegative(),
    room: RoomInfoSchema,
    gameView: PlayerViewSchema.nullable().default(null),
  }),
  z.object({
    type: z.literal("ROOM_SNAPSHOT"),
    acceptedActionId: z.string().min(8).max(64).optional(),
    revision: z.number().int().nonnegative(),
    room: RoomInfoSchema,
    gameView: PlayerViewSchema.nullable().default(null),
  }),
  z.object({
    type: z.literal("ACTION_REJECTED"),
    actionId: z.string().min(1),
    code: WsErrorCodeSchema,
    message: z.string().min(1),
    currentRevision: z.number().int().nonnegative(),
  }),
  z.object({
    type: z.literal("KICKED"),
    reason: z.string().min(1),
  }),
  z.object({
    type: z.literal("ERROR"),
    code: WsErrorCodeSchema,
    message: z.string().min(1),
    fatal: z.boolean(),
  }),
]);

export type ServerWsMessage = z.infer<typeof ServerWsMessageSchema>;
