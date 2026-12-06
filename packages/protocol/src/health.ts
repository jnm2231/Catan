import { z } from "zod";

export const PROTOCOL_VERSION = 1 as const;

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.string().min(1),
  protocolVersion: z.number().int().positive(),
  environment: z.string().min(1).optional(),
  timestamp: z.string().datetime(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
