import { useCallback, useEffect, useRef, useState } from "react";
import { DirectJoinScreen } from "./components/DirectJoinScreen.js";
import { MenuShell } from "./components/MenuShell.js";
import { Sea } from "./components/art/Sea.js";
import { LineIcon } from "./components/icons/LineIcon.js";
import { HomeScreen } from "./components/HomeScreen.js";
import { RoomScreen } from "./components/RoomScreen.js";
import { useRoomStore } from "./store/useRoomStore.js";

function parseRoomCodeFromPath(pathname: string): string | null {
  const match = /^\/room\/([^/]+)\/?$/.exec(pathname);
  if (!match?.[1]) {
    return null;
  }
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

// Fetch the table alongside room authentication. The menu never needs the
// camera, geometry, animations, dialogs or their styles.
function useBoardScreen(inRoom: boolean) {
  type BoardModule = typeof import("./components/BoardScreen.js");
  const [board, setBoard] = useState<BoardModule | "unavailable" | null>(null);
  const boardRequest = useRef<Promise<BoardModule> | null>(null);
  useEffect(() => {
    if (!inRoom || board) return;
    let active = true;
    // A second Vite import can skip waiting for an already requested stylesheet.
    boardRequest.current ??= import("./components/BoardScreen.js");
    void boardRequest.current.then(
      (module) => { if (active) setBoard(module); },
      () => { if (active) setBoard("unavailable"); },
    );
    return () => { active = false; };
  }, [inRoom, board]);
  return board;
}

export function App() {
  const [routeCode, setRouteCode] = useState<string | null>(() =>
    parseRoomCodeFromPath(window.location.pathname),
  );

  const board = useBoardScreen(Boolean(routeCode));
  const loading = useRoomStore((s) => s.loading);
  const error = useRoomStore((s) => s.error);
  const room = useRoomStore((s) => s.room);
  const gameView = useRoomStore((s) => s.gameView);
  const pendingRoomPreview = useRoomStore((s) => s.pendingRoomPreview);
  const session = useRoomStore((s) => s.session);
  const redirectHome = useRoomStore((s) => s.redirectHome);

  const checkServerHealth = useRoomStore((s) => s.checkServerHealth);
  const enterRoomRoute = useRoomStore((s) => s.enterRoomRoute);
  const leaveLocalView = useRoomStore((s) => s.leaveLocalView);
  const acknowledgeRedirect = useRoomStore(
    (s) => s.acknowledgeRedirect,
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
    if (redirectHome) {
      window.history.replaceState(null, "", "/");
      setRouteCode(null);
      acknowledgeRedirect();
    }
  }, [redirectHome, acknowledgeRedirect]);

  useEffect(() => {
    if (routeCode) {
      const state = useRoomStore.getState();
      if (state.redirectHome) {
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
      if (state.room || state.session || state.pendingRoomPreview || state.loading) {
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

  const entered = routeCode && room?.roomCode === routeCode.toUpperCase() && session && room;
  const inGame = entered && entered.status !== "LOBBY";
  const menu = !entered;
  const shell = inGame ? "is-in-game" : menu ? "is-menu" : "is-lobby";

  return (
    <div className={`app-shell ${shell}`}>
      {!inGame && <Sea compass={!menu} />}
      <main className={`main-container ${shell}`}>
        {error && (
          <div className="error-banner" role="alert" data-testid="error-banner">
            <span>{error}</span>
            <button type="button" className="icon-btn" aria-label="Cerrar aviso" onClick={clearError}>
              <LineIcon kind="close" size={18}/>
            </button>
          </div>
        )}
        {entered && session ? (
          inGame ? (
            gameView && board && board !== "unavailable"
              ? <board.BoardScreen key={entered.roomCode} room={entered} view={gameView} leave={navigateHome}/>
              : <div className="game-loading">
                <Sea compass/>
                {board === "unavailable" ? <>
                  <p role="alert" className="text-in">No se ha podido cargar el tablero.</p>
                  <button type="button" className="plain-btn text-in" onClick={() => window.location.reload()}>Volver a cargar</button>
                </> : <p role="status">{gameView ? "Preparando el tablero…" : "Conectando con la partida…"}</p>}
                <button type="button" className="plain-btn" onClick={navigateHome}>Volver al inicio</button>
              </div>
          ) : <RoomScreen room={entered} session={session} />
        ) : (
          <MenuShell>
            {!routeCode ? <HomeScreen onNavigateToRoom={navigateToRoom} />
              : loading && !pendingRoomPreview ? <p className="menu-loading" role="status">Comprobando la sala…</p>
              : <DirectJoinScreen roomCode={routeCode} preview={pendingRoomPreview} onGoHome={navigateHome}/>}
          </MenuShell>
        )}
      </main>
    </div>
  );
}
