import { HealthResponseSchema, PROTOCOL_VERSION } from "@catan/protocol";
import { GameRoom, type Env } from "./durable-objects/game-room.js";

export { GameRoom };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/health") {
      const payload = HealthResponseSchema.parse({
        status: "ok",
        service: "hexia-worker",
        protocolVersion: PROTOCOL_VERSION,
        timestamp: new Date().toISOString(),
      });
      return Response.json(payload);
    }

    if (url.pathname.startsWith("/api/")) {
      return Response.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "Endpoint no disponible.",
          },
        },
        { status: 404 },
      );
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
