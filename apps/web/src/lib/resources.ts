import { RESOURCE_LABELS_ES, RESOURCE_TYPES } from "@catan/engine";

export const RESOURCES = RESOURCE_TYPES.map((key) => ({
  key,
  label: RESOURCE_LABELS_ES[key],
}));
