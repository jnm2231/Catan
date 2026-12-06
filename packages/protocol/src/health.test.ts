import { describe, expect, it } from "vitest";
import { HealthResponseSchema, PROTOCOL_VERSION } from "./health.js";

describe("@catan/protocol health schema", () => {
  it("validates a valid health payload", () => {
    const parsed = HealthResponseSchema.parse({
      status: "ok",
      service: "hexia-worker",
      protocolVersion: PROTOCOL_VERSION,
      timestamp: new Date().toISOString(),
    });
    expect(parsed.status).toBe("ok");
    expect(parsed.protocolVersion).toBe(1);
  });

  it("rejects invalid health payloads", () => {
    const result = HealthResponseSchema.safeParse({
      status: "error",
      service: "",
    });
    expect(result.success).toBe(false);
  });
});
