import { describe, expect, it } from "vitest";
import { BoardStateSchema } from "./board.js";
import {
  ClientWsMessageSchema,
  DEFAULT_LOBBY_CONFIG,
  LobbyConfigSchema,
  lobbyBotLimit,
  PLAYER_COLORS,
  ServerWsMessageSchema,
} from "./lobby.js";
import { RoomInfoSchema } from "./rooms.js";

describe("@catan/protocol lobby schemas", () => {
  it("provides valid default lobby config and rejects unimplemented expansions", () => {
    expect(DEFAULT_LOBBY_CONFIG.maxPlayers).toBe(4);
    expect(LobbyConfigSchema.parse({ maxPlayers: 4 }).botPace).toBe("normal");
    expect(LobbyConfigSchema.safeParse({ botPace: "instant" }).success).toBe(false);
    expect(ClientWsMessageSchema.parse({ type: "LOBBY_UPDATE_CONFIG", config: { botPace: "calm" } }))
      .toEqual({ type: "LOBBY_UPDATE_CONFIG", config: { botPace: "calm" } });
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

  it("validates the module combination, map options and 16 point limit",()=>{
    const config = { enabledModules:["base","horizons"], islands:5, extent:"large", victoryPointsToWin:16 };
    expect(LobbyConfigSchema.parse(config)).toMatchObject(config);
    for (const patch of [{ islands:1 },{ islands:6 },{ extent:"huge" },{ victoryPointsToWin:17 },{ enabledModules:["horizons"] }]) {
      expect(ClientWsMessageSchema.safeParse({ type:"LOBBY_UPDATE_CONFIG",config:patch }).success).toBe(false);
    }
  });

  it("allows a human host to fill a six-seat room without displacing other players", () => {
    expect(lobbyBotLimit(6, 1)).toBe(5);
    expect(lobbyBotLimit(6, 2)).toBe(4);
    expect(lobbyBotLimit(4, 1)).toBe(3);
    expect(lobbyBotLimit(4, 4)).toBe(0);
    for (const count of [0, 5, 6, 1.5, -1]) {
      const result = ClientWsMessageSchema.safeParse({ type: "LOBBY_SET_BOTS", count });
      expect(result.success).toBe(count === 0 || count === 5);
    }
  });

  it("parses client and server WebSocket messages", () => {
    const hello = ClientWsMessageSchema.parse({
      type: "HELLO",
      protocolVersion: 1,
      sessionToken: "a".repeat(32),
    });
    expect(hello.type).toBe("HELLO");
    expect(hello).not.toHaveProperty("singleBoard");
    expect(ClientWsMessageSchema.parse({ ...hello, singleBoard: true })).toEqual({ ...hello, singleBoard: true });
    expect(ClientWsMessageSchema.safeParse({ ...hello, singleBoard: "true" }).success).toBe(false);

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

    expect(
      ClientWsMessageSchema.parse({ type: "LOBBY_START_GAME" }).type,
    ).toBe("LOBBY_START_GAME");
    expect(
      ClientWsMessageSchema.parse({ type: "LOBBY_RETURN_TO_LOBBY" }).type,
    ).toBe("LOBBY_RETURN_TO_LOBBY");

    const board = BoardStateSchema.parse({
      layoutId: "standard_3_4",
      seed: "demo-seed",
      generationMode: "fixed",
      hexes: [
        {
          id: "H:0,0",
          coord: { q: 0, r: 0 },
          terrain: "desert",
          numberToken: null,
          visibility: "public",
        },
      ],
      ports: [
        {
          id: "port-0",
          edgeId: "E:0,-2:NE",
          seaHexId: "H:1,-3",
          landHexId: "H:0,-2",
          vertices: ["V:0,-2:N", "V:1,-3:S"],
          kind: "generic",
        },
      ],
      robberHexId: "H:0,0",
    });
    expect(board.layoutId).toBe("standard_3_4");
  });
});
