import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

type Person = {
  id: string;
  name: string;
  role: string;
  team: string;
  location: string;
  reportsTo: string;
  remit: string;
};

type Place = {
  id: string;
  name: string;
  location: string;
  portfolio: string;
  type: string;
  value: string;
  status: string;
  management: string;
  summary: string;
};

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function csvCell(value: unknown): string {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv<T extends Record<string, unknown>>(rows: T[], headers: Array<keyof T>): string {
  return [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(",")),
  ].join("\n") + "\n";
}

const defaultSource = path.resolve(
  process.cwd(),
  "../../alex-wilson-opportunities-mcp/lib/intranet.ts",
);
const source = path.resolve(argValue("--source") ?? defaultSource);
const output = path.resolve(argValue("--output") ?? path.join(process.cwd(), "data"));

const directory = (await import(pathToFileURL(source).href)) as {
  people: Person[];
  places: Place[];
};

if (directory.people.length !== 101) {
  throw new Error(`Expected 101 people records, found ${directory.people.length}.`);
}
if (directory.places.length !== 10) {
  throw new Error(`Expected 10 property records, found ${directory.places.length}.`);
}

const staff = directory.people.map((person) => ({
  staff_id: person.id,
  name: person.name,
  role: person.role,
  team: person.team,
  location: person.location,
  reports_to: person.reportsTo,
  operating_remit: person.remit,
}));

const properties = directory.places.map((place) => ({
  property_id: place.id,
  name: place.name,
  location: place.location,
  portfolio: place.portfolio,
  property_type: place.type,
  opening_value: place.value,
  status: place.status,
  management: place.management,
  summary: place.summary,
}));

mkdirSync(output, { recursive: true });
writeFileSync(
  path.join(output, "aw_holdings_staff.csv"),
  toCsv(staff, [
    "staff_id",
    "name",
    "role",
    "team",
    "location",
    "reports_to",
    "operating_remit",
  ]),
);
writeFileSync(
  path.join(output, "aw_holdings_properties.csv"),
  toCsv(properties, [
    "property_id",
    "name",
    "location",
    "portfolio",
    "property_type",
    "opening_value",
    "status",
    "management",
    "summary",
  ]),
);

console.log(`Wrote ${staff.length} staff and ${properties.length} property records to ${output}.`);
