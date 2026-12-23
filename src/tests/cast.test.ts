import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { parse } from "csv-parse/sync";

import {
  CAST_ROOMS,
  ageOnCast,
  getCastGroup,
  getCastMember,
  listCastGroups,
  loadCastPool,
  selectCastCandidates,
} from "../lib/cast";
import { loadPartnerPool } from "../lib/partners";

const pool = loadCastPool();

test("pool loads, every id is unique and every tie points at a real person", () => {
  assert.ok(pool.members.length >= 36, `only ${pool.members.length} people`);
  assert.equal(new Set(pool.members.map((m) => m.id)).size, pool.members.length);
  const ids = new Set(pool.members.map((m) => m.id));
  for (const member of pool.members) {
    for (const tie of member.ties) assert.ok(ids.has(tie.to), `${member.id} -> ${tie.to}`);
    assert.notEqual(member.ties.some((tie) => tie.to === member.id), true, `${member.id} tied to self`);
  }
});

test("everyone is an adult on 1 August 2025 and partner_eligible is women only", () => {
  for (const member of pool.members) {
    assert.ok(ageOnCast(member, { year: 2025, month: 8, day: 1 }) >= 18, `${member.id} under 18`);
    if (member.partner_eligible) assert.equal(member.sex, "female", member.id);
  }
});

test("each group has a mix and nobody in a group duplicates another's name", () => {
  for (const group of pool.groups) {
    const members = pool.members.filter((m) => m.group_id === group.id);
    assert.ok(members.length >= 4, `${group.id} is small`);
    assert.ok(members.some((m) => m.sex === "female") && members.some((m) => m.sex === "male"), `${group.id} is single-sex`);
  }
  const names = pool.members.map((m) => m.name.toLowerCase());
  assert.equal(new Set(names).size, names.length);
});

test("no cast surname clashes with the partner pool or the roster datasets", () => {
  const surname = (name: string) => name.split(" ").at(-1)!.toLowerCase();
  const partnerSurnames = new Set(loadPartnerPool().entries.map((e) => surname(e.name)));
  const rosterWords = new Set<string>();
  const dataDir = path.join(process.cwd(), "data");
  for (const file of readdirSync(dataDir).filter((f) => f.endsWith(".csv"))) {
    const rows: string[][] = parse(readFileSync(path.join(dataDir, file), "utf8"), { relax_column_count: true });
    for (const row of rows) for (const cell of row) if (cell.length < 40) for (const word of cell.toLowerCase().split(/\s+/)) rosterWords.add(word);
  }
  for (const member of pool.members) {
    if (member.society) continue; // titled names are checked against real peerages by hand
    const last = surname(member.name);
    assert.ok(!partnerSurnames.has(last), `${member.id} shares a surname with the partner pool`);
    assert.ok(!rosterWords.has(last), `${member.id} surname appears in a roster dataset`);
  }
});

test("rooms are covered and list_cast_groups agrees with the data", () => {
  const listed = listCastGroups();
  assert.equal(listed.total_people, pool.members.length);
  assert.equal(listed.groups.length, pool.groups.length);
  assert.equal(listed.rooms.length, CAST_ROOMS.length);
  for (const room of ["dinner_party", "pub", "art_opening", "gig", "theatre", "fashion_week_paris"] as const) {
    assert.ok(listed.rooms.find((r) => r.room_tag === room)!.people >= 5, `${room} is thin`);
  }
});

test("a draw honours filters and exclusions and is reproducible by seed", () => {
  const excluded = pool.members.slice(0, 5).map((m) => m.id);
  const a = selectCastCandidates({ roomTag: "dinner_party", city: "London", count: 5, excludeIds: excluded, seed: "fixed" });
  const b = selectCastCandidates({ roomTag: "dinner_party", city: "London", count: 5, excludeIds: excluded, seed: "fixed" });
  assert.deepEqual(a.candidates, b.candidates);
  for (const candidate of a.candidates) {
    assert.ok(!excluded.includes(candidate.id));
    const member = pool.members.find((m) => m.id === candidate.id)!;
    assert.ok(member.rooms.includes("dinner_party"));
    assert.ok(member.cities.includes("London"));
  }
  const women = selectCastCandidates({ partnerEligible: true, count: 10, seed: "w" });
  assert.ok(women.candidates.every((c) => c.sex === "female"));
  const empty = selectCastCandidates({ groupId: "group_elystan_street", excludeIds: pool.members.map((m) => m.id) });
  assert.equal(empty.returned, 0);
  assert.ok(empty.empty_note);
});

test("a draw spreads across groups", () => {
  const draw = selectCastCandidates({ count: 6, seed: "spread" });
  assert.ok(new Set(draw.candidates.map((c) => c.group_id)).size >= 3);
});

test("get_cast_member returns ties and ages on the story date; get_cast_group lists members", () => {
  const clemmie = getCastMember("cast_clementine_cardrew", "2026-05-01");
  assert.equal(clemmie.member.age, 24);
  assert.ok(clemmie.ties.some((t) => t.id === "cast_rupert_cardrew"));
  assert.equal(getCastMember("Clemmie Cardrew").member.id, "cast_clementine_cardrew");
  const group = getCastGroup("group_lamda_year");
  assert.ok(group.members.length >= 4);
  assert.throws(() => getCastMember("cast_nobody"));
});
