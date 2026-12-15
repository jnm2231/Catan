import type { BoardStateDto } from "@catan/protocol";
import type { BoardSelection } from "../../lib/placements.js";
import type { Island } from "../../lib/island-projection.js";
import { Dialog } from "../Dialog.js";
import { PORT_LABELS_ES, TERRAIN_LABELS_ES } from "../board/TerrainArt.js";

const MODES = { fixed: "Fijo", classic_random: "Aleatorio clásico", balanced_random: "Aleatorio equilibrado" };

export function BoardDetails({ board, island, selection, roomCode, target, close }: {
  board: BoardStateDto;
  island: Island;
  selection: BoardSelection;
  roomCode: string;
  target: number;
  close: () => void;
}) {
  const { topology } = island;
  const ids = selection?.kind === "vertex" ? topology.vertexToHexes[selection.id]
    : selection?.kind === "edge" ? topology.edgeToHexes[selection.id] : [];
  const selected = [...island.land,...island.sea].filter((hex) => ids?.includes(hex.id));
  const port = selection?.kind === "vertex" ? board.ports.find((p) => p.vertices.includes(selection.id))
    : board.ports.find((p) => p.edgeId === selection?.id);

  return (
    <Dialog title="Información del tablero" className="board-details" onClose={close} testId="selection-inspector">
      {selection && (
        <div className="inspection">
          <h3 className="hud-eyebrow">{selection.kind === "vertex" ? "Vértice" : "Arista"} · {selection.id}</h3>
          <p>{selected.map((hex) => TERRAIN_LABELS_ES[hex.terrain] +
            (hex.numberToken ? " (" + hex.numberToken + ")" : "")).join(" · ")}</p>
          {port && <p>{PORT_LABELS_ES[port.kind]}</p>}
        </div>
      )}
      <dl className="facts">
        <dt>Sala</dt><dd>{roomCode}</dd>
        <dt>Objetivo</dt><dd>{target} PV</dd>
        <dt>Tablero</dt><dd data-testid="board-layout-label">
          {board.layoutId === "extended_5_6" ? "Ampliado 5–6 jugadores" : "Estándar 3–4 jugadores"}
        </dd>
        {island.sea.length>0 && <><dt>Horizontes</dt><dd>{island.coasts.length-1} islas · {island.sea.length} de mar</dd></>}
        <dt>Generación</dt><dd>{MODES[board.generationMode]}</dd>
        <dt>Semilla</dt><dd><code data-testid="board-seed">{board.seed}</code></dd>
      </dl>
      <p data-testid="board-stats">{topology.hexIds.length} losetas · {topology.vertexIds.length} vértices · {topology.edgeIds.length} aristas · {board.ports.length} puertos</p>
      <h3 className="hud-eyebrow">Controles</h3>
      <p>Arrastra para recorrer la isla. Amplía con dos dedos o con la rueda. Haz doble clic para volver al centro.</p>
      <p>Al construir, recorre las posiciones con las flechas y confirma con Intro. También puedes tocar una posición y confirmarla.</p>
      <p>Toca un recurso para ver su tarifa en el banco o un jugador para comerciar con él.</p>
    </Dialog>
  );
}
