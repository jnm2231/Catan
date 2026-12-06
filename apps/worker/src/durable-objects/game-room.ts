import { DurableObject } from "cloudflare:workers";
import {
  type ApiErrorCode,
  CreateRoomRequestSchema,
  type CreateRoomResponse,
  JoinRoomRequestSchema,
  type JoinRoomResponse,
  type RoomInfo,
  type RoomPlayerSummary,
  type RoomStatus,
  type SessionResponse,
} from "@catan/protocol";
import { z } from "zod";
import {
  generateSessionToken,
  hashSessionToken,
  normalizePlayerNameKey,
} from "../utils/crypto.js";
import { generateRoomCode } from "../utils/room-code.js";

export interface Env {
  ASSETS: Fetcher;
  GAME_ROOM: DurableObjectNamespace<GameRoom>;
}

const LOBBY_TTL_MS = 2 * 60 * 60 * 1000;

type RoomMetaRow = {
  [key: string]: SqlStorageValue;
  id: number;
  room_code: string;
  status: string;
  host_player_id: string;
  max_players: number;
  revision: number;
  created_at: string;
  updated_at: string;
  expires_at: string;
};

type PlayerRow = {
  [key: string]: SqlStorageValue;
  player_id: string;
  seat_index: number;
  name: string;
  name_normalized: string;
  session_token_hash: string;
  is_host: number;
  joined_at: string;
};

const InternalCreateSchema = CreateRoomRequestSchema.extend({
  roomCode: z.string().min(6).max(6),
});

function jsonError(
  status: number,
  code: ApiErrorCode,
  message: string,
): Response {
  return Response.json({ error: { code, message } }, { status });
}

/**
 * Authoritative per-room Durable Object backed by embedded SQLite storage.
 */
export class GameRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      this.initSchema();
    });
  }

  private initSchema(): void {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_meta (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        room_code TEXT NOT NULL,
        status TEXT NOT NULL,
        host_player_id TEXT NOT NULL,
        max_players INTEGER NOT NULL,
        revision INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS players (
        player_id TEXT PRIMARY KEY,
        seat_index INTEGER NOT NULL,
        name TEXT NOT NULL,
        name_normalized TEXT NOT NULL UNIQUE,
        session_token_hash TEXT NOT NULL,
        is_host INTEGER NOT NULL,
        joined_at TEXT NOT NULL
      );
    `);
  }

  private getRoomMeta(): RoomMetaRow | null {
    const rows = this.ctx.storage.sql
      .exec<RoomMetaRow>(
        "SELECT id, room_code, status, host_player_id, max_players, revision, created_at, updated_at, expires_at FROM room_meta WHERE id = 1",
      )
      .toArray();
    const meta = rows[0] ?? null;
    if (!meta) {
      return null;
    }
    if (Date.parse(meta.expires_at) <= Date.now()) {
      this.ctx.storage.sql.exec("DELETE FROM players; DELETE FROM room_meta;");
      return null;
    }
    return meta;
  }

  private getPlayers(): RoomPlayerSummary[] {
    const rows = this.ctx.storage.sql
      .exec<PlayerRow>(
        "SELECT player_id, seat_index, name, name_normalized, session_token_hash, is_host, joined_at FROM players ORDER BY seat_index ASC",
      )
      .toArray();
    return rows.map((row) => ({
      playerId: row.player_id,
      seatIndex: row.seat_index,
      name: row.name,
      isHost: row.is_host === 1,
      joinedAt: row.joined_at,
    }));
  }

  private buildRoomInfo(meta: RoomMetaRow): RoomInfo {
    return {
      roomCode: meta.room_code,
      status: meta.status as RoomStatus,
      maxPlayers: meta.max_players,
      hostPlayerId: meta.host_player_id,
      players: this.getPlayers(),
      createdAt: meta.created_at,
    };
  }

  private async scheduleLobbyExpiration(nowMs: number): Promise<string> {
    const expiresMs = nowMs + LOBBY_TTL_MS;
    await this.ctx.storage.setAlarm(expiresMs);
    return new Date(expiresMs).toISOString();
  }

  override async alarm(): Promise<void> {
    const meta = this.getRoomMeta();
    if (!meta) {
      await this.ctx.storage.deleteAll();
      return;
    }
    const expiresMs = Date.parse(meta.expires_at);
    if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.ctx.storage.setAlarm(expiresMs);
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/internal/exists") {
      return Response.json({ exists: this.getRoomMeta() !== null });
    }

    if (request.method === "GET" && url.pathname === "/internal/info") {
      const meta = this.getRoomMeta();
      if (!meta) {
        return jsonError(
          404,
          "ROOM_NOT_FOUND",
          "No existe ninguna sala con ese código.",
        );
      }
      return Response.json(this.buildRoomInfo(meta));
    }

    if (request.method === "POST" && url.pathname === "/internal/create") {
      return this.handleCreate(request);
    }

    if (request.method === "POST" && url.pathname === "/internal/join") {
      return this.handleJoin(request);
    }

    if (request.method === "GET" && url.pathname === "/internal/session") {
      return this.handleSession(request);
    }

    return new Response("Not found", { status: 404 });
  }

  private async handleCreate(request: Request): Promise<Response> {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonError(400, "INVALID_REQUEST", "Cuerpo JSON inválido.");
    }

    const parsed = InternalCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonError(
        400,
        "INVALID_PLAYER_NAME",
        parsed.error.issues[0]?.message ?? "Datos de creación inválidos.",
      );
    }

    if (this.getRoomMeta() !== null) {
      return jsonError(
        409,
        "INVALID_REQUEST",
        "La sala ya existe. Inténtalo de nuevo.",
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresIso = new Date(nowMs + LOBBY_TTL_MS).toISOString();
    const playerId = crypto.randomUUID();
    const sessionToken = generateSessionToken();
    const tokenHash = await hashSessionToken(sessionToken);
    const normalizedName = normalizePlayerNameKey(parsed.data.playerName);
    const roomCode = parsed.data.roomCode;

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        `INSERT INTO room_meta (id, room_code, status, host_player_id, max_players, revision, created_at, updated_at, expires_at)
         VALUES (1, ?, 'LOBBY', ?, ?, 1, ?, ?, ?)`,
        roomCode,
        playerId,
        parsed.data.maxPlayers,
        nowIso,
        nowIso,
        expiresIso,
      );

      this.ctx.storage.sql.exec(
        `INSERT INTO players (player_id, seat_index, name, name_normalized, session_token_hash, is_host, joined_at)
         VALUES (?, 0, ?, ?, ?, 1, ?)`,
        playerId,
        parsed.data.playerName,
        normalizedName,
        tokenHash,
        nowIso,
      );
    });

    await this.scheduleLobbyExpiration(nowMs);

    const meta = this.getRoomMeta();
    if (!meta) {
      return jsonError(500, "INTERNAL_ERROR", "Error al inicializar la sala.");
    }

    const response: CreateRoomResponse = {
      room: this.buildRoomInfo(meta),
      session: {
        playerId,
        sessionToken,
        playerName: parsed.data.playerName,
        isHost: true,
      },
    };
    return Response.json(response, { status: 201 });
  }

  private async handleJoin(request: Request): Promise<Response> {
    const meta = this.getRoomMeta();
    if (!meta) {
      return jsonError(
        404,
        "ROOM_NOT_FOUND",
        "No existe ninguna sala con ese código.",
      );
    }

    if (meta.status !== "LOBBY") {
      return jsonError(
        409,
        "ROOM_FULL",
        "La partida ya ha comenzado y no admite nuevos jugadores.",
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonError(400, "INVALID_REQUEST", "Cuerpo JSON inválido.");
    }

    const parsed = JoinRoomRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonError(
        400,
        "INVALID_PLAYER_NAME",
        parsed.error.issues[0]?.message ?? "El nombre del jugador no es válido.",
      );
    }

    const existingPlayers = this.getPlayers();
    if (existingPlayers.length >= meta.max_players) {
      return jsonError(
        409,
        "ROOM_FULL",
        `La sala está completa (${meta.max_players}/${meta.max_players} jugadores).`,
      );
    }

    const normalizedName = normalizePlayerNameKey(parsed.data.playerName);
    const duplicate = this.ctx.storage.sql
      .exec<{ player_id: string }>(
        "SELECT player_id FROM players WHERE name_normalized = ?",
        normalizedName,
      )
      .toArray();

    if (duplicate.length > 0) {
      return jsonError(
        409,
        "DUPLICATE_PLAYER_NAME",
        "Ya hay otro jugador con ese nombre en la sala. Elige uno distinto.",
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresIso = new Date(nowMs + LOBBY_TTL_MS).toISOString();
    const playerId = crypto.randomUUID();
    const sessionToken = generateSessionToken();
    const tokenHash = await hashSessionToken(sessionToken);
    const nextSeat =
      existingPlayers.reduce(
        (maxSeat, p) => Math.max(maxSeat, p.seatIndex),
        -1,
      ) + 1;

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        `INSERT INTO players (player_id, seat_index, name, name_normalized, session_token_hash, is_host, joined_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)`,
        playerId,
        nextSeat,
        parsed.data.playerName,
        normalizedName,
        tokenHash,
        nowIso,
      );

      this.ctx.storage.sql.exec(
        "UPDATE room_meta SET revision = revision + 1, updated_at = ?, expires_at = ? WHERE id = 1",
        nowIso,
        expiresIso,
      );
    });

    await this.scheduleLobbyExpiration(nowMs);

    const updatedMeta = this.getRoomMeta();
    if (!updatedMeta) {
      return jsonError(500, "INTERNAL_ERROR", "Error al actualizar la sala.");
    }

    const response: JoinRoomResponse = {
      room: this.buildRoomInfo(updatedMeta),
      session: {
        playerId,
        sessionToken,
        playerName: parsed.data.playerName,
        isHost: false,
      },
    };
    return Response.json(response, { status: 201 });
  }

  private async handleSession(request: Request): Promise<Response> {
    const meta = this.getRoomMeta();
    if (!meta) {
      return jsonError(
        404,
        "ROOM_NOT_FOUND",
        "La sala ya no existe o ha caducado.",
      );
    }

    const token = request.headers.get("X-Session-Token")?.trim();
    if (!token) {
      return jsonError(
        401,
        "INVALID_SESSION",
        "Falta el token de sesión del jugador.",
      );
    }

    const tokenHash = await hashSessionToken(token);
    const rows = this.ctx.storage.sql
      .exec<PlayerRow>(
        "SELECT player_id, seat_index, name, name_normalized, session_token_hash, is_host, joined_at FROM players WHERE session_token_hash = ?",
        tokenHash,
      )
      .toArray();
    const player = rows[0];
    if (!player) {
      return jsonError(
        401,
        "INVALID_SESSION",
        "Tu sesión en esta sala no es válida o ha expirado.",
      );
    }

    const payload: SessionResponse = {
      room: this.buildRoomInfo(meta),
      session: {
        playerId: player.player_id,
        playerName: player.name,
        isHost: player.is_host === 1,
      },
    };
    return Response.json(payload, { status: 200 });
  }
}

export { generateRoomCode };
