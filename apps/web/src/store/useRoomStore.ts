import { create } from "zustand";
import {
  PlayerNameSchema,
  RoomCodeSchema,
  type RoomInfo,
} from "@catan/protocol";
import {
  ApiClientError,
  checkHealth,
  createRoom,
  getRoomInfo,
  joinRoom,
  validateRoomSession,
} from "../lib/api.js";
import {
  type StoredRoomSession,
  clearRoomSession,
  loadRoomSession,
  saveLastPlayerName,
  saveRoomSession,
} from "../lib/session-storage.js";

interface RoomStoreState {
  serverOnline: boolean | null;
  protocolVersion: number | null;
  loading: boolean;
  error: string | null;
  room: RoomInfo | null;
  pendingRoomPreview: RoomInfo | null;
  session: StoredRoomSession | null;

  checkServerHealth: () => Promise<void>;
  createNewRoom: (playerName: string, maxPlayers: number) => Promise<string | null>;
  joinExistingRoom: (roomCode: string, playerName: string) => Promise<string | null>;
  enterRoomRoute: (rawCode: string) => Promise<void>;
  refreshRoomInfo: () => Promise<void>;
  leaveLocalView: () => void;
  clearError: () => void;
}

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Ocurrió un error inesperado.";
}

export const useRoomStore = create<RoomStoreState>((set, get) => ({
  serverOnline: null,
  protocolVersion: null,
  loading: false,
  error: null,
  room: null,
  pendingRoomPreview: null,
  session: null,

  checkServerHealth: async () => {
    try {
      const health = await checkHealth();
      set({
        serverOnline: true,
        protocolVersion: health.protocolVersion,
      });
    } catch {
      set({ serverOnline: false });
    }
  },

  createNewRoom: async (rawName, maxPlayers) => {
    const parsedName = PlayerNameSchema.safeParse(rawName);
    if (!parsedName.success) {
      set({
        error:
          parsedName.error.issues[0]?.message ??
          "El nombre del jugador no es válido.",
      });
      return null;
    }

    set({ loading: true, error: null });
    try {
      const result = await createRoom(parsedName.data, maxPlayers);
      const session: StoredRoomSession = {
        roomCode: result.room.roomCode,
        playerId: result.session.playerId,
        sessionToken: result.session.sessionToken,
        playerName: result.session.playerName,
        isHost: result.session.isHost,
      };
      saveRoomSession(session);
      saveLastPlayerName(parsedName.data);
      set({
        loading: false,
        room: result.room,
        pendingRoomPreview: null,
        session,
      });
      return result.room.roomCode;
    } catch (err) {
      set({ loading: false, error: formatError(err) });
      return null;
    }
  },

  joinExistingRoom: async (rawCode, rawName) => {
    const parsedName = PlayerNameSchema.safeParse(rawName);
    if (!parsedName.success) {
      set({
        error:
          parsedName.error.issues[0]?.message ??
          "El nombre del jugador no es válido.",
      });
      return null;
    }

    const parsedCode = RoomCodeSchema.safeParse(rawCode);
    if (!parsedCode.success) {
      set({
        error:
          parsedCode.error.issues[0]?.message ??
          "El código de sala no tiene un formato válido.",
      });
      return null;
    }

    set({ loading: true, error: null });
    try {
      const result = await joinRoom(parsedCode.data, parsedName.data);
      const session: StoredRoomSession = {
        roomCode: result.room.roomCode,
        playerId: result.session.playerId,
        sessionToken: result.session.sessionToken,
        playerName: result.session.playerName,
        isHost: result.session.isHost,
      };
      saveRoomSession(session);
      saveLastPlayerName(parsedName.data);
      set({
        loading: false,
        room: result.room,
        pendingRoomPreview: null,
        session,
      });
      return result.room.roomCode;
    } catch (err) {
      set({ loading: false, error: formatError(err) });
      return null;
    }
  },

  enterRoomRoute: async (rawCode) => {
    const parsedCode = RoomCodeSchema.safeParse(rawCode);
    if (!parsedCode.success) {
      set({
        loading: false,
        room: null,
        pendingRoomPreview: null,
        session: null,
        error:
          parsedCode.error.issues[0]?.message ??
          "El código de sala en el enlace no es válido.",
      });
      return;
    }

    const code = parsedCode.data;
    const stored = loadRoomSession(code);

    set({ loading: true, error: null });
    if (stored) {
      try {
        const res = await validateRoomSession(code, stored.sessionToken);
        const refreshedSession: StoredRoomSession = {
          roomCode: res.room.roomCode,
          playerId: res.session.playerId,
          sessionToken: stored.sessionToken,
          playerName: res.session.playerName,
          isHost: res.session.isHost,
        };
        saveRoomSession(refreshedSession);
        set({
          loading: false,
          room: res.room,
          pendingRoomPreview: null,
          session: refreshedSession,
        });
        return;
      } catch (err) {
        if (err instanceof ApiClientError && err.code === "INVALID_SESSION") {
          clearRoomSession(code);
        } else if (
          err instanceof ApiClientError &&
          err.code === "ROOM_NOT_FOUND"
        ) {
          clearRoomSession(code);
          set({
            loading: false,
            room: null,
            pendingRoomPreview: null,
            session: null,
            error: err.message,
          });
          return;
        }
      }
    }

    try {
      const preview = await getRoomInfo(code);
      set({
        loading: false,
        room: null,
        pendingRoomPreview: preview,
        session: null,
      });
    } catch (err) {
      set({
        loading: false,
        room: null,
        pendingRoomPreview: null,
        session: null,
        error: formatError(err),
      });
    }
  },

  refreshRoomInfo: async () => {
    const currentRoom = get().room;
    if (!currentRoom) {
      return;
    }
    set({ loading: true, error: null });
    try {
      const updated = await getRoomInfo(currentRoom.roomCode);
      set({ loading: false, room: updated });
    } catch (err) {
      set({ loading: false, error: formatError(err) });
    }
  },

  leaveLocalView: () => {
    set({
      room: null,
      pendingRoomPreview: null,
      session: null,
      error: null,
    });
  },

  clearError: () => set({ error: null }),
}));
