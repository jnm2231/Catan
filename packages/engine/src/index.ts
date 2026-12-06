export { ENGINE_VERSION, type ModuleId, type GameModule } from "./core/types.js";
export { createSeededRng, type DeterministicRng } from "./core/prng.js";
export {
  type ResourceType,
  type TerrainType,
  type PortKind,
  type BoardLayoutId,
  type BoardGenerationMode,
  type BoardHex,
  type BoardPort,
  type BoardState,
} from "./board/types.js";
export {
  NUMBER_PIPS,
  STANDARD_3_4_LAND_COORDS,
  EXTENDED_5_6_LAND_COORDS,
  BOARD_LAYOUTS,
  type BoardLayoutSpec,
} from "./board/layouts.js";
export { generateBoard, type GenerateBoardOptions } from "./board/generator.js";
export {
  type ResourceHand,
  type PieceSupply,
  type VertexPiece,
  type EdgePiece,
  type GamePhase,
  type SetupSubStep,
  type GameEventType,
  type GameEvent,
  type GamePlayerState,
  type GameState,
  type GameAction,
  type PlayerPublicSummary,
  type PlayerView,
} from "./game/types.js";
export {
  TERRAIN_TO_RESOURCE,
  createEmptyResourceHand,
  createInitialBank,
  countResources,
  createInitialGameState,
  getLegalSetupPositions,
  applyGameAction,
  projectStateForPlayer,
  type InitialPlayerInput,
  type CreateInitialGameStateOptions,
  type ActionRejectionCode,
  type ApplyActionResult,
} from "./game/setup.js";
