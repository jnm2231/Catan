import {
  type ClientWsMessage,
  PROTOCOL_VERSION,
  type ServerWsMessage,
  ServerWsMessageSchema,
  WS_CLOSE_CODES,
} from "@catan/protocol";

export type WsConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

export interface LobbySocketCallbacks {
  onStateChange: (state: WsConnectionState) => void;
  onMessage: (message: ServerWsMessage) => void;
  onClosedPermanently: (code: number, reason: string) => void;
}

const HEARTBEAT_INTERVAL_MS = 25_000;
const RESPONSE_TIMEOUT_MS = 12_000;
const BASE_RECONNECT_MS = 500;
const MAX_RECONNECT_MS = 8_000;

const TERMINAL_CLOSE_CODES = new Set<number>([
  WS_CLOSE_CODES.NORMAL_LEAVE,
  WS_CLOSE_CODES.INVALID_SESSION,
  WS_CLOSE_CODES.REPLACED_CONNECTION,
  WS_CLOSE_CODES.KICKED,
]);

export class LobbySocketClient {
  private readonly roomCode: string;
  private readonly sessionToken: string;
  private readonly callbacks: LobbySocketCallbacks;

  private ws: WebSocket | null = null;
  private disposed = false;
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private responseTimer: number | null = null;
  private authenticated = false;

  constructor(
    roomCode: string,
    sessionToken: string,
    callbacks: LobbySocketCallbacks,
  ) {
    this.roomCode = roomCode;
    this.sessionToken = sessionToken;
    this.callbacks = callbacks;
  }

  connect(): void {
    if (this.disposed) {
      return;
    }
    this.clearTimers();
    this.callbacks.onStateChange(
      this.reconnectAttempt > 0 ? "reconnecting" : "connecting",
    );

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${protocol}//${window.location.host}/ws/rooms/${encodeURIComponent(this.roomCode)}`;
    const socket = new WebSocket(url);
    this.ws = socket;
    this.authenticated = false;
    this.awaitResponse(socket);

    socket.addEventListener("open", () => {
      if (this.disposed || this.ws !== socket) {
        return;
      }
      this.send({
        type: "HELLO",
        protocolVersion: PROTOCOL_VERSION,
        sessionToken: this.sessionToken,
        singleBoard: true,
      });
    });

    socket.addEventListener("message", (event) => {
      if (this.disposed || this.ws !== socket) {
        return;
      }
      if (typeof event.data !== "string") return;
      if (event.data === "pong") {
        if (this.authenticated) this.clearResponseTimer();
        return;
      }
      let raw: unknown;
      try {
        raw = JSON.parse(event.data);
      } catch {
        return;
      }
      const parsed = ServerWsMessageSchema.safeParse(raw);
      if (parsed.success) {
        if (parsed.data.type === "WELCOME") {
          if (parsed.data.roomCode !== this.roomCode || this.authenticated) return;
          this.authenticated = true;
          this.reconnectAttempt = 0;
          this.clearResponseTimer();
          this.heartbeatTimer = window.setInterval(() => {
            if (this.ws === socket && socket.readyState === WebSocket.OPEN) {
              socket.send("ping");
              this.awaitResponse(socket);
            }
          }, HEARTBEAT_INTERVAL_MS);
          this.callbacks.onMessage(parsed.data);
          if (!this.disposed) this.callbacks.onStateChange("connected");
          return;
        }
        if (this.authenticated || parsed.data.type === "ERROR") this.callbacks.onMessage(parsed.data);
      } else {
        console.warn(
          "[hexia] Mensaje del servidor incompatible con la versión del cliente:",
          parsed.error.issues,
        );
      }
    });

    socket.addEventListener("close", (event) => {
      if (this.ws !== socket) {
        return;
      }
      this.clearTimers();
      this.ws = null;

      if (this.disposed) {
        this.callbacks.onStateChange("disconnected");
        return;
      }

      if (TERMINAL_CLOSE_CODES.has(event.code)) {
        this.disposed = true;
        this.callbacks.onStateChange("disconnected");
        this.callbacks.onClosedPermanently(event.code, event.reason);
        return;
      }

      this.scheduleReconnect();
    });

    socket.addEventListener("error", () => {
      // Close event handles reconnect scheduling
    });
  }

  send(message: ClientWsMessage): boolean {
    if (this.disposed || !this.ws || this.ws.readyState !== WebSocket.OPEN ||
      (!this.authenticated && message.type !== "HELLO")) {
      return false;
    }
    this.ws.send(JSON.stringify(message));
    return true;
  }

  disconnect(): void {
    this.disposed = true;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close(1000, "Client closed");
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.callbacks.onStateChange("disconnected");
  }

  private awaitResponse(socket: WebSocket): void {
    this.clearResponseTimer();
    this.responseTimer = window.setTimeout(() => {
      if (this.disposed || this.ws !== socket) return;
      // Do not wait for a close frame on a dead mobile network.
      this.ws = null;
      this.clearTimers();
      socket.close();
      this.scheduleReconnect();
    }, RESPONSE_TIMEOUT_MS);
  }

  private clearResponseTimer(): void {
    if (this.responseTimer !== null) window.clearTimeout(this.responseTimer);
    this.responseTimer = null;
  }

  private scheduleReconnect(): void {
    this.callbacks.onStateChange("reconnecting");
    const exponential = Math.min(
      MAX_RECONNECT_MS,
      BASE_RECONNECT_MS * 2 ** this.reconnectAttempt,
    );
    const jitter = Math.floor(Math.random() * 250);
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.connect();
    }, exponential + jitter);
  }

  private clearTimers(): void {
    this.clearResponseTimer();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
}
