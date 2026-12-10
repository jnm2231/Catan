import { useCallback, useEffect, useState } from "react";
import { BoardScreen } from "./components/BoardScreen.js";
import { DirectJoinScreen } from "./components/DirectJoinScreen.js";
import { HexiaEmblem } from "./components/HexiaEmblem.js";
import { HomeScreen } from "./components/HomeScreen.js";
import { RoomScreen } from "./components/RoomScreen.js";
import { useRoomStore } from "./store/useRoomStore.js";

function parseRoomCodeFromPath(pathname: string): string | null {
  const match = /^\/room\/([^/]+)\/?$/.exec(pathname);
  if (!match?.[1]) {
    return null;
  }
  return decodeURIComponent(match[1]);
}

export function App() {
  const [routeCode, setRouteCode] = useState<string | null>(() =>
    parseRoomCodeFromPath(window.location.pathname),
  );

  const serverOnline = useRoomStore((s) => s.serverOnline);
  const protocolVersion = useRoomStore((s) => s.protocolVersion);
  const loading = useRoomStore((s) => s.loading);
  const error = useRoomStore((s) => s.error);
  const room = useRoomStore((s) => s.room);
  const gameView = useRoomStore((s) => s.gameView);
  const pendingRoomPreview = useRoomStore((s) => s.pendingRoomPreview);
  const session = useRoomStore((s) => s.session);
  const kickedRedirect = useRoomStore((s) => s.kickedRedirect);

  const checkServerHealth = useRoomStore((s) => s.checkServerHealth);
  const enterRoomRoute = useRoomStore((s) => s.enterRoomRoute);
  const leaveLocalView = useRoomStore((s) => s.leaveLocalView);
  const acknowledgeKickRedirect = useRoomStore(
    (s) => s.acknowledgeKickRedirect,
  );
  const clearError = useRoomStore((s) => s.clearError);

  useEffect(() => {
    void checkServerHealth();
  }, [checkServerHealth]);

  useEffect(() => {
    const handlePopState = () => {
      setRouteCode(parseRoomCodeFromPath(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (kickedRedirect) {
      window.history.replaceState(null, "", "/");
      setRouteCode(null);
      acknowledgeKickRedirect();
    }
  }, [kickedRedirect, acknowledgeKickRedirect]);

  useEffect(() => {
    if (routeCode) {
      const state = useRoomStore.getState();
      if (state.kickedRedirect) {
        return;
      }
      const currentSession = state.session;
      const currentRoom = state.room;
      if (
        !currentSession ||
        !currentRoom ||
        currentRoom.roomCode !== routeCode.toUpperCase()
      ) {
        void enterRoomRoute(routeCode);
      }
    } else {
      const state = useRoomStore.getState();
      if (state.room || state.session || state.pendingRoomPreview) {
        leaveLocalView();
      }
    }
  }, [routeCode, enterRoomRoute, leaveLocalView]);

  const navigateToRoom = useCallback((code: string) => {
    const targetPath = `/room/${encodeURIComponent(code)}`;
    window.history.pushState(null, "", targetPath);
    setRouteCode(code);
  }, []);

  const navigateHome = useCallback(() => {
    window.history.pushState(null, "", "/");
    setRouteCode(null);
    leaveLocalView();
  }, [leaveLocalView]);

  const isInGame = Boolean(
    routeCode &&
      room &&
      session &&
      (room.status === "PLAYING" || room.status === "FINISHED") &&
      room.board,
  );

  return (
    <div className={`app-shell ${isInGame ? "is-in-game" : ""}`}>
      {!isInGame && (
        <header className="topbar">
          <a
            href="/"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              navigateHome();
            }}
          >
            <HexiaEmblem />
            <div className="brand-text">
              <h1>Hexia</h1>
              <p>Juego de mesa hexagonal multijugador</p>
            </div>
          </a>

          <div
            className={`server-pill ${
              serverOnline === true
                ? "online"
                : serverOnline === false
                  ? "offline"
                  : ""
            }`}
            data-testid="server-status"
          >
            <span className="status-dot" aria-hidden="true" />
            {serverOnline === true
              ? `Servidor activo · v${protocolVersion ?? 1}`
              : serverOnline === false
                ? "Servidor sin conexión"
                : "Conectando..."}
          </div>
        </header>
      )}

      <main className={`main-container ${isInGame ? "is-in-game" : ""}`}>
        {error && (
          <div
            className={`error-banner ${isInGame ? "is-floating" : ""}`}
            role="alert"
            data-testid="error-banner"
          >
            <span>{error}</span>
            <button
              type="button"
              className="error-close"
              aria-label="Cerrar aviso"
              onClick={clearError}
            >
              ×
            </button>
          </div>
        )}

        {!routeCode ? (
          <HomeScreen onNavigateToRoom={navigateToRoom} />
        ) : room &&
          session &&
          (room.status === "PLAYING" || room.status === "FINISHED") &&
          room.board ? (
          <BoardScreen
            room={room}
            board={gameView?.board ?? room.board}
            gameView={gameView}
            session={session}
            onLeaveRoom={navigateHome}
            onNavigateHome={navigateHome}
          />
        ) : room && session ? (
          <RoomScreen
            room={room}
            session={session}
            onLeaveRoom={navigateHome}
          />
        ) : loading ? (
          <section className="hero-card">
            <p>Comprobando sala {routeCode}...</p>
          </section>
        ) : (
          <DirectJoinScreen
            roomCode={routeCode}
            preview={pendingRoomPreview}
            onGoHome={navigateHome}
          />
        )}
      </main>
    </div>
  );
}
