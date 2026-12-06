import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "@catan/protocol";

/**
 * Generates a cryptographically random 6-character room code using rejection
 * sampling to avoid modulo bias over ROOM_CODE_ALPHABET (32 chars -> 256 divides evenly,
 * keeping rejection sampling general for any alphabet size).
 */
export function generateRoomCode(
  randomBytes: (buffer: Uint8Array) => Uint8Array = (buf) =>
    crypto.getRandomValues(buf),
): string {
  const alphabetLen = ROOM_CODE_ALPHABET.length;
  const maxUnbiasedByte = Math.floor(256 / alphabetLen) * alphabetLen;
  const chars: string[] = [];
  const buf = new Uint8Array(16);

  while (chars.length < ROOM_CODE_LENGTH) {
    randomBytes(buf);
    for (let i = 0; i < buf.length && chars.length < ROOM_CODE_LENGTH; i += 1) {
      const byte = buf[i];
      if (byte === undefined || byte >= maxUnbiasedByte) {
        continue;
      }
      const ch = ROOM_CODE_ALPHABET[byte % alphabetLen];
      if (ch !== undefined) {
        chars.push(ch);
      }
    }
  }

  return chars.join("");
}
