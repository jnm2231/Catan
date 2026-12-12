import { afterEach, describe, expect, it, vi } from "vitest";
import { clearRoomSession, lastRoom, loadRoomSession, saveRoomSession } from "./session-storage.js";

const session = {
  roomCode: "AZBC23", playerName: "Ada", playerId: "a1", isHost: true, sessionToken: "test-session-only",
};

afterEach(() => {
  clearRoomSession(session.roomCode);
  vi.unstubAllGlobals();
});

describe("room sessions", () => {
  it("can resume within the tab when storage is denied, without exposing credentials in the shortcut", () => {
    vi.stubGlobal("window", { get localStorage() { throw new Error("blocked"); } });
    saveRoomSession(session);
    expect(lastRoom()).toEqual({ roomCode: session.roomCode, playerName: "Ada" });
    expect(loadRoomSession("azb-c23")).toEqual(session);
    clearRoomSession("azbc23");
    expect(lastRoom()).toBeNull();
    expect(loadRoomSession(session.roomCode)).toBeNull();
  });

  it("rejects malformed, truncated or cross-room data", () => {
    const getItem = vi.fn();
    vi.stubGlobal("window", { localStorage: { getItem, removeItem: vi.fn() } });
    getItem.mockReturnValueOnce("{").mockReturnValueOnce(JSON.stringify({ ...session, sessionToken: "a" }))
      .mockReturnValueOnce(JSON.stringify(session));
    expect(loadRoomSession("ZYX987")).toBeNull();
    expect(loadRoomSession("ZYX987")).toBeNull();
    expect(loadRoomSession("ZYX987")).toBeNull();
  });
});
