import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/theme.css";
import "./styles/app.css";
import "./styles/controls.css";
import "./styles/menu.css";
import "./styles/lobby.css";
import "./styles/board.css";
import "./styles/exchange.css";
import "./styles/resource-selection.css";
import "./styles/development.css";
import "./styles/game.css";
import "./styles/game-dialogs.css";
import "./styles/mobile-game.css";
import "./styles/motion.css";
import { App } from "./App.js";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("No se encontró el contenedor raíz #root.");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
