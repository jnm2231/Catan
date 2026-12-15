import type { EdgeId, HexId, VertexId } from "@catan/geometry";
import { z } from "zod";
import { BoardGenerationModeSchema } from "./lobby-config.js";

export const HexIdSchema = z
  .string()
  .regex(/^H:-?\d+,-?\d+$/)
  .transform((v) => v as HexId);

export const VertexIdSchema = z
  .string()
  .regex(/^V:-?\d+,-?\d+:(N|S)$/)
  .transform((v) => v as VertexId);

export const EdgeIdSchema = z
  .string()
  .regex(/^E:-?\d+,-?\d+:(NE|E|SE)$/)
  .transform((v) => v as EdgeId);

export const AxialCoordSchema = z.object({
  q: z.number().int(),
  r: z.number().int(),
});

export const ResourceTypeSchema = z.enum([
  "lumber",
  "brick",
  "wool",
  "grain",
  "ore",
]);

export const TerrainTypeSchema = z.enum([
  "forest",
  "hills",
  "pasture",
  "fields",
  "mountains",
  "desert",
  "gold",
  "sea",
]);

export const PortKindSchema = z.enum([
  "generic",
  "lumber",
  "brick",
  "wool",
  "grain",
  "ore",
]);

export const BoardLayoutIdSchema = z.enum(["standard_3_4", "extended_5_6"]);

export const BoardHexSchema = z.object({
  island: z.number().int().min(0).max(5).optional(),
  id: HexIdSchema,
  coord: AxialCoordSchema,
  terrain: TerrainTypeSchema,
  numberToken: z.number().int().min(2).max(12).nullable(),
  visibility: z.enum(["public", "hidden"]),
});

export const BoardPortSchema = z.object({
  id: z.string().min(1),
  edgeId: EdgeIdSchema,
  seaHexId: HexIdSchema,
  landHexId: HexIdSchema,
  vertices: z.tuple([VertexIdSchema, VertexIdSchema]),
  kind: PortKindSchema,
});

export const BoardStateSchema = z.object({
  layoutId: BoardLayoutIdSchema,
  seed: z.string().min(1),
  generationMode: BoardGenerationModeSchema,
  hexes: z.array(BoardHexSchema),
  ports: z.array(BoardPortSchema),
  pirateHexId: HexIdSchema.nullable().optional(),
  robberHexId: HexIdSchema.nullable(),
});

export type BoardStateDto = z.infer<typeof BoardStateSchema>;
