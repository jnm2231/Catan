import { DurableObject } from "cloudflare:workers";

export interface Env {
  ASSETS: Fetcher;
  GAME_ROOM: DurableObjectNamespace<GameRoom>;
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

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/internal/health") {
      return Response.json({ ok: true });
    }
    return new Response("Not found", { status: 404 });
  }
}
