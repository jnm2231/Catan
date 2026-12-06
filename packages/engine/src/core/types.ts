export const ENGINE_VERSION = "0.1.0" as const;

export type ModuleId = string;

/**
 * Declarative module contract used by the rule compiler in upcoming milestones.
 * Kept minimal until base game rules are introduced in Phase II.
 */
export interface GameModule {
  readonly id: ModuleId;
  readonly version: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly priority: number;
  readonly requires: readonly ModuleId[];
  readonly conflictsWith: readonly ModuleId[];
}
