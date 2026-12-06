import {
  DEFAULT_LOBBY_CONFIG,
  type LobbyConfig,
  type LobbyConfigPatch,
  LobbyConfigSchema,
  PLAYER_COLORS,
  type PlayerColor,
} from "@catan/protocol";

export interface HostCandidate {
  readonly playerId: string;
  readonly seatIndex: number;
  readonly connected: boolean;
}

/** Picks the first unused color from the canonical 6-color palette. */
export function pickFirstFreeColor(
  usedColors: readonly PlayerColor[],
): PlayerColor {
  const taken = new Set(usedColors);
  for (const color of PLAYER_COLORS) {
    if (!taken.has(color)) {
      return color;
    }
  }
  return PLAYER_COLORS[0];
}

/**
 * Selects the next host when the current host leaves voluntarily:
 * prefers the lowest-seat connected remaining player, falling back to the
 * lowest-seat remaining player. Returns null if no players remain.
 */
export function selectNextHostId(
  players: readonly HostCandidate[],
  leavingPlayerId: string,
): string | null {
  const remaining = players
    .filter((p) => p.playerId !== leavingPlayerId)
    .sort((a, b) => a.seatIndex - b.seatIndex);

  const connectedCandidate = remaining.find((p) => p.connected);
  if (connectedCandidate) {
    return connectedCandidate.playerId;
  }
  return remaining[0]?.playerId ?? null;
}

/** Parses persisted JSON config safely, falling back to DEFAULT_LOBBY_CONFIG. */
export function parseStoredLobbyConfig(
  configJson: string,
  fallbackMaxPlayers: number,
): LobbyConfig {
  try {
    const raw = JSON.parse(configJson) as Record<string, unknown>;
    const parsed = LobbyConfigSchema.safeParse({
      ...raw,
      maxPlayers:
        typeof raw.maxPlayers === "number" ? raw.maxPlayers : fallbackMaxPlayers,
    });
    if (parsed.success) {
      return parsed.data;
    }
  } catch {
    // Fallback below
  }
  return {
    ...DEFAULT_LOBBY_CONFIG,
    maxPlayers: Math.min(6, Math.max(3, fallbackMaxPlayers)),
  };
}

/** Merges a host config patch and enforces capacity against seated players. */
export function mergeAndValidateLobbyConfig(
  current: LobbyConfig,
  patch: LobbyConfigPatch,
  currentPlayerCount: number,
): { ok: true; config: LobbyConfig } | { ok: false; message: string } {
  const merged = {
    ...current,
    ...patch,
  };
  const parsed = LobbyConfigSchema.safeParse(merged);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "La configuración de la sala no es válida.",
    };
  }
  if (parsed.data.maxPlayers < currentPlayerCount) {
    return {
      ok: false,
      message: `No puedes reducir el máximo de jugadores por debajo de los ${currentPlayerCount} ya presentes en la sala.`,
    };
  }
  return { ok: true, config: parsed.data };
}
