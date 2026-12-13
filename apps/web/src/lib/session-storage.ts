import { PlayerSessionSecretsSchema, RoomCodeSchema, normalizeRoomCode } from "@catan/protocol";
import { z } from "zod";

const StoredRoomSessionSchema = PlayerSessionSecretsSchema.extend({ roomCode: RoomCodeSchema });
export type StoredRoomSession = z.infer<typeof StoredRoomSessionSchema>;

const SESSION_KEY_PREFIX = "hexia:session:";
const LAST_PLAYER_NAME_KEY = "hexia:lastPlayerName";
const LAST_ROOM_KEY = "hexia:lastRoom";

// A blocked or full localStorage must not lose the seat on in-app navigation.
// Only failed writes need an in-memory copy, which ends with this document.
const temporary = new Map<string, string | null>();

function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    temporary.delete(key);
  } catch {
    temporary.set(key, value);
  }
}

function read(key: string): string | null {
  if (temporary.has(key)) return temporary.get(key) ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function saveRoomSession(session: StoredRoomSession): void {
  const code = normalizeRoomCode(session.roomCode);
  write(SESSION_KEY_PREFIX + code, JSON.stringify({ ...session, roomCode: code }));
  write(LAST_ROOM_KEY, code);
}

export function loadRoomSession(roomCode: string): StoredRoomSession | null {
  const code = normalizeRoomCode(roomCode);
  const raw = read(SESSION_KEY_PREFIX + code);
  if (!raw) return null;
  try {
    const parsed = StoredRoomSessionSchema.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data.roomCode === code ? parsed.data : null;
  } catch {
    return null;
  }
}

export function lastRoom(): Pick<StoredRoomSession, "roomCode" | "playerName"> | null {
  const session = loadRoomSession(read(LAST_ROOM_KEY) ?? "");
  return session ? { roomCode: session.roomCode, playerName: session.playerName } : null;
}

export function clearRoomSession(roomCode: string): void {
  const code = normalizeRoomCode(roomCode);
  write(SESSION_KEY_PREFIX + code, null);
  if (read(LAST_ROOM_KEY) === code) write(LAST_ROOM_KEY, null);
}

export function saveLastPlayerName(name: string): void {
  write(LAST_PLAYER_NAME_KEY, name);
}

export function loadLastPlayerName(): string {
  return read(LAST_PLAYER_NAME_KEY) ?? "";
}
