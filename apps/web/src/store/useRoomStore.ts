import { create } from "zustand";
import { traceGameAction } from "../diagnostics/performance-trace.js";
import { reuseBoardGeometry } from "./board-geometry.js";
import {
  type ClientWsMessage,
  type GameActionDto,
  type LobbyConfigPatch,
  type LobbyConfig,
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
  redirectHome: boolean;
  pendingActionId: string | null;
  configDraft: LobbyConfig | null;

  checkServerHealth: () => Promise<void>;
  createNewRoom: (playerName: string, maxPlayers: number, horizons?: boolean) => Promise<string | null>;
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
  acknowledgeRedirect: () => void;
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
  let routeEpoch = 0;
  let leavingLobby = false;

  const reset = (error: string | null = null, redirectHome = false) => {
    routeEpoch += 1;
    leavingLobby = false;
    disposeSocket();
    set({
      loading: false, room: null, gameView: null, session: null, pendingRoomPreview: null,
      pendingActionId: null, configDraft: null, wsState: "disconnected", error, redirectHome,
    });
  };

  const endSession = (reason: string | null) => {
    const currentSession = get().session;
    if (currentSession) clearRoomSession(currentSession.roomCode);
    reset(reason, true);
  };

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
          if (wsState !== "connected") {
            if (wsState === "reconnecting") leavingLobby = false;
            set({ wsState, pendingActionId: null, configDraft: null });
          } else {
            set({ wsState });
          }
        }
      },
      onMessage: (msg) => {
        if (activeSocket !== client) {
          return;
        }
        switch (msg.type) {
          case "WELCOME":
          case "ROOM_SNAPSHOT": {
            const { session: currentSession, room, pendingActionId, gameView: previous, configDraft: draft } = get();
            if (!currentSession || msg.room.roomCode !== currentSession.roomCode ||
                msg.revision !== msg.room.revision || (room && room.revision > msg.revision) ||
                (msg.type === "WELCOME" && msg.playerId !== currentSession.playerId) ||
                (msg.gameView && (msg.gameView.viewerPlayerId !== currentSession.playerId ||
                  msg.gameView.revision !== msg.revision))) return;
            let updatedSession = currentSession;
            if (currentSession) {
              const isHostNow = msg.room.hostPlayerId === currentSession.playerId;
              if (currentSession.isHost !== isHostNow) {
                updatedSession = { ...currentSession, isHost: isHostNow };
                saveRoomSession(updatedSession);
              }
            }
            const next = msg.gameView;
            const gameView = next && previous && room?.roomCode === msg.room.roomCode &&
              previous.viewerPlayerId === next.viewerPlayerId
              ? { ...next, board: reuseBoardGeometry(previous.board, next.board) }
              : next;
            const awaitingConfig = draft && msg.type === "ROOM_SNAPSHOT" && msg.room.status === "LOBBY" &&
              msg.room.hostPlayerId === currentSession.playerId &&
              JSON.stringify(draft) !== JSON.stringify(msg.room.config);
            set({
              room: msg.room,
              configDraft: awaitingConfig ? draft : null,
              gameView,
              pendingActionId: msg.type === "WELCOME" || msg.acceptedActionId === pendingActionId || !msg.gameView
                ? null : pendingActionId,
              session: updatedSession,
              pendingRoomPreview: null,
            });
            break;
          }
          case "ACTION_REJECTED":
            if (msg.actionId === get().pendingActionId) set({ pendingActionId: null, error: msg.message });
            break;
          case "KICKED":
            endSession(msg.reason);
            break;
          case "ERROR":
            leavingLobby = false;
            if (msg.fatal && (msg.code === "INVALID_SESSION" || msg.code === "ROOM_NOT_FOUND")) {
              endSession(msg.message);
            } else {
              set({ error: msg.message, pendingActionId: null, configDraft: null });
            }
            break;
        }
      },
      onClosedPermanently: (code, reason) => {
        if (activeSocket !== client) return;
        activeSocket = null;
        activeSocketKey = null;
        if (code === WS_CLOSE_CODES.REPLACED_CONNECTION) {
          reset("Esta sesión se ha abierto en otra pestaña. Puedes retomarla aquí.");
        } else {
          endSession(code === WS_CLOSE_CODES.NORMAL_LEAVE && leavingLobby ? null :
            reason || "La sesión ha terminado.");
        }
      },
    });

    activeSocket = client;
    client.connect();
  };

  const sendWsAction = (message: ClientWsMessage): boolean => {
    if (activeSocket?.send(message)) return true;
    set({ error: "Todavía no hay conexión con la sala. Espera a que aparezca «En vivo»." });
    return false;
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
    redirectHome: false,
    configDraft: null,
    pendingActionId: null,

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

    createNewRoom: async (rawName, maxPlayers, horizons) => {
      const epoch = ++routeEpoch;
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
        const result = await createRoom(parsedName.data, maxPlayers, horizons);
        const session: StoredRoomSession = {
          roomCode: result.room.roomCode,
          playerId: result.session.playerId,
          sessionToken: result.session.sessionToken,
          playerName: result.session.playerName,
          isHost: result.session.isHost,
        };
        saveRoomSession(session);
        saveLastPlayerName(parsedName.data);
        if (epoch !== routeEpoch) return null;
        set({
          loading: false,
          room: result.room,
          pendingRoomPreview: null,
          session,
        });
        ensureSocketConnected(session.roomCode, session.sessionToken);
        return result.room.roomCode;
      } catch (err) {
        if (epoch === routeEpoch) set({ loading: false, error: formatError(err) });
        return null;
      }
    },

    joinExistingRoom: async (rawCode, rawName) => {
      const epoch = ++routeEpoch;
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
        if (epoch !== routeEpoch) return null;
        set({
          loading: false,
          room: result.room,
          pendingRoomPreview: null,
          session,
        });
        ensureSocketConnected(session.roomCode, session.sessionToken);
        return result.room.roomCode;
      } catch (err) {
        if (epoch === routeEpoch) set({ loading: false, error: formatError(err) });
        return null;
      }
    },

    enterRoomRoute: async (rawCode) => {
      reset();
      const epoch = routeEpoch;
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
          if (epoch !== routeEpoch) return;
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
          if (epoch !== routeEpoch) return;
          if (err instanceof ApiClientError && err.code === "INVALID_SESSION") {
            clearRoomSession(code);
          } else {
            if (err instanceof ApiClientError && err.code === "ROOM_NOT_FOUND") clearRoomSession(code);
            reset(formatError(err));
            return;
          }
        }
      }

      disposeSocket();
      try {
        const preview = await getRoomInfo(code);
        if (epoch !== routeEpoch) return;
        set({
          loading: false,
          room: null,
          pendingRoomPreview: preview,
          session: null,
        });
      } catch (err) {
        if (epoch !== routeEpoch) return;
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
      const { room, configDraft, session } = get();
      if (!room || room.hostPlayerId !== session?.playerId) return;
      const draft = LobbyConfigSchema.safeParse({ ...(configDraft ?? room.config), ...config });
      if (draft.success && sendWsAction({ type: "LOBBY_UPDATE_CONFIG", config })) {
        set({ error: null, configDraft: draft.data });
      }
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
      const { gameView, pendingActionId } = get();
      if (!gameView || pendingActionId) return;
      const actionId = crypto.randomUUID();
      if (sendWsAction({ type: "GAME_ACTION", actionId, expectedRevision: gameView.revision, action })) {
        if (gameView.previewTools) traceGameAction(action.type);
        set({ pendingActionId: actionId, error: null });
      }
    },

    leaveRoomPermanently: () => {
      if (get().room?.status === "LOBBY" && !leavingLobby) {
        leavingLobby = sendWsAction({ type: "LOBBY_LEAVE" });
      }
    },

    leaveLocalView: () => reset(),

    acknowledgeRedirect: () => set({ redirectHome: false }),

    clearError: () => set({ error: null }),
  };
});
