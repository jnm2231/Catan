import { DEFAULT_LOBBY_CONFIG, WS_CLOSE_CODES } from "@catan/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LobbySocketClient } from "./lobby-socket.js";

class Socket extends EventTarget {
  static OPEN = 1;
  static all: Socket[] = [];
  readyState = Socket.OPEN;
  send = vi.fn();
  close = vi.fn();
  constructor() {
    super();
    Socket.all.push(this);
  }
  receive(data: string) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
}

function open() {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("window", { location: { protocol: "https:", host: "localhost" }, setTimeout, clearTimeout, setInterval, clearInterval });
  const callbacks = { onStateChange: vi.fn(), onMessage: vi.fn(), onClosedPermanently: vi.fn() };
  const client = new LobbySocketClient("ABC234", "test-session-only", callbacks);
  client.connect();
  const socket = Socket.all.at(-1)!;
  socket.dispatchEvent(new Event("open"));
  return { client, socket, ...callbacks };
}

const welcome = JSON.stringify({
  type: "WELCOME", roomCode: "ABC234", playerId: "a1", revision: 1,
  room: {
    roomCode: "ABC234", hostPlayerId: "a1", revision: 1, status: "LOBBY", maxPlayers: 4,
    config: DEFAULT_LOBBY_CONFIG, players: [], createdAt: "2026-12-12T12:00:00Z",
  },
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Socket.all = [];
});

describe("lobby socket lifecycle", () => {
  it("waits for WELCOME and reconnects a silent connection without accepting late frames", () => {
    const { client, socket, onStateChange, onMessage } = open();
    expect(onStateChange).toHaveBeenLastCalledWith("connecting");
    expect(JSON.parse(socket.send.mock.calls[0]![0])).toMatchObject({ type: "HELLO", singleBoard: true });
    expect(client.send({ type: "LOBBY_START_GAME" })).toBe(false);
    socket.receive(welcome);
    expect(onStateChange).toHaveBeenLastCalledWith("connected");
    expect(client.send({ type: "LOBBY_START_GAME" })).toBe(true);
    vi.advanceTimersByTime(25_000);
    expect(socket.send).toHaveBeenLastCalledWith("ping");
    socket.receive("pong");
    vi.advanceTimersByTime(24_999);
    expect(socket.close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(13_000);
    expect(Socket.all).toHaveLength(2);
    socket.receive(welcome);
    expect(onMessage).toHaveBeenCalledTimes(1);
    client.disconnect();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("also recovers when the handshake stalls", () => {
    const { client, onStateChange } = open();
    vi.advanceTimersByTime(13_000);
    expect(Socket.all).toHaveLength(2);
    expect(onStateChange).toHaveBeenLastCalledWith("reconnecting");
    client.disconnect();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not contest a replacement connection in another tab", () => {
    const { socket, onClosedPermanently } = open();
    socket.receive(welcome);
    socket.dispatchEvent(Object.assign(new Event("close"), { code: WS_CLOSE_CODES.REPLACED_CONNECTION, reason: "otra pestaña" }));
    expect(onClosedPermanently).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(100_000);
    expect(Socket.all).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
