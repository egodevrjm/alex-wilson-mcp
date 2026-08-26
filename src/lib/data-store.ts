import { readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";

import { DATASETS, type DatasetId } from "./catalog";

export type DataRow = Record<string, string>;

const cache = new Map<DatasetId, DataRow[]>();

function dataRoot(): string {
  return path.join(process.cwd(), "data");
}

export function loadDataset(datasetId: DatasetId): DataRow[] {
  const cached = cache.get(datasetId);
  if (cached) return cached;

  const definition = DATASETS[datasetId];
  const csv = readFileSync(path.join(dataRoot(), definition.file), "utf8");
  const rows = parse(csv, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    relax_column_count: false,
  }) as DataRow[];

  cache.set(datasetId, rows);
  return rows;
}

export function datasetHeaders(datasetId: DatasetId): string[] {
  return Object.keys(loadDataset(datasetId)[0] ?? {});
}

export function splitList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function normalize(value: string | undefined): string {
  return (value ?? "").trim().toLocaleLowerCase("en-GB");
}

export function rowText(row: DataRow): string {
  return normalize(Object.values(row).join(" "));
}

/**
 * Row text with identity keys left out.
 *
 * entity_id is frozen at whatever a character was called when the row was
 * created, so several ids still carry pre-rename surnames - entity_theo_vale
 * is now Theo Pritchard, entity_ivo_sterling is now Ivo Cartwright. Scanning
 * ids meant a search for "Vale" or "Sterling" returned people who have not
 * been called that for years. Use this for anything the user typed; resolve_entity
 * still uses rowText, because there the id is legitimately part of the target.
 */
export function searchableText(row: DataRow): string {
  return normalize(
    Object.entries(row)
      .filter(([field]) => !IDENTITY_FIELDS.has(field))
      .map(([, value]) => value)
      .join(" "),
  );
}

const IDENTITY_FIELDS = new Set(["entity_id"]);

export function clearDatasetCache(): void {
  cache.clear();
}
