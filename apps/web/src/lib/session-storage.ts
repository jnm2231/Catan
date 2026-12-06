import { normalizeRoomCode } from "@catan/protocol";

export interface StoredRoomSession {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  playerName: string;
  isHost: boolean;
}

const SESSION_KEY_PREFIX = "hexia:session:";
const LAST_PLAYER_NAME_KEY = "hexia:lastPlayerName";

export function saveRoomSession(session: StoredRoomSession): void {
  const code = normalizeRoomCode(session.roomCode);
  window.sessionStorage.setItem(
    `${SESSION_KEY_PREFIX}${code}`,
    JSON.stringify({ ...session, roomCode: code }),
  );
}

export function loadRoomSession(roomCode: string): StoredRoomSession | null {
  const code = normalizeRoomCode(roomCode);
  const raw = window.sessionStorage.getItem(`${SESSION_KEY_PREFIX}${code}`);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StoredRoomSession>;
    if (
      typeof parsed.roomCode === "string" &&
      typeof parsed.playerId === "string" &&
      typeof parsed.sessionToken === "string" &&
      typeof parsed.playerName === "string" &&
      typeof parsed.isHost === "boolean"
    ) {
      return {
        roomCode: parsed.roomCode,
        playerId: parsed.playerId,
        sessionToken: parsed.sessionToken,
        playerName: parsed.playerName,
        isHost: parsed.isHost,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearRoomSession(roomCode: string): void {
  const code = normalizeRoomCode(roomCode);
  window.sessionStorage.removeItem(`${SESSION_KEY_PREFIX}${code}`);
}

export function saveLastPlayerName(name: string): void {
  window.localStorage.setItem(LAST_PLAYER_NAME_KEY, name);
}

export function loadLastPlayerName(): string {
  return window.localStorage.getItem(LAST_PLAYER_NAME_KEY) ?? "";
}
