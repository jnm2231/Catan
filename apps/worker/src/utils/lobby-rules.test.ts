import { describe, expect, it } from "vitest";
import { DEFAULT_LOBBY_CONFIG, PLAYER_COLORS } from "@catan/protocol";
import {
  mergeAndValidateLobbyConfig,
  pickFirstFreeColor,
  selectNextHostId,
} from "./lobby-rules.js";

describe("@catan/worker lobby rules", () => {
  it("picks the first unused player color", () => {
    expect(pickFirstFreeColor([])).toBe(PLAYER_COLORS[0]);
    expect(pickFirstFreeColor([PLAYER_COLORS[0], PLAYER_COLORS[1]])).toBe(
      PLAYER_COLORS[2],
    );
  });

  it("transfers host to the lowest-seat connected player, or falls back to any remaining player", () => {
    expect(
      selectNextHostId(
        [
          { playerId: "p1", seatIndex: 0, connected: true },
          { playerId: "p2", seatIndex: 1, connected: false },
          { playerId: "p3", seatIndex: 2, connected: true },
        ],
        "p1",
      ),
    ).toBe("p3");

    expect(
      selectNextHostId(
        [
          { playerId: "p1", seatIndex: 0, connected: true },
          { playerId: "p2", seatIndex: 1, connected: false },
        ],
        "p1",
      ),
    ).toBe("p2");

    expect(
      selectNextHostId([{ playerId: "p1", seatIndex: 0, connected: true }], "p1"),
    ).toBeNull();
  });

  it("merges config patches and prevents shrinking maxPlayers below current count", () => {
    const valid = mergeAndValidateLobbyConfig(
      DEFAULT_LOBBY_CONFIG,
      { maxPlayers: 6, victoryPointsToWin: 12, fiveSixRuleSet: "special_building_phase" },
      3,
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.config.maxPlayers).toBe(6);
      expect(valid.config.victoryPointsToWin).toBe(12);
      expect(valid.config.fiveSixRuleSet).toBe("special_building_phase");
    }

    const tooSmall = mergeAndValidateLobbyConfig(
      { ...DEFAULT_LOBBY_CONFIG, maxPlayers: 5 },
      { maxPlayers: 3 },
      4,
    );
    expect(tooSmall.ok).toBe(false);
  });
});
