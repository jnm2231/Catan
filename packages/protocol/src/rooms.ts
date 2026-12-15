import { z } from "zod";
import { BoardStateSchema } from "./board.js";
import { LobbyConfigSchema, PlayerColorSchema } from "./lobby-config.js";

export const ROOM_CODE_LENGTH = 6 as const;

/**
 * Unambiguous uppercase alphanumeric alphabet (excludes 0/O, 1/I).
 */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" as const;

const ROOM_CODE_REGEX = new RegExp(
  `^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`,
);

/** Normalizes user-entered room codes by removing spaces/hyphens and uppercasing. */
export function normalizeRoomCode(input: string): string {
  return input.trim().replace(/[\s-]+/g, "").toUpperCase();
}

export const RoomCodeSchema = z
  .string()
  .transform(normalizeRoomCode)
  .refine((value) => ROOM_CODE_REGEX.test(value), {
    message:
      "El código de sala debe tener 6 caracteres válidos (letras y números sin O, 0, I ni 1).",
  });

export const PlayerNameSchema = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .refine((value) => value.length >= 2 && value.length <= 24, {
    message: "El nombre debe tener entre 2 y 24 caracteres.",
  })
  .refine(
    (value) => {
      for (let i = 0; i < value.length; i += 1) {
        const code = value.charCodeAt(i);
        if (code < 32 || code === 127) {
          return false;
        }
      }
      return true;
    },
    {
      message: "El nombre contiene caracteres no permitidos.",
    },
  );

export const ApiErrorCodeSchema = z.enum([
  "INVALID_REQUEST",
  "INVALID_PLAYER_NAME",
  "INVALID_ROOM_CODE",
  "ROOM_NOT_FOUND",
  "ROOM_FULL",
  "DUPLICATE_PLAYER_NAME",
  "INVALID_SESSION",
  "INTERNAL_ERROR",
]);

export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export const ApiErrorResponseSchema = z.object({
  error: z.object({
    code: ApiErrorCodeSchema,
    message: z.string().min(1),
  }),
});

export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

export const RoomStatusSchema = z.enum(["LOBBY", "PLAYING", "FINISHED"]);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

export const RoomPlayerSummarySchema = z.object({
  playerId: z.string().min(1),
  seatIndex: z.number().int().nonnegative(),
  name: z.string().min(2).max(24),
  color: PlayerColorSchema,
  isHost: z.boolean(),
  isReady: z.boolean(),
  isBot: z.boolean().default(false),
  connected: z.boolean(),
  joinedAt: z.string().datetime(),
});

export type RoomPlayerSummary = z.infer<typeof RoomPlayerSummarySchema>;

export const RoomInfoSchema = z.object({
  roomCode: z.string().regex(ROOM_CODE_REGEX),
  status: RoomStatusSchema,
  maxPlayers: z.number().int().min(3).max(6),
  hostPlayerId: z.string().min(1),
  revision: z.number().int().nonnegative(),
  config: LobbyConfigSchema,
  players: z.array(RoomPlayerSummarySchema),
  botsEnabled: z.boolean().default(false),
  board: BoardStateSchema.nullable().default(null),
  createdAt: z.string().datetime(),
});

export type RoomInfo = z.infer<typeof RoomInfoSchema>;

export const CreateRoomRequestSchema = z.object({
  horizons: z.boolean().optional(),
  playerName: PlayerNameSchema,
  maxPlayers: z.number().int().min(3).max(6).default(4),
});

export type CreateRoomRequest = z.infer<typeof CreateRoomRequestSchema>;

export const PlayerSessionSecretsSchema = z.object({
  playerId: z.string().min(1),
  sessionToken: z.string().min(16),
  playerName: z.string().min(2).max(24),
  isHost: z.boolean(),
});

export type PlayerSessionSecrets = z.infer<typeof PlayerSessionSecretsSchema>;

export const CreateRoomResponseSchema = z.object({
  room: RoomInfoSchema,
  session: PlayerSessionSecretsSchema,
});

export type CreateRoomResponse = z.infer<typeof CreateRoomResponseSchema>;

export const JoinRoomRequestSchema = z.object({
  playerName: PlayerNameSchema,
});

export type JoinRoomRequest = z.infer<typeof JoinRoomRequestSchema>;

export const JoinRoomResponseSchema = z.object({
  room: RoomInfoSchema,
  session: PlayerSessionSecretsSchema,
});

export type JoinRoomResponse = z.infer<typeof JoinRoomResponseSchema>;

export const SessionResponseSchema = z.object({
  room: RoomInfoSchema,
  session: z.object({
    playerId: z.string().min(1),
    playerName: z.string().min(2).max(24),
    isHost: z.boolean(),
  }),
});

export type SessionResponse = z.infer<typeof SessionResponseSchema>;
