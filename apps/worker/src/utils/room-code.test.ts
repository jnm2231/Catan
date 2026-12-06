import { describe, expect, it } from "vitest";
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "@catan/protocol";
import { generateRoomCode } from "./room-code.js";

describe("@catan/worker room code generator", () => {
  it("generates codes of exact length using only the unambiguous alphabet", () => {
    const allowed = new Set(ROOM_CODE_ALPHABET.split(""));
    for (let i = 0; i < 100; i += 1) {
      const code = generateRoomCode();
      expect(code).toHaveLength(ROOM_CODE_LENGTH);
      for (const ch of code) {
        expect(allowed.has(ch)).toBe(true);
      }
    }
  });

  it("supports deterministic random byte injection for testing", () => {
    const code = generateRoomCode((buf) => {
      for (let i = 0; i < buf.length; i += 1) {
        buf[i] = i;
      }
      return buf;
    });
    expect(code).toBe(ROOM_CODE_ALPHABET.slice(0, ROOM_CODE_LENGTH));
  });
});
