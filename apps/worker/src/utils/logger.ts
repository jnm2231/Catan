export type LogLevel = "info" | "warn" | "error";

function writeLog(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>,
): void {
  const entry = {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...(meta ?? {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function logInfo(event: string, meta?: Record<string, unknown>): void {
  writeLog("info", event, meta);
}

export function logWarn(event: string, meta?: Record<string, unknown>): void {
  writeLog("warn", event, meta);
}

export function logError(event: string, meta?: Record<string, unknown>): void {
  writeLog("error", event, meta);
}
