import { describe, expect, it } from "vitest";
import {
  ApiErrorResponseSchema,
  CreateRoomRequestSchema,
  PlayerNameSchema,
  ROOM_CODE_ALPHABET,
  RoomCodeSchema,
  normalizeRoomCode,
} from "./rooms.js";

describe("@catan/protocol room schemas", () => {
  it("normalizes and validates unambiguous room codes", () => {
    expect(normalizeRoomCode(" ab-c2 34 ")).toBe("ABC234");
    expect(RoomCodeSchema.parse("ab-c234")).toBe("ABC234");

    // Excluded ambiguous characters: 0, O, 1, I
    expect(RoomCodeSchema.safeParse("ABC0EF").success).toBe(false);
    expect(RoomCodeSchema.safeParse("ABCOEF").success).toBe(false);
    expect(RoomCodeSchema.safeParse("ABC1EF").success).toBe(false);
    expect(RoomCodeSchema.safeParse("ABCIEF").success).toBe(false);
    expect(RoomCodeSchema.safeParse("ABC").success).toBe(false);

    expect(ROOM_CODE_ALPHABET).not.toMatch(/[0O1I]/);
  });

  it("trims, collapses spaces, and validates player names", () => {
    expect(PlayerNameSchema.parse("  Alicia   M.  ")).toBe("Alicia M.");
    expect(PlayerNameSchema.safeParse("A").success).toBe(false);
    expect(PlayerNameSchema.safeParse("   ").success).toBe(false);
    expect(PlayerNameSchema.safeParse("A".repeat(25)).success).toBe(false);
    expect(PlayerNameSchema.safeParse("Bad\u0007Name").success).toBe(false);
  });

  it("defaults maxPlayers to 4 in CreateRoomRequestSchema", () => {
    const parsed = CreateRoomRequestSchema.parse({ playerName: "Bruno" });
    expect(parsed.maxPlayers).toBe(4);
    expect(parsed.playerName).toBe("Bruno");

    expect(
      CreateRoomRequestSchema.safeParse({ playerName: "Bruno", maxPlayers: 2 })
        .success,
    ).toBe(false);
    expect(
      CreateRoomRequestSchema.safeParse({ playerName: "Bruno", maxPlayers: 7 })
        .success,
    ).toBe(false);
  });

  it("validates structured error payloads", () => {
    const err = ApiErrorResponseSchema.parse({
      error: {
        code: "ROOM_NOT_FOUND",
        message: "No existe ninguna sala con ese código.",
      },
    });
    expect(err.error.code).toBe("ROOM_NOT_FOUND");
  });
});
