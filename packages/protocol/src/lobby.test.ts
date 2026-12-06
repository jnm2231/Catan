import { describe, expect, it } from "vitest";
import {
  ClientWsMessageSchema,
  DEFAULT_LOBBY_CONFIG,
  LobbyConfigSchema,
  PLAYER_COLORS,
  ServerWsMessageSchema,
} from "./lobby.js";
import { RoomInfoSchema } from "./rooms.js";

describe("@catan/protocol lobby schemas", () => {
  it("provides valid default lobby config and rejects unimplemented expansions", () => {
    expect(DEFAULT_LOBBY_CONFIG.maxPlayers).toBe(4);
    expect(DEFAULT_LOBBY_CONFIG.enabledModules).toEqual(["base"]);
    expect(DEFAULT_LOBBY_CONFIG.fiveSixRuleSet).toBe("paired_players");

    expect(
      LobbyConfigSchema.safeParse({ enabledModules: ["base", "seafarers"] })
        .success,
    ).toBe(false);
    expect(
      LobbyConfigSchema.safeParse({ victoryPointsToWin: 5 }).success,
    ).toBe(false);
  });

  it("parses client and server WebSocket messages", () => {
    const hello = ClientWsMessageSchema.parse({
      type: "HELLO",
      protocolVersion: 1,
      sessionToken: "a".repeat(32),
    });
    expect(hello.type).toBe("HELLO");

    const colorMsg = ClientWsMessageSchema.parse({
      type: "LOBBY_SELECT_COLOR",
      color: PLAYER_COLORS[2],
    });
    expect(colorMsg.type).toBe("LOBBY_SELECT_COLOR");

    expect(
      ClientWsMessageSchema.safeParse({
        type: "LOBBY_SELECT_COLOR",
        color: "neon_pink",
      }).success,
    ).toBe(false);

    const room = RoomInfoSchema.parse({
      roomCode: "ABC234",
      status: "LOBBY",
      maxPlayers: 4,
      hostPlayerId: "p1",
      revision: 1,
      config: DEFAULT_LOBBY_CONFIG,
      players: [
        {
          playerId: "p1",
          seatIndex: 0,
          name: "Alicia",
          color: "terracotta",
          isHost: true,
          isReady: false,
          connected: true,
          joinedAt: new Date().toISOString(),
        },
      ],
      createdAt: new Date().toISOString(),
    });

    const welcome = ServerWsMessageSchema.parse({
      type: "WELCOME",
      playerId: "p1",
      roomCode: "ABC234",
      revision: 1,
      room,
    });
    expect(welcome.type).toBe("WELCOME");
  });
});
