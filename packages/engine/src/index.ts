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
  type BuildingType,
  type CanAffordSummary,
  type TradeRates,
  type TradeOffer,
  type GameEventType,
  type GameEvent,
  type DiceRollRecord,
  type ProductionRecord,
  type GamePlayerState,
  type GameState,
  type GameAction,
  type PlayerPublicSummary,
  type PlayerView,
} from "./game/types.js";
export {
  RESOURCE_TYPES,
  BUILDING_COSTS,
  hasResources,
  subtractResources,
  addResources,
  canAffordBuilding,
  computeCanAfford,
} from "./game/costs.js";
export {
  getLegalBuildPositions,
  applyBuildAction,
  type LegalBuildPositions,
  type BuildAction,
  type BuildRejectionCode,
  type BuildActionResult,
} from "./game/building.js";
export {
  getPlayerTradeRates,
  applyTradeAction,
  type TradeAction,
  type TradeRejectionCode,
  type TradeActionResult,
} from "./game/trade.js";
export {
  TERRAIN_TO_RESOURCE,
  createEmptyResourceHand,
  createInitialBank,
  countResources,
  createInitialGameState,
  normalizeGameState,
  getLegalSetupPositions,
  applyGameAction,
  projectStateForPlayer,
  type InitialPlayerInput,
  type CreateInitialGameStateOptions,
  type LegacyGameStateInput,
  type ActionRejectionCode,
  type ApplyActionOptions,
  type ApplyActionResult,
} from "./game/setup.js";
