import { create } from "zustand";
import {
  type ClientWsMessage,
  type GameActionDto,
  type LobbyConfigPatch,
  LobbyConfigSchema,
  type PlayerColor,
  PlayerNameSchema,
  type PlayerViewDto,
  RoomCodeSchema,
  type RoomInfo,
  WS_CLOSE_CODES,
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
  LobbySocketClient,
  type WsConnectionState,
} from "../lib/lobby-socket.js";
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
  gameView: PlayerViewDto | null;
  pendingRoomPreview: RoomInfo | null;
  session: StoredRoomSession | null;
  wsState: WsConnectionState;
  kickedRedirect: boolean;

  checkServerHealth: () => Promise<void>;
  createNewRoom: (playerName: string, maxPlayers: number) => Promise<string | null>;
  joinExistingRoom: (roomCode: string, playerName: string) => Promise<string | null>;
  enterRoomRoute: (rawCode: string) => Promise<void>;
  selectColor: (color: PlayerColor) => void;
  toggleReady: () => void;
  updateConfig: (config: LobbyConfigPatch) => void;
  setBotCount: (count: number) => void;
  kickPlayer: (targetPlayerId: string) => void;
  transferHost: (targetPlayerId: string) => void;
  startGame: () => void;
  returnToLobby: () => void;
  sendGameAction: (action: GameActionDto) => void;
  leaveRoomPermanently: () => void;
  leaveLocalView: () => void;
  acknowledgeKickRedirect: () => void;
  clearError: () => void;
}

let activeSocket: LobbySocketClient | null = null;
let activeSocketKey: string | null = null;

function disposeSocket(): void {
  if (activeSocket) {
    activeSocket.disconnect();
    activeSocket = null;
    activeSocketKey = null;
  }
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

export const useRoomStore = create<RoomStoreState>((set, get) => {
  const ensureSocketConnected = (
    roomCode: string,
    sessionToken: string,
  ): void => {
    const key = `${roomCode}:${sessionToken}`;
    if (activeSocket && activeSocketKey === key) {
      return;
    }
    disposeSocket();
    activeSocketKey = key;

    const client = new LobbySocketClient(roomCode, sessionToken, {
      onStateChange: (wsState) => {
        if (activeSocket === client) {
          set({ wsState });
        }
      },
      onMessage: (msg) => {
        if (activeSocket !== client) {
          return;
        }
        switch (msg.type) {
          case "WELCOME":
          case "ROOM_SNAPSHOT": {
            const currentSession = get().session;
            let updatedSession = currentSession;
            if (currentSession) {
              const isHostNow = msg.room.hostPlayerId === currentSession.playerId;
              if (currentSession.isHost !== isHostNow) {
                updatedSession = { ...currentSession, isHost: isHostNow };
                saveRoomSession(updatedSession);
              }
            }
            set({
              room: msg.room,
              gameView: msg.gameView ?? null,
              session: updatedSession,
              pendingRoomPreview: null,
            });
            break;
          }
          case "ACTION_REJECTED": {
            set({ error: msg.message });
            break;
          }
          case "KICKED": {
            const currentSession = get().session;
            if (currentSession) {
              clearRoomSession(currentSession.roomCode);
            }
            disposeSocket();
            set({
              room: null,
              gameView: null,
              pendingRoomPreview: null,
              session: null,
              wsState: "disconnected",
              kickedRedirect: true,
              error: msg.reason,
            });
            break;
          }
          case "ERROR": {
            set({ error: msg.message });
            if (msg.fatal && msg.code === "INVALID_SESSION") {
              const currentSession = get().session;
              if (currentSession) {
                clearRoomSession(currentSession.roomCode);
              }
              disposeSocket();
              set({
                room: null,
                gameView: null,
                pendingRoomPreview: null,
                session: null,
              });
            }
            break;
          }
        }
      },
      onClosedPermanently: (code, reason) => {
        if (activeSocket !== client) {
          return;
        }
        activeSocket = null;
        activeSocketKey = null;
        if (
          code === WS_CLOSE_CODES.KICKED ||
          code === WS_CLOSE_CODES.INVALID_SESSION
        ) {
          const currentSession = get().session;
          if (currentSession) {
            clearRoomSession(currentSession.roomCode);
          }
          set({
            room: null,
            pendingRoomPreview: null,
            session: null,
            kickedRedirect: code === WS_CLOSE_CODES.KICKED,
            error:
              reason ||
              (code === WS_CLOSE_CODES.KICKED
                ? "Has sido expulsado de la sala."
                : "Tu sesión en la sala ha caducado."),
          });
        } else if (code === WS_CLOSE_CODES.REPLACED_CONNECTION) {
          set({
            error:
              "Se abrió esta misma sesión en otra pestaña. Recarga si quieres retomarla aquí.",
          });
        }
      },
    });

    activeSocket = client;
    client.connect();
  };

  const sendWsAction = (message: ClientWsMessage): void => {
    if (!activeSocket) {
      set({
        error:
          "La conexión con la sala se cerró (por ejemplo, si abriste esta misma sesión en otra pestaña o reiniciaste el servidor). Recarga la página (F5) para reconectar.",
      });
      return;
    }
    if (!activeSocket.send(message)) {
      set({
        error:
          "Reconectando con la sala... Espera un instante o comprueba que el servidor local ('pnpm dev') esté activo.",
      });
    }
  };

  return {
    serverOnline: null,
    protocolVersion: null,
    loading: false,
    error: null,
    room: null,
    gameView: null,
    pendingRoomPreview: null,
    session: null,
    wsState: "disconnected",
    kickedRedirect: false,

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
        ensureSocketConnected(session.roomCode, session.sessionToken);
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
        ensureSocketConnected(session.roomCode, session.sessionToken);
        return result.room.roomCode;
      } catch (err) {
        set({ loading: false, error: formatError(err) });
        return null;
      }
    },

    enterRoomRoute: async (rawCode) => {
      const parsedCode = RoomCodeSchema.safeParse(rawCode);
      if (!parsedCode.success) {
        disposeSocket();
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
          ensureSocketConnected(
            refreshedSession.roomCode,
            refreshedSession.sessionToken,
          );
          return;
        } catch (err) {
          if (err instanceof ApiClientError && err.code === "INVALID_SESSION") {
            clearRoomSession(code);
          } else if (
            err instanceof ApiClientError &&
            err.code === "ROOM_NOT_FOUND"
          ) {
            clearRoomSession(code);
            disposeSocket();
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

      disposeSocket();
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

    selectColor: (color) => {
      set({ error: null });
      sendWsAction({ type: "LOBBY_SELECT_COLOR", color });
    },

    toggleReady: () => {
      const { room, session } = get();
      if (!room || !session) {
        return;
      }
      const me = room.players.find((p) => p.playerId === session.playerId);
      if (!me) {
        return;
      }
      set({ error: null });
      sendWsAction({ type: "LOBBY_TOGGLE_READY", ready: !me.isReady });
    },

    updateConfig: (config) => {
      const { room, session } = get();
      if (
        room &&
        session &&
        room.hostPlayerId === session.playerId &&
        (config.maxPlayers === undefined ||
          config.maxPlayers >= room.players.length)
      ) {
        const merged = LobbyConfigSchema.safeParse({
          ...room.config,
          ...Object.fromEntries(
            Object.entries(config).filter(([, value]) => value !== undefined),
          ),
        });
        if (merged.success) {
          set({
            error: null,
            room: {
              ...room,
              maxPlayers: merged.data.maxPlayers,
              config: merged.data,
            },
          });
        } else {
          set({ error: null });
        }
      } else {
        set({ error: null });
      }
      sendWsAction({ type: "LOBBY_UPDATE_CONFIG", config });
    },

    setBotCount: (count) => {
      set({ error: null });
      sendWsAction({ type: "LOBBY_SET_BOTS", count });
    },

    kickPlayer: (targetPlayerId) => {
      set({ error: null });
      sendWsAction({ type: "LOBBY_KICK_PLAYER", targetPlayerId });
    },

    transferHost: (targetPlayerId) => {
      set({ error: null });
      sendWsAction({ type: "LOBBY_TRANSFER_HOST", targetPlayerId });
    },

    startGame: () => {
      set({ error: null });
      sendWsAction({ type: "LOBBY_START_GAME" });
    },

    returnToLobby: () => {
      set({ error: null });
      sendWsAction({ type: "LOBBY_RETURN_TO_LOBBY" });
    },

    sendGameAction: (action) => {
      const state = get();
      const expectedRevision =
        state.gameView?.revision ?? state.room?.revision ?? 0;
      set({ error: null });
      sendWsAction({
        type: "GAME_ACTION",
        actionId: crypto.randomUUID(),
        expectedRevision,
        action,
      });
    },

    leaveRoomPermanently: () => {
      const { session } = get();
      if (activeSocket) {
        activeSocket.send({ type: "LOBBY_LEAVE" });
      }
      if (session) {
        clearRoomSession(session.roomCode);
      }
      disposeSocket();
      set({
        room: null,
        gameView: null,
        pendingRoomPreview: null,
        session: null,
        wsState: "disconnected",
        error: null,
      });
    },

    leaveLocalView: () => {
      disposeSocket();
      set({
        room: null,
        gameView: null,
        pendingRoomPreview: null,
        session: null,
        wsState: "disconnected",
        error: null,
      });
    },

    acknowledgeKickRedirect: () => set({ kickedRedirect: false }),

    clearError: () => set({ error: null }),
  };
});
