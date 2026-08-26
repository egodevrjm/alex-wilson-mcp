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

export function clearDatasetCache(): void {
  cache.clear();
}
