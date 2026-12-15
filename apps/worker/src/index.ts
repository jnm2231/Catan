import {
  type ApiErrorCode,
  CreateRoomRequestSchema,
  HealthResponseSchema,
  PROTOCOL_VERSION,
  RoomCodeSchema,
} from "@catan/protocol";
import { GameRoom, type Env } from "./durable-objects/game-room.js";
import { logError } from "./utils/logger.js";
import { generateRoomCode } from "./utils/room-code.js";

export { GameRoom };

function withNoStore(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonError(
  status: number,
  code: ApiErrorCode,
  message: string,
): Response {
  return withNoStore(Response.json({ error: { code, message } }, { status }));
}

function getRoomStub(env: Env, roomCode: string): DurableObjectStub<GameRoom> {
  const id = env.GAME_ROOM.idFromName(roomCode);
  return env.GAME_ROOM.get(id);
}

async function handleCreateRoom(request: Request, env: Env): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError(400, "INVALID_REQUEST", "Petición JSON inválida.");
  }

  const parsed = CreateRoomRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const code: ApiErrorCode = firstIssue?.path.includes("playerName")
      ? "INVALID_PLAYER_NAME"
      : "INVALID_REQUEST";
    return jsonError(
      400,
      code,
      firstIssue?.message ?? "Los datos para crear la sala no son válidos.",
    );
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const roomCode = generateRoomCode();
    const stub = getRoomStub(env, roomCode);
    const existsRes = await stub.fetch("https://room.internal/internal/exists");
    const existsData = (await existsRes.json()) as { exists: boolean };
    if (existsData.exists) {
      continue;
    }

    const res = await stub.fetch("https://room.internal/internal/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        playerName: parsed.data.playerName,
        maxPlayers: parsed.data.maxPlayers,
        horizons: parsed.data.horizons,
        roomCode,
      }),
    });
    return withNoStore(res);
  }

  return jsonError(
    500,
    "INTERNAL_ERROR",
    "No se pudo reservar un código de sala libre. Inténtalo de nuevo.",
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    try {
      if (request.method === "GET" && url.pathname === "/api/health") {
        const payload = HealthResponseSchema.parse({
          status: "ok",
          service: "hexia-worker",
          protocolVersion: PROTOCOL_VERSION,
          environment: env.APP_ENV ?? "development",
          timestamp: new Date().toISOString(),
        });
        return withNoStore(Response.json(payload));
      }

      const wsMatch = /^\/ws\/rooms\/([^/]+)$/.exec(url.pathname);
      if (request.method === "GET" && wsMatch?.[1]) {
        const upgradeHeader = request.headers.get("Upgrade");
        if (!upgradeHeader || upgradeHeader.toLowerCase() !== "websocket") {
          return new Response("Expected Upgrade: websocket", { status: 426 });
        }
        const parsedCode = RoomCodeSchema.safeParse(
          decodeURIComponent(wsMatch[1]),
        );
        if (!parsedCode.success) {
          return jsonError(
            400,
            "INVALID_ROOM_CODE",
            parsedCode.error.issues[0]?.message ?? "Código de sala no válido.",
          );
        }
        const stub = getRoomStub(env, parsedCode.data);
        const internalRequest = new Request(
          "https://room.internal/internal/ws",
          {
            method: "GET",
            headers: request.headers,
          },
        );
        return await stub.fetch(internalRequest);
      }

      if (request.method === "POST" && url.pathname === "/api/rooms") {
        return await handleCreateRoom(request, env);
      }

      const joinMatch = /^\/api\/rooms\/([^/]+)\/join$/.exec(url.pathname);
      if (request.method === "POST" && joinMatch?.[1]) {
        const parsedCode = RoomCodeSchema.safeParse(
          decodeURIComponent(joinMatch[1]),
        );
        if (!parsedCode.success) {
          return jsonError(
            400,
            "INVALID_ROOM_CODE",
            parsedCode.error.issues[0]?.message ?? "Código de sala no válido.",
          );
        }
        const stub = getRoomStub(env, parsedCode.data);
        const res = await stub.fetch("https://room.internal/internal/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: await request.text(),
        });
        return withNoStore(res);
      }

      const sessionMatch = /^\/api\/rooms\/([^/]+)\/session$/.exec(
        url.pathname,
      );
      if (request.method === "GET" && sessionMatch?.[1]) {
        const parsedCode = RoomCodeSchema.safeParse(
          decodeURIComponent(sessionMatch[1]),
        );
        if (!parsedCode.success) {
          return jsonError(
            400,
            "INVALID_ROOM_CODE",
            parsedCode.error.issues[0]?.message ?? "Código de sala no válido.",
          );
        }
        const stub = getRoomStub(env, parsedCode.data);
        const token = request.headers.get("X-Session-Token") ?? "";
        const res = await stub.fetch("https://room.internal/internal/session", {
          method: "GET",
          headers: { "X-Session-Token": token },
        });
        return withNoStore(res);
      }

      const infoMatch = /^\/api\/rooms\/([^/]+)$/.exec(url.pathname);
      if (request.method === "GET" && infoMatch?.[1]) {
        const parsedCode = RoomCodeSchema.safeParse(
          decodeURIComponent(infoMatch[1]),
        );
        if (!parsedCode.success) {
          return jsonError(
            400,
            "INVALID_ROOM_CODE",
            parsedCode.error.issues[0]?.message ?? "Código de sala no válido.",
          );
        }
        const stub = getRoomStub(env, parsedCode.data);
        const res = await stub.fetch("https://room.internal/internal/info");
        return withNoStore(res);
      }

      if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/ws/")) {
        return jsonError(404, "INVALID_REQUEST", "Endpoint no disponible.");
      }

      return await env.ASSETS.fetch(request);
    } catch (err) {
      logError("worker_unhandled_error", {
        path: url.pathname,
        method: request.method,
        message: err instanceof Error ? err.message : "unknown_error",
      });
      return jsonError(
        500,
        "INTERNAL_ERROR",
        "Ha ocurrido un error inesperado en el servidor.",
      );
    }
  },
} satisfies ExportedHandler<Env>;
