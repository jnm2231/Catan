import {
  type ApiErrorCode,
  ApiErrorResponseSchema,
  type CreateRoomResponse,
  CreateRoomResponseSchema,
  type HealthResponse,
  HealthResponseSchema,
  type JoinRoomResponse,
  JoinRoomResponseSchema,
  type RoomInfo,
  RoomInfoSchema,
  type SessionResponse,
  SessionResponseSchema,
} from "@catan/protocol";

export class ApiClientError extends Error {
  readonly code: ApiErrorCode | "NETWORK_ERROR";
  readonly status: number;

  constructor(
    code: ApiErrorCode | "NETWORK_ERROR",
    message: string,
    status: number,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

async function parseErrorResponse(res: Response): Promise<never> {
  let raw: unknown = null;
  try {
    raw = await res.json();
  } catch {
    throw new ApiClientError(
      "INTERNAL_ERROR",
      `Error inesperado del servidor (HTTP ${res.status}).`,
      res.status,
    );
  }

  const parsed = ApiErrorResponseSchema.safeParse(raw);
  if (parsed.success) {
    throw new ApiClientError(
      parsed.data.error.code,
      parsed.data.error.message,
      res.status,
    );
  }

  throw new ApiClientError(
    "INTERNAL_ERROR",
    `Respuesta inválida del servidor (HTTP ${res.status}).`,
    res.status,
  );
}

async function requestJson<T>(
  url: string,
  init: RequestInit,
  schema: { parse: (data: unknown) => T },
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiClientError(
      "NETWORK_ERROR",
      "No se pudo conectar con el servidor. Comprueba tu conexión.",
      0,
    );
  }

  if (!response.ok) {
    return parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  return schema.parse(json);
}

export function checkHealth(): Promise<HealthResponse> {
  return requestJson("/api/health", { method: "GET" }, HealthResponseSchema);
}

export function createRoom(
  playerName: string,
  maxPlayers: number,
  horizons = false,
): Promise<CreateRoomResponse> {
  return requestJson(
    "/api/rooms",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerName, maxPlayers, ...(horizons ? { horizons } : {}) }),
    },
    CreateRoomResponseSchema,
  );
}

export function getRoomInfo(roomCode: string): Promise<RoomInfo> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(roomCode)}`,
    { method: "GET" },
    RoomInfoSchema,
  );
}

export function joinRoom(
  roomCode: string,
  playerName: string,
): Promise<JoinRoomResponse> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(roomCode)}/join`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerName }),
    },
    JoinRoomResponseSchema,
  );
}

export function validateRoomSession(
  roomCode: string,
  sessionToken: string,
): Promise<SessionResponse> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(roomCode)}/session`,
    {
      method: "GET",
      headers: { "X-Session-Token": sessionToken },
    },
    SessionResponseSchema,
  );
}
