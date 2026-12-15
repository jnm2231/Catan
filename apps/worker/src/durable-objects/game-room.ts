import {
  type GameAction,
  type GameState,
  type LegacyGameStateInput,
  applyGameAction,
  createInitialGameState,
  createPlayerProjector,
  createSeededRng,
  generateBoard,
  normalizeGameState,
  projectStateForPlayer,
} from "@catan/engine";
import { DurableObject } from "cloudflare:workers";
import {
  type ApiErrorCode,
  type BoardStateDto,
  ClientWsMessageSchema,
  CreateRoomRequestSchema,
  type CreateRoomResponse,
  DEFAULT_LOBBY_CONFIG,
  botGameMinimum,
  lobbyBotLimit,
  type GameActionDto,
  JoinRoomRequestSchema,
  type JoinRoomResponse,
  PROTOCOL_VERSION,
  PLAYER_COLORS,
  type PlayerColor,
  type PlayerViewDto,
  type RoomInfo,
  type RoomPlayerSummary,
  type RoomStatus,
  type ServerWsMessage,
  type SessionResponse,
  WS_CLOSE_CODES,
  type WsErrorCode,
} from "@catan/protocol";
import { z } from "zod";
import { observeBot } from "../bots/bot-board.js";
import { chooseBotActions } from "../bots/bot-policy.js";
import { nextBotWork } from "../bots/bot-scheduler.js";
import {
  createCryptoRng,
  generateSessionToken,
  hashSessionToken,
  normalizePlayerNameKey,
  rollCryptoDicePair,
} from "../utils/crypto.js";
import {
  computeExpiresAt,
  isExpiredIso,
  parseLobbyTtlMs,
} from "../utils/expiration.js";
import {
  mergeAndValidateLobbyConfig,
  parseStoredLobbyConfig,
  pickFirstFreeColor,
  selectNextHostId,
} from "../utils/lobby-rules.js";
import { acceptsRevision } from "../utils/action-revision.js";
import { logError, logInfo } from "../utils/logger.js";
import { generateRoomCode } from "../utils/room-code.js";

export interface Env {
  ASSETS: Fetcher;
  GAME_ROOM: DurableObjectNamespace<GameRoom>;
  APP_ENV?: string;
  LOBBY_TTL_MINUTES?: string;
}

interface SocketAttachment {
  playerId: string | null;
  authenticated: boolean;
  singleBoard?: boolean;
}

type RoomMetaRow = {
  [key: string]: SqlStorageValue;
  id: number;
  room_code: string;
  status: string;
  host_player_id: string;
  max_players: number;
  config_json: string;
  board_json: string | null;
  game_state_json: string | null;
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
  color: string;
  session_token_hash: string;
  is_host: number;
  is_ready: number;
  is_bot: number;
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

function sendWs(ws: WebSocket, message: ServerWsMessage, attachment?: SocketAttachment): void {
  try {
    // All snapshots remain self-contained. Older sockets, including hibernating
    // sessions, keep the original format until they opt in with a new HELLO.
    if ((message.type === "WELCOME" || message.type === "ROOM_SNAPSHOT") &&
        message.gameView && message.room.board &&
        (attachment ?? (ws.deserializeAttachment() as SocketAttachment | null))?.singleBoard) {
      ws.send(JSON.stringify({ ...message, room: { ...message.room, board: null } }));
      return;
    }
    ws.send(JSON.stringify(message));
  } catch {
    // Ignore sends to already-closing sockets
  }
}

function sendWsError(
  ws: WebSocket,
  code: WsErrorCode,
  message: string,
  fatal = false,
): void {
  sendWs(ws, { type: "ERROR", code, message, fatal });
}

function isPlayerColor(value: string): value is PlayerColor {
  return (PLAYER_COLORS as readonly string[]).includes(value);
}

/**
 * Authoritative per-room Durable Object backed by SQLite + WebSocket Hibernation.
 */
export class GameRoom extends DurableObject<Env> {
  private schemaReady = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
    this.ctx.blockConcurrencyWhile(async () => {
      this.ensureSchema();
    });
  }

  private ensureSchema(): void {
    if (this.schemaReady) {
      return;
    }
    this.initSchema();
    this.schemaReady = true;
  }

  private async clearAllStorage(): Promise<void> {
    this.schemaReady = false;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  private initSchema(): void {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_meta (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        room_code TEXT NOT NULL,
        status TEXT NOT NULL,
        host_player_id TEXT NOT NULL,
        max_players INTEGER NOT NULL,
        config_json TEXT NOT NULL DEFAULT '{}',
        board_json TEXT NULL,
        game_state_json TEXT NULL,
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
        color TEXT NOT NULL DEFAULT 'terracotta',
        session_token_hash TEXT NOT NULL,
        is_host INTEGER NOT NULL,
        is_ready INTEGER NOT NULL DEFAULT 0,
        is_bot INTEGER NOT NULL DEFAULT 0,
        joined_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS action_log (
        action_id TEXT PRIMARY KEY,
        revision INTEGER NOT NULL,
        player_id TEXT NOT NULL,
        action_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);

    this.ensureColumn("room_meta", "config_json", "TEXT NOT NULL DEFAULT '{}'");
    this.ensureColumn("room_meta", "board_json", "TEXT NULL");
    this.ensureColumn("room_meta", "game_state_json", "TEXT NULL");
    this.ensureColumn("players", "color", "TEXT NOT NULL DEFAULT 'terracotta'");
    this.ensureColumn("players", "is_ready", "INTEGER NOT NULL DEFAULT 0");
    this.ensureColumn("players", "is_bot", "INTEGER NOT NULL DEFAULT 0");
  }

  private ensureColumn(table: string, column: string, definition: string): void {
    const cols = this.ctx.storage.sql
      .exec<{ name: string }>(`PRAGMA table_info(${table})`)
      .toArray();
    if (!cols.some((c) => c.name === column)) {
      this.ctx.storage.sql.exec(
        `ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`,
      );
    }
  }

  private getLobbyTtlMs(): number {
    return parseLobbyTtlMs(this.env.LOBBY_TTL_MINUTES);
  }

  private getRoomMeta(includeExpired = false): RoomMetaRow | null {
    const rows = this.ctx.storage.sql
      .exec<RoomMetaRow>(
        "SELECT id, room_code, status, host_player_id, max_players, config_json, board_json, game_state_json, revision, created_at, updated_at, expires_at FROM room_meta WHERE id = 1",
      )
      .toArray();
    const meta = rows[0] ?? null;
    if (!meta) {
      return null;
    }
    if (!includeExpired && isExpiredIso(meta.expires_at, Date.now())) {
      this.ctx.storage.sql.exec("DELETE FROM players; DELETE FROM room_meta;");
      return null;
    }
    return meta;
  }

  private getPlayerRows(): PlayerRow[] {
    return this.ctx.storage.sql
      .exec<PlayerRow>(
        "SELECT player_id, seat_index, name, name_normalized, color, session_token_hash, is_host, is_ready, is_bot, joined_at FROM players ORDER BY seat_index ASC",
      )
      .toArray();
  }

  private getConnectedPlayerIds(excludeSocket?: WebSocket): Set<string> {
    const connected = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      if (excludeSocket && ws === excludeSocket) {
        continue;
      }
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.authenticated && att.playerId) {
        connected.add(att.playerId);
      }
    }
    return connected;
  }

  private buildRoomInfo(
    meta: RoomMetaRow,
    excludeSocket?: WebSocket,
  ): RoomInfo {
    const connectedIds = this.getConnectedPlayerIds(excludeSocket);
    const config = parseStoredLobbyConfig(meta.config_json, meta.max_players);
    const players: RoomPlayerSummary[] = this.getPlayerRows().map((row) => ({
      playerId: row.player_id,
      seatIndex: row.seat_index,
      name: row.name,
      color: isPlayerColor(row.color) ? row.color : PLAYER_COLORS[0],
      isHost: row.is_host === 1,
      isReady: row.is_ready === 1,
      isBot: row.is_bot === 1,
      connected: row.is_bot === 1 || connectedIds.has(row.player_id),
      joinedAt: row.joined_at,
    }));

    let parsedBoard: BoardStateDto | null = null;
    if (meta.board_json) {
      try {
        parsedBoard = JSON.parse(meta.board_json) as BoardStateDto;
      } catch {
        parsedBoard = null;
      }
    }

    return {
      roomCode: meta.room_code,
      status: meta.status as RoomStatus,
      maxPlayers: config.maxPlayers,
      hostPlayerId: meta.host_player_id,
      revision: meta.revision,
      config,
      botsEnabled: this.env.APP_ENV === "preview",
      players,
      board: parsedBoard,
      createdAt: meta.created_at,
    };
  }

  private parseGameState(meta: RoomMetaRow): GameState | null {
    if (!meta.game_state_json) {
      return null;
    }
    try {
      const parsed = JSON.parse(meta.game_state_json) as LegacyGameStateInput;
      const config = parseStoredLobbyConfig(meta.config_json, meta.max_players);
      return normalizeGameState(parsed, config.victoryPointsToWin);
    } catch {
      return null;
    }
  }

  private canUsePreviewTools(isHost: boolean): boolean {
    return this.env.APP_ENV === "preview" && isHost;
  }

  private buildProjectedView(
    gameState: GameState | null,
    playerId: string,
    isHost: boolean,
    project = gameState && createPlayerProjector(gameState),
  ): PlayerViewDto | null {
    if (!gameState || !project) {
      return null;
    }
    const enabled = this.canUsePreviewTools(isHost);
    const view = project(playerId, enabled) as unknown as PlayerViewDto;
    return enabled
      ? { ...view, previewTools: { freeBuild: gameState.previewFreeBuildPlayerId === playerId } }
      : view;
  }

  private broadcastRoomSnapshot({ welcomed, departed, accepted }: {
    welcomed?: WebSocket;
    departed?: WebSocket;
    accepted?: { playerId: string; actionId: string };
  } = {}): void {
    const meta = this.getRoomMeta();
    if (!meta) {
      return;
    }
    // HELLO already has a WELCOME. Other seats must still see that player online.
    const excludeSocket = welcomed ?? departed;
    const room = this.buildRoomInfo(meta, departed);
    const gameState = this.parseGameState(meta);
    const project = gameState && createPlayerProjector(gameState);

    for (const ws of this.ctx.getWebSockets()) {
      if (excludeSocket && ws === excludeSocket) {
        continue;
      }
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.authenticated && att.playerId) {
        const message: ServerWsMessage = {
          type: "ROOM_SNAPSHOT",
          ...(accepted?.playerId === att.playerId ? { acceptedActionId: accepted.actionId } : {}),
          revision: room.revision,
          room,
          gameView: this.buildProjectedView(gameState, att.playerId, room.hostPlayerId === att.playerId, project),
        };
        sendWs(ws, message, att);
      }
    }
  }

  private closePlayerSockets(
    playerId: string,
    code: number,
    reason: string,
    notifyKicked = false,
  ): void {
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.playerId === playerId) {
        ws.serializeAttachment({ playerId: null, authenticated: false } satisfies SocketAttachment);
        if (notifyKicked) {
          sendWs(ws, { type: "KICKED", reason });
        }
        try {
          ws.close(code, reason);
        } catch {
          // Ignore already closed
        }
      }
    }
  }

  private getBotIds(): string[] {
    return this.ctx.storage.sql
      .exec<{ player_id: string }>("SELECT player_id FROM players WHERE is_bot = 1 ORDER BY seat_index")
      .toArray().map((row) => row.player_id);
  }

  private pendingBot(meta: RoomMetaRow) {
    if (this.env.APP_ENV !== "preview" || meta.status !== "PLAYING" || !this.getConnectedPlayerIds().size) {
      return undefined;
    }
    const ids = this.getBotIds();
    if (!ids.length) return undefined;
    const state = this.parseGameState(meta);
    if (!state) return undefined;
    const { botPace } = parseStoredLobbyConfig(meta.config_json, meta.max_players);
    const work = nextBotWork(state, ids, Date.parse(meta.updated_at), botPace);
    return work ? { state, work } : undefined;
  }

  private async scheduleRoomAlarm(): Promise<void> {
    const meta = this.getRoomMeta();
    if (!meta) return;
    const pending = this.pendingBot(meta);
    const expires = Date.parse(meta.expires_at);
    const due = pending ? Math.min(expires, Math.max(Date.now() + 1, pending.work.earliestAt)) : expires;
    await this.ctx.storage.setAlarm(due);
  }

  override async alarm(): Promise<void> {
    this.ensureSchema();
    const meta = this.getRoomMeta(true);
    if (!meta || isExpiredIso(meta.expires_at, Date.now())) {
      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.close(WS_CLOSE_CODES.NORMAL_LEAVE, "Sala caducada por inactividad");
        } catch {
          // Ignore already closed sockets.
        }
      }
      if (meta) logInfo("room_expired_deleted", { roomCode: meta.room_code });
      await this.clearAllStorage();
      return;
    }

    const pending = this.pendingBot(meta);
    if (!pending || pending.work.earliestAt > Date.now()) {
      await this.scheduleRoomAlarm();
      return;
    }
    const { state, work } = pending;

    // The alarm reads the latest revision and applies at most one action without
    // an intervening await. A retry computes its next intent from the saved state.
    const observation = observeBot(projectStateForPlayer(state, work.playerId));
    const rng = createSeededRng(`bot:${meta.room_code}:${state.revision}:${work.playerId}`);
    const actionId = `bot:${state.revision}:${work.playerId}`;
    const candidates = chooseBotActions(observation, () => rng.next());
    for (const action of candidates) {
      if (this.applyAndStoreGameAction(meta, state, work.playerId, actionId, action, false, true) === null) {
        await this.scheduleRoomAlarm();
        this.broadcastRoomSnapshot();
        return;
      }
    }
    // An unsupported or damaged mandatory state must not create a hot alarm loop.
    logError("bot_no_legal_intent", { roomCode: meta.room_code, phase: state.phase, revision: state.revision });
    await this.ctx.storage.setAlarm(Date.parse(meta.expires_at));
  }

  override async fetch(request: Request): Promise<Response> {
    try {
      this.ensureSchema();
      const url = new URL(request.url);

      if (request.method === "GET" && url.pathname === "/internal/ws") {
        return this.handleWebSocketUpgrade(request);
      }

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
        return await this.handleCreate(request);
      }

      if (request.method === "POST" && url.pathname === "/internal/join") {
        return await this.handleJoin(request);
      }

      if (request.method === "GET" && url.pathname === "/internal/session") {
        return await this.handleSession(request);
      }

      return new Response("Not found", { status: 404 });
    } catch (err) {
      logError("game_room_fetch_error", {
        message: err instanceof Error ? err.message : "unknown_error",
      });
      return jsonError(
        500,
        "INTERNAL_ERROR",
        "Error interno en el servidor de la sala.",
      );
    }
  }

  private handleWebSocketUpgrade(request: Request): Response {
    const upgradeHeader = request.headers.get("Upgrade");
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== "websocket") {
      return new Response("Expected Upgrade: websocket", { status: 426 });
    }

    const meta = this.getRoomMeta();
    if (!meta) {
      return jsonError(
        404,
        "ROOM_NOT_FOUND",
        "No existe ninguna sala con ese código.",
      );
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({
      playerId: null,
      authenticated: false,
    } satisfies SocketAttachment);

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  override async webSocketMessage(
    ws: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    try {
      this.ensureSchema();
      if (typeof message !== "string") {
        sendWsError(ws, "INVALID_MESSAGE", "Solo se admiten mensajes de texto JSON.");
        return;
      }

      if (message.length > 4096) {
        sendWsError(ws, "INVALID_MESSAGE", "Mensaje demasiado largo.");
        return;
      }

      let raw: unknown;
      try {
        raw = JSON.parse(message);
      } catch {
        sendWsError(ws, "INVALID_MESSAGE", "Mensaje JSON mal formado.");
        return;
      }

      const parsed = ClientWsMessageSchema.safeParse(raw);
      if (!parsed.success) {
        sendWsError(
          ws,
          "INVALID_MESSAGE",
          parsed.error.issues[0]?.message ?? "Mensaje no válido.",
        );
        return;
      }

      const msg = parsed.data;

      if (msg.type === "HELLO") {
        await this.handleWsHello(ws, msg.protocolVersion, msg.sessionToken, msg.singleBoard);
        return;
      }

      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (!att?.authenticated || !att.playerId) {
        sendWsError(
          ws,
          "UNAUTHORIZED",
          "Debes autenticarte con HELLO antes de enviar acciones.",
          true,
        );
        ws.close(WS_CLOSE_CODES.INVALID_SESSION, "No autenticado");
        return;
      }

      const meta = this.getRoomMeta();
      if (!meta) {
        sendWsError(ws, "ROOM_NOT_FOUND", "La sala ya no existe.", true);
        ws.close(WS_CLOSE_CODES.NORMAL_LEAVE, "Sala inexistente");
        return;
      }

      const players = this.getPlayerRows();
      const actor = players.find((p) => p.player_id === att.playerId);
      if (!actor) {
        sendWs(ws, {
          type: "KICKED",
          reason: "Ya no perteneces a esta sala.",
        });
        ws.close(WS_CLOSE_CODES.KICKED, "No perteneces a la sala");
        return;
      }

      // A seat in an active or completed game must still have a valid session.
      if (meta.status !== "LOBBY" && msg.type !== "GAME_ACTION" && msg.type !== "LOBBY_RETURN_TO_LOBBY") {
        sendWsError(ws, "UNAUTHORIZED", "Vuelve a la sala de espera para cambiar los participantes o las reglas.");
        return;
      }

      switch (msg.type) {
        case "LOBBY_SELECT_COLOR":
          await this.handleWsSelectColor(ws, meta, players, actor, msg.color);
          break;
        case "LOBBY_TOGGLE_READY":
          await this.handleWsToggleReady(meta, actor, msg.ready);
          break;
        case "LOBBY_UPDATE_CONFIG":
          await this.handleWsUpdateConfig(ws, meta, players, actor, msg.config);
          break;
        case "LOBBY_SET_BOTS":
          await this.handleWsSetBots(ws, meta, players, actor, msg.count);
          break;
        case "LOBBY_KICK_PLAYER":
          await this.handleWsKickPlayer(ws, players, actor, msg.targetPlayerId);
          break;
        case "LOBBY_TRANSFER_HOST":
          await this.handleWsTransferHost(ws, players, actor, msg.targetPlayerId);
          break;
        case "LOBBY_START_GAME":
          await this.handleWsStartGame(ws, meta, players, actor);
          break;
        case "LOBBY_RETURN_TO_LOBBY":
          await this.handleWsReturnToLobby(ws, meta, actor);
          break;
        case "GAME_ACTION":
          await this.handleWsGameAction(
            ws,
            meta,
            actor,
            msg.actionId,
            msg.expectedRevision,
            msg.action,
          );
          break;
        case "LOBBY_LEAVE":
          await this.handleWsLeave(ws, players, actor);
          break;
      }
    } catch (err) {
      logError("ws_message_error", {
        message: err instanceof Error ? err.message : "unknown_ws_error",
      });
      sendWsError(
        ws,
        "INVALID_MESSAGE",
        "Error interno al procesar la acción en la sala.",
      );
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    this.ensureSchema();
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (att?.authenticated && att.playerId && this.getRoomMeta()) {
      this.broadcastRoomSnapshot({ departed: ws });
    }
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.ensureSchema();
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (att?.authenticated && att.playerId && this.getRoomMeta()) {
      this.broadcastRoomSnapshot({ departed: ws });
    }
  }

  private async handleWsHello(
    ws: WebSocket,
    protocolVersion: number,
    sessionToken: string,
    singleBoard = false,
  ): Promise<void> {
    if (protocolVersion !== PROTOCOL_VERSION) {
      sendWsError(
        ws,
        "PROTOCOL_MISMATCH",
        `Versión de protocolo incompatible (esperada v${PROTOCOL_VERSION}).`,
        true,
      );
      ws.close(WS_CLOSE_CODES.INVALID_SESSION, "Protocolo incompatible");
      return;
    }


    const tokenHash = await hashSessionToken(sessionToken);
    const meta = this.getRoomMeta();
    if (!meta) {
      sendWsError(ws, "ROOM_NOT_FOUND", "La sala ya no existe.", true);
      ws.close(WS_CLOSE_CODES.NORMAL_LEAVE, "Sala inexistente");
      return;
    }
    const rows = this.ctx.storage.sql
      .exec<PlayerRow>(
        "SELECT player_id, seat_index, name, name_normalized, color, session_token_hash, is_host, is_ready, is_bot, joined_at FROM players WHERE is_bot = 0 AND session_token_hash = ?",
        tokenHash,
      )
      .toArray();
    const player = rows[0];
    if (!player) {
      sendWsError(
        ws,
        "INVALID_SESSION",
        "Tu sesión en esta sala no es válida o ha expirado.",
        true,
      );
      ws.close(WS_CLOSE_CODES.INVALID_SESSION, "Sesión inválida");
      return;
    }

    for (const existing of this.ctx.getWebSockets()) {
      if (existing === ws) {
        continue;
      }
      const existingAtt = existing.deserializeAttachment() as SocketAttachment | null;
      if (existingAtt?.playerId === player.player_id) {
        existing.serializeAttachment({
          playerId: null,
          authenticated: false,
        } satisfies SocketAttachment);
        try {
          existing.close(
            WS_CLOSE_CODES.REPLACED_CONNECTION,
            "Sesión reemplazada por otra conexión",
          );
        } catch {
          // Ignore
        }
      }
    }

    ws.serializeAttachment({
      playerId: player.player_id,
      authenticated: true,
      singleBoard,
    } satisfies SocketAttachment);

    const room = this.buildRoomInfo(meta);
    const gameState = this.parseGameState(meta);
    sendWs(ws, {
      type: "WELCOME",
      playerId: player.player_id,
      roomCode: meta.room_code,
      revision: room.revision,
      room,
      gameView: this.buildProjectedView(gameState, player.player_id, player.is_host === 1),
    });
    this.broadcastRoomSnapshot({ welcomed: ws });
    if (this.env.APP_ENV === "preview" && meta.status === "PLAYING") {
      await this.scheduleRoomAlarm();
    }
  }

  private async handleWsSelectColor(
    ws: WebSocket,
    meta: RoomMetaRow,
    players: PlayerRow[],
    actor: PlayerRow,
    color: PlayerColor,
  ): Promise<void> {
    if (meta.status !== "LOBBY") {
      sendWsError(
        ws,
        "UNAUTHORIZED",
        "No puedes cambiar de color una vez iniciada la partida.",
      );
      return;
    }

    const holder = players.find(
      (p) => p.color === color && p.player_id !== actor.player_id,
    );
    if (holder) {
      sendWsError(
        ws,
        "COLOR_TAKEN",
        `El color elegido ya lo está usando ${holder.name}.`,
      );
      return;
    }

    if (actor.color === color) {
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { expiresIso } = computeExpiresAt(nowMs, this.getLobbyTtlMs());

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        "UPDATE players SET color = ? WHERE player_id = ?",
        color,
        actor.player_id,
      );
      this.ctx.storage.sql.exec(
        "UPDATE room_meta SET revision = revision + 1, updated_at = ?, expires_at = ? WHERE id = 1",
        nowIso,
        expiresIso,
      );
    });

    await this.scheduleRoomAlarm();
    this.broadcastRoomSnapshot();
  }

  private async handleWsToggleReady(
    meta: RoomMetaRow,
    actor: PlayerRow,
    ready: boolean,
  ): Promise<void> {
    if (meta.status !== "LOBBY") {
      return;
    }
    const nextReady = ready ? 1 : 0;
    if (actor.is_ready === nextReady) {
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { expiresIso } = computeExpiresAt(nowMs, this.getLobbyTtlMs());

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        "UPDATE players SET is_ready = ? WHERE player_id = ?",
        nextReady,
        actor.player_id,
      );
      this.ctx.storage.sql.exec(
        "UPDATE room_meta SET revision = revision + 1, updated_at = ?, expires_at = ? WHERE id = 1",
        nowIso,
        expiresIso,
      );
    });

    await this.scheduleRoomAlarm();
    this.broadcastRoomSnapshot();
  }

  private async handleWsUpdateConfig(
    ws: WebSocket,
    meta: RoomMetaRow,
    players: PlayerRow[],
    actor: PlayerRow,
    patch: Parameters<typeof mergeAndValidateLobbyConfig>[1],
  ): Promise<void> {
    if (actor.is_host !== 1) {
      sendWsError(
        ws,
        "UNAUTHORIZED",
        "Solo el anfitrión puede modificar la configuración de la sala.",
      );
      return;
    }
    if (meta.status !== "LOBBY") {
      sendWsError(
        ws,
        "UNAUTHORIZED",
        "La configuración queda fijada al iniciar la partida.",
      );
      return;
    }

    const currentConfig = parseStoredLobbyConfig(
      meta.config_json,
      meta.max_players,
    );
    const result = mergeAndValidateLobbyConfig(
      currentConfig,
      patch,
      players.length,
    );
    if (!result.ok) {
      sendWsError(ws, "INVALID_CONFIG", result.message);
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { expiresIso } = computeExpiresAt(nowMs, this.getLobbyTtlMs());

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        "UPDATE room_meta SET max_players = ?, config_json = ?, revision = revision + 1, updated_at = ?, expires_at = ? WHERE id = 1",
        result.config.maxPlayers,
        JSON.stringify(result.config),
        nowIso,
        expiresIso,
      );
    });

    await this.scheduleRoomAlarm();
    this.broadcastRoomSnapshot();
  }

  private async handleWsSetBots(
    ws: WebSocket,
    meta: RoomMetaRow,
    players: PlayerRow[],
    actor: PlayerRow,
    count: number,
  ): Promise<void> {
    if (this.env.APP_ENV !== "preview" || meta.status !== "LOBBY" || actor.is_host !== 1) {
      sendWsError(ws, "UNAUTHORIZED", "Solo el anfitrión puede ajustar los bots en el lobby experimental.");
      return;
    }
    const bots = players.filter((p) => p.is_bot === 1);
    const limit = lobbyBotLimit(meta.max_players, players.length - bots.length);
    if (count > limit) {
      sendWsError(ws, "INVALID_CONFIG", `La sala admite hasta ${limit} bots con sus jugadores actuales.`);
      return;
    }
    if (count === bots.length) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { expiresIso } = computeExpiresAt(nowMs, this.getLobbyTtlMs());
    const names = new Set(players.map((p) => p.name_normalized));
    const colors = players.map((p) => p.color).filter(isPlayerColor);
    let seat = players.reduce((last, p) => Math.max(last, p.seat_index), -1) + 1;
    let ordinal = 1;

    this.ctx.storage.transactionSync(() => {
      for (const bot of bots.slice(count)) {
        this.ctx.storage.sql.exec("DELETE FROM players WHERE player_id = ?", bot.player_id);
      }
      for (let index = bots.length; index < count; index += 1) {
        let name: string;
        let key: string;
        do {
          name = `Bot ${ordinal++}`;
          key = normalizePlayerNameKey(name);
        } while (names.has(key));
        names.add(key);
        const color = pickFirstFreeColor(colors);
        colors.push(color);
        this.ctx.storage.sql.exec(
          "INSERT INTO players (player_id, seat_index, name, name_normalized, color, session_token_hash, is_host, is_ready, is_bot, joined_at) VALUES (?, ?, ?, ?, ?, '', 0, 1, 1, ?)",
          crypto.randomUUID(), seat++, name, key, color, nowIso,
        );
      }
      this.ctx.storage.sql.exec(
        "UPDATE room_meta SET revision = revision + 1, updated_at = ?, expires_at = ? WHERE id = 1",
        nowIso, expiresIso,
      );
    });
    await this.scheduleRoomAlarm();
    this.broadcastRoomSnapshot();
  }

  private async handleWsKickPlayer(
    ws: WebSocket,
    players: PlayerRow[],
    actor: PlayerRow,
    targetPlayerId: string,
  ): Promise<void> {
    if (actor.is_host !== 1) {
      sendWsError(
        ws,
        "UNAUTHORIZED",
        "Solo el anfitrión puede expulsar jugadores.",
      );
      return;
    }
    if (targetPlayerId === actor.player_id) {
      sendWsError(
        ws,
        "INVALID_MESSAGE",
        "No puedes expulsarte a ti mismo. Usa «Abandonar sala».",
      );
      return;
    }

    const target = players.find((p) => p.player_id === targetPlayerId);
    if (!target) {
      sendWsError(
        ws,
        "PLAYER_NOT_FOUND",
        "El jugador seleccionado ya no está en la sala.",
      );
      return;
    }

    if (target.is_bot === 1) {
      sendWsError(ws, "UNAUTHORIZED", "Cambia la cantidad de bots desde el selector del lobby.");
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { expiresIso } = computeExpiresAt(nowMs, this.getLobbyTtlMs());

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        "DELETE FROM players WHERE player_id = ?",
        targetPlayerId,
      );
      this.ctx.storage.sql.exec(
        "UPDATE room_meta SET revision = revision + 1, updated_at = ?, expires_at = ? WHERE id = 1",
        nowIso,
        expiresIso,
      );
    });

    this.closePlayerSockets(
      targetPlayerId,
      WS_CLOSE_CODES.KICKED,
      "Has sido expulsado de la sala por el anfitrión.",
      true,
    );
    await this.scheduleRoomAlarm();
    this.broadcastRoomSnapshot();
  }

  private async handleWsTransferHost(
    ws: WebSocket,
    players: PlayerRow[],
    actor: PlayerRow,
    targetPlayerId: string,
  ): Promise<void> {
    if (actor.is_host !== 1) {
      sendWsError(
        ws,
        "UNAUTHORIZED",
        "Solo el anfitrión puede transferir su rol.",
      );
      return;
    }
    if (targetPlayerId === actor.player_id) {
      return;
    }
    const target = players.find((p) => p.player_id === targetPlayerId);
    if (!target) {
      sendWsError(
        ws,
        "PLAYER_NOT_FOUND",
        "El jugador seleccionado ya no está en la sala.",
      );
      return;
    }

    if (target.is_bot === 1) {
      sendWsError(ws, "UNAUTHORIZED", "Un bot no puede ser anfitrión.");
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { expiresIso } = computeExpiresAt(nowMs, this.getLobbyTtlMs());

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        "UPDATE players SET is_host = CASE WHEN player_id = ? THEN 1 ELSE 0 END",
        targetPlayerId,
      );
      this.ctx.storage.sql.exec(
        "UPDATE room_meta SET host_player_id = ?, revision = revision + 1, updated_at = ?, expires_at = ? WHERE id = 1",
        targetPlayerId,
        nowIso,
        expiresIso,
      );
    });

    await this.scheduleRoomAlarm();
    this.broadcastRoomSnapshot();
  }

  private async handleWsStartGame(
    ws: WebSocket,
    meta: RoomMetaRow,
    players: PlayerRow[],
    actor: PlayerRow,
  ): Promise<void> {
    if (actor.is_host !== 1) {
      sendWsError(
        ws,
        "UNAUTHORIZED",
        "Solo el anfitrión puede iniciar la partida.",
      );
      return;
    }
    if (meta.status !== "LOBBY") {
      return;
    }

    const config = parseStoredLobbyConfig(meta.config_json, meta.max_players);
    const hasBots = players.some((player) => player.is_bot === 1);
    const minimum = botGameMinimum(config.maxPlayers);
    if (hasBots && (this.env.APP_ENV !== "preview" || players.length < minimum)) {
      sendWsError(ws, "INVALID_CONFIG", `Este tablero necesita al menos ${minimum} jugadores para iniciar con bots.`);
      return;
    }
    const seed =
      config.seed.trim() || `${meta.room_code}-${generateRoomCode()}`;
    const layoutId =
      config.maxPlayers >= 5 ? "extended_5_6" : "standard_3_4";
    const board = generateBoard({
      layoutId,
      mode: config.boardGenerationMode,
      horizons: config.enabledModules.includes("horizons") ? { islands: config.islands, extent: config.extent } : undefined,
      seed,
    });

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { expiresIso } = computeExpiresAt(nowMs, this.getLobbyTtlMs());

    const initialGameState = createInitialGameState({
      board,
      players: players.map((p) => ({
        playerId: p.player_id,
        name: p.name,
        color: isPlayerColor(p.color) ? p.color : PLAYER_COLORS[0],
        seatIndex: p.seat_index,
      })),
      randomTurnOrder: config.randomTurnOrder,
      seed,
      devCardRng: createCryptoRng(),
      nowIso,
      victoryPointsToWin: config.victoryPointsToWin,
      friendlyRobber: config.friendlyRobber,
    });
    const nextRevision = meta.revision + 1;
    const syncedGameState: GameState = {
      ...initialGameState,
      revision: nextRevision,
      events: initialGameState.events.map((event) => ({ ...event, revision: nextRevision })),
    };

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec("DELETE FROM action_log");
      this.ctx.storage.sql.exec(
        "UPDATE room_meta SET status = 'PLAYING', board_json = ?, game_state_json = ?, revision = ?, updated_at = ?, expires_at = ? WHERE id = 1",
        JSON.stringify(board),
        JSON.stringify(syncedGameState),
        nextRevision,
        nowIso,
        expiresIso,
      );
    });

    logInfo("board_generated", {
      roomCode: meta.room_code,
      layoutId,
      mode: config.boardGenerationMode,
      seed,
    });

    await this.scheduleRoomAlarm();
    this.broadcastRoomSnapshot();
  }

  private async handleWsReturnToLobby(
    ws: WebSocket,
    meta: RoomMetaRow,
    actor: PlayerRow,
  ): Promise<void> {
    if (actor.is_host !== 1) {
      sendWsError(
        ws,
        "UNAUTHORIZED",
        "Solo el anfitrión puede volver al lobby.",
      );
      return;
    }
    if (meta.status === "LOBBY") {
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { expiresIso } = computeExpiresAt(nowMs, this.getLobbyTtlMs());

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec("DELETE FROM action_log");
      this.ctx.storage.sql.exec(
        "UPDATE room_meta SET status = 'LOBBY', board_json = NULL, game_state_json = NULL, revision = revision + 1, updated_at = ?, expires_at = ? WHERE id = 1",
        nowIso,
        expiresIso,
      );
    });

    await this.scheduleRoomAlarm();
    this.broadcastRoomSnapshot();
  }

  private async handleWsGameAction(
    ws: WebSocket,
    meta: RoomMetaRow,
    actor: PlayerRow,
    actionId: string,
    expectedRevision: number,
    actionDto: GameActionDto,
  ): Promise<void> {
    if (actionId.startsWith("bot:")) {
      sendWs(ws, {
        type: "ACTION_REJECTED",
        actionId,
        code: "INVALID_MESSAGE",
        message: "Identificador reservado.",
        currentRevision: meta.revision,
      });
      return;
    }
    const existingAction = this.ctx.storage.sql
      .exec<{ player_id: string; action_json: string }>(
        "SELECT player_id, action_json FROM action_log WHERE action_id = ?",
        actionId,
      )
      .toArray();
    const previous = existingAction[0];
    if (previous) {
      if (previous.player_id !== actor.player_id || previous.action_json !== JSON.stringify(actionDto)) {
        sendWs(ws, {
          type: "ACTION_REJECTED", actionId, code: "INVALID_MESSAGE",
          message: "El identificador ya se usó en otra acción.", currentRevision: meta.revision,
        });
        return;
      }
      const room = this.buildRoomInfo(meta);
      const gameState = this.parseGameState(meta);
      sendWs(ws, {
        type: "ROOM_SNAPSHOT",
        acceptedActionId: actionId,
        revision: room.revision,
        room,
        gameView: this.buildProjectedView(gameState, actor.player_id, actor.is_host === 1),
      });
      return;
    }

    const currentState = this.parseGameState(meta);
    if (meta.status !== "PLAYING" || !currentState) {
      sendWs(ws, {
        type: "ACTION_REJECTED",
        actionId,
        code: "ILLEGAL_ACTION",
        message:
          meta.status === "FINISHED"
            ? "La partida ya ha finalizado."
            : "La partida no está en curso.",
        currentRevision: meta.revision,
      });
      return;
    }

    if (!acceptsRevision(currentState, actor.player_id, expectedRevision, actionDto)) {
      sendWs(ws, {
        type: "ACTION_REJECTED", actionId, code: "STALE_REVISION",
        message: "La partida ha cambiado. Revisa la mesa y vuelve a elegir.",
        currentRevision: meta.revision,
      });
      sendWs(ws, {
        type: "ROOM_SNAPSHOT", revision: meta.revision, room: this.buildRoomInfo(meta),
        gameView: this.buildProjectedView(currentState, actor.player_id, actor.is_host === 1),
      });
      return;
    }

    const rejection = this.applyAndStoreGameAction(
      meta, currentState, actor.player_id, actionId, actionDto as GameAction,
      this.canUsePreviewTools(actor.is_host === 1), false,
    );
    if (rejection !== null) {
      sendWs(ws, {
        type: "ACTION_REJECTED",
        actionId,
        code: "ILLEGAL_ACTION",
        message: rejection,
        currentRevision: meta.revision,
      });
      return;
    }

    await this.scheduleRoomAlarm();
    this.broadcastRoomSnapshot({ accepted: { playerId: actor.player_id, actionId } });
  }

  private applyAndStoreGameAction(
    meta: RoomMetaRow,
    currentState: GameState,
    playerId: string,
    actionId: string,
    action: GameAction,
    previewTools: boolean,
    bot: boolean,
  ): string | null {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const actionOptions =
      action.type === "ROLL_DICE"
        ? { diceRoll: rollCryptoDicePair() }
        : action.type === "STEAL_RESOURCE"
          ? { rng: createCryptoRng() }
          : undefined;
    const result = applyGameAction(
      currentState,
      playerId,
      action,
      nowIso,
      { ...actionOptions, previewTools: previewTools },
    );

    if (!result.ok) return result.message;

    const nextRevision = meta.revision + 1;
    const syncedNextState: GameState = {
      ...result.state,
      revision: nextRevision,
    };
    const nextRoomStatus: RoomStatus =
      syncedNextState.phase === "FINISHED" ? "FINISHED" : "PLAYING";
    const expiresIso = bot ? meta.expires_at : computeExpiresAt(nowMs, this.getLobbyTtlMs()).expiresIso;

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        "UPDATE room_meta SET status = ?, game_state_json = ?, revision = ?, updated_at = ?, expires_at = ? WHERE id = 1",
        nextRoomStatus,
        JSON.stringify(syncedNextState),
        nextRevision,
        nowIso,
        expiresIso,
      );
      this.ctx.storage.sql.exec(
        "INSERT INTO action_log (action_id, revision, player_id, action_json, created_at) VALUES (?, ?, ?, ?, ?)",
        actionId,
        nextRevision,
        playerId,
        JSON.stringify(action),
        nowIso,
      );
    });

    return null;
  }

  private async handleWsLeave(
    ws: WebSocket,
    players: PlayerRow[],
    actor: PlayerRow,
  ): Promise<void> {
    const connectedIds = this.getConnectedPlayerIds(ws);
    const humans = players.filter((player) => player.is_bot === 0);
    const nextHostId =
      actor.is_host === 1
        ? selectNextHostId(
            humans.map((p) => ({
              playerId: p.player_id,
              seatIndex: p.seat_index,
              connected: connectedIds.has(p.player_id),
            })),
            actor.player_id,
          )
        : null;

    const remainingCount = humans.length - 1;
    ws.serializeAttachment({
      playerId: null,
      authenticated: false,
    } satisfies SocketAttachment);

    if (remainingCount <= 0) {
      try {
        ws.close(WS_CLOSE_CODES.NORMAL_LEAVE, "Has abandonado la sala");
      } catch {
        // Ignore
      }
      await this.clearAllStorage();
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { expiresIso } = computeExpiresAt(nowMs, this.getLobbyTtlMs());

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        "DELETE FROM players WHERE player_id = ?",
        actor.player_id,
      );
      if (nextHostId) {
        this.ctx.storage.sql.exec(
          "UPDATE players SET is_host = CASE WHEN player_id = ? THEN 1 ELSE 0 END",
          nextHostId,
        );
        this.ctx.storage.sql.exec(
          "UPDATE room_meta SET host_player_id = ?, revision = revision + 1, updated_at = ?, expires_at = ? WHERE id = 1",
          nextHostId,
          nowIso,
          expiresIso,
        );
      } else {
        this.ctx.storage.sql.exec(
          "UPDATE room_meta SET revision = revision + 1, updated_at = ?, expires_at = ? WHERE id = 1",
          nowIso,
          expiresIso,
        );
      }
    });

    try {
      ws.close(WS_CLOSE_CODES.NORMAL_LEAVE, "Has abandonado la sala");
    } catch {
      // Ignore
    }

    await this.scheduleRoomAlarm();
    this.broadcastRoomSnapshot({ departed: ws });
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
    const { expiresIso } = computeExpiresAt(nowMs, this.getLobbyTtlMs());
    const playerId = crypto.randomUUID();
    const sessionToken = generateSessionToken();
    const tokenHash = await hashSessionToken(sessionToken);
    const normalizedName = normalizePlayerNameKey(parsed.data.playerName);
    const roomCode = parsed.data.roomCode;
    const initialConfig = {
      ...DEFAULT_LOBBY_CONFIG,
      ...(parsed.data.horizons ? { enabledModules:["base","horizons"], victoryPointsToWin:14 } : {}),
      maxPlayers: parsed.data.maxPlayers,
    };
    const initialColor = PLAYER_COLORS[0];

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        `INSERT INTO room_meta (id, room_code, status, host_player_id, max_players, config_json, revision, created_at, updated_at, expires_at)
         VALUES (1, ?, 'LOBBY', ?, ?, ?, 1, ?, ?, ?)`,
        roomCode,
        playerId,
        parsed.data.maxPlayers,
        JSON.stringify(initialConfig),
        nowIso,
        nowIso,
        expiresIso,
      );

      this.ctx.storage.sql.exec(
        `INSERT INTO players (player_id, seat_index, name, name_normalized, color, session_token_hash, is_host, is_ready, joined_at)
         VALUES (?, 0, ?, ?, ?, ?, 1, 0, ?)`,
        playerId,
        parsed.data.playerName,
        normalizedName,
        initialColor,
        tokenHash,
        nowIso,
      );
    });

    await this.scheduleRoomAlarm();
    logInfo("room_created", {
      roomCode,
      maxPlayers: parsed.data.maxPlayers,
    });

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

    const playerId = crypto.randomUUID();
    const sessionToken = generateSessionToken();
    const tokenHash = await hashSessionToken(sessionToken);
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

    const existingPlayers = this.getPlayerRows();
    if (existingPlayers.length >= meta.max_players) {
      return jsonError(
        409,
        "ROOM_FULL",
        `La sala está completa (${meta.max_players}/${meta.max_players} jugadores).`,
      );
    }

    const normalizedName = normalizePlayerNameKey(parsed.data.playerName);
    if (existingPlayers.some((p) => p.name_normalized === normalizedName)) {
      return jsonError(
        409,
        "DUPLICATE_PLAYER_NAME",
        "Ya hay otro jugador con ese nombre en la sala. Elige uno distinto.",
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { expiresIso } = computeExpiresAt(nowMs, this.getLobbyTtlMs());
    const nextSeat =
      existingPlayers.reduce(
        (maxSeat, p) => Math.max(maxSeat, p.seat_index),
        -1,
      ) + 1;

    const usedColors = existingPlayers
      .map((p) => p.color)
      .filter(isPlayerColor);
    const assignedColor = pickFirstFreeColor(usedColors);

    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        `INSERT INTO players (player_id, seat_index, name, name_normalized, color, session_token_hash, is_host, is_ready, joined_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)`,
        playerId,
        nextSeat,
        parsed.data.playerName,
        normalizedName,
        assignedColor,
        tokenHash,
        nowIso,
      );

      this.ctx.storage.sql.exec(
        "UPDATE room_meta SET revision = revision + 1, updated_at = ?, expires_at = ? WHERE id = 1",
        nowIso,
        expiresIso,
      );
    });

    await this.scheduleRoomAlarm();
    this.broadcastRoomSnapshot();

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

    const token = request.headers.get("X-Session-Token")?.trim();
    if (!token) {
      return jsonError(
        401,
        "INVALID_SESSION",
        "Falta el token de sesión del jugador.",
      );
    }

    const tokenHash = await hashSessionToken(token);
    const meta = this.getRoomMeta();
    if (!meta) {
      return jsonError(
        404,
        "ROOM_NOT_FOUND",
        "La sala ya no existe o ha caducado.",
      );
    }
    const rows = this.ctx.storage.sql
      .exec<PlayerRow>(
        "SELECT player_id, seat_index, name, name_normalized, color, session_token_hash, is_host, is_ready, is_bot, joined_at FROM players WHERE is_bot = 0 AND session_token_hash = ?",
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
