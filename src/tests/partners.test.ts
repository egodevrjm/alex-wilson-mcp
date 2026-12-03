import assert from "node:assert/strict";
import test from "node:test";

import {
  NATIONALITY_GROUPS,
  PARTNER_ROOMS,
  PARTNER_TIERS,
  ageOn,
  getPartner,
  listPartnerRooms,
  loadPartnerPool,
  selectPartnerCandidates,
  type PartnerEntry,
  type PartnerRoom,
} from "../lib/partners";

const pool = loadPartnerPool();
const byId = new Map(pool.entries.map((entry) => [entry.id, entry]));
const entry = (id: string): PartnerEntry => byId.get(id)!;
const share = (n: number, total: number) => n / total;

test("pool holds 80 valid adult entries with the agreed mix", () => {
  assert.equal(pool.entries.length, 80);
  const tiers = Object.fromEntries(PARTNER_TIERS.map((t) => [t, pool.entries.filter((e) => e.tier === t).length]));
  assert.deepEqual(tiers, { famous: 40, family_money: 18, old_family: 14, modest: 8 });
  const groups = Object.fromEntries(NATIONALITY_GROUPS.map((g) => [g, pool.entries.filter((e) => e.nationality_group === g).length]));
  assert.deepEqual(groups, { british: 27, european: 27, american: 26 });
  for (const e of pool.entries) {
    assert.ok(e.age >= 20 && e.age <= 30, `${e.id} age ${e.age}`);
    assert.equal(ageOn(e, { year: 2025, month: 8, day: 1 }), e.age, `${e.id} stored age disagrees with birth date`);
    assert.equal(e.adult_statement, `Adult woman, ${e.age} in summer 2025.`);
  }
});

test("every room has at least 12 candidates and list_partner_rooms reports them", () => {
  const listed = listPartnerRooms();
  assert.equal(listed.rooms.length, PARTNER_ROOMS.length);
  for (const room of listed.rooms) {
    assert.ok(room.candidates >= 12, `${room.room_tag} has only ${room.candidates}`);
    assert.equal(room.candidates, pool.entries.filter((e) => e.rooms.includes(room.room_tag)).length);
  }
});

test("excluded ids are never returned, across rooms and seeds", () => {
  const ids = pool.entries.map((e) => e.id);
  for (let i = 0; i < 600; i += 1) {
    const room = PARTNER_ROOMS[i % PARTNER_ROOMS.length];
    const exclude = ids.filter((_, index) => (index * 7 + i) % 3 === 0);
    const draw = selectPartnerCandidates({ roomTag: room, excludeIds: exclude, count: 5, seed: `ex-${i}` });
    for (const c of draw.candidates) assert.ok(!exclude.includes(c.id), `${c.id} was excluded`);
    assert.equal(new Set(draw.candidates.map((c) => c.id)).size, draw.candidates.length, "duplicate within a draw");
    for (const c of draw.candidates) assert.ok(entry(c.id).rooms.includes(room));
  }
});

test("excluding everyone in a room returns nothing, not an error", () => {
  const inRoom = pool.entries.filter((e) => e.rooms.includes("ski")).map((e) => e.id);
  const draw = selectPartnerCandidates({ roomTag: "ski", excludeIds: inRoom, seed: "empty" });
  assert.equal(draw.returned, 0);
  assert.equal(draw.matched, 0);
  assert.ok(draw.empty_note);
});

test("a simulated run keeps excluding everything it has used", () => {
  const used: string[] = [];
  for (let i = 0; i < 40; i += 1) {
    const room = PARTNER_ROOMS[(i * 5) % PARTNER_ROOMS.length];
    const draw = selectPartnerCandidates({ roomTag: room, excludeIds: used, count: 1, seed: `run-${i}` });
    for (const c of draw.candidates) {
      assert.ok(!used.includes(c.id));
      used.push(c.id);
    }
  }
  assert.equal(new Set(used).size, used.length);
});

test("same seed reproduces a draw; different seeds vary", () => {
  const a = selectPartnerCandidates({ roomTag: "dinner_party", seed: "fixed" });
  const b = selectPartnerCandidates({ roomTag: "dinner_party", seed: "fixed" });
  assert.deepEqual(a.candidates.map((c) => c.id), b.candidates.map((c) => c.id));
  const seen = new Set<string>();
  for (let i = 0; i < 20; i += 1) {
    seen.add(selectPartnerCandidates({ roomTag: "dinner_party", seed: `vary-${i}` }).candidates.map((c) => c.id).join());
  }
  assert.ok(seen.size > 10);
});

function tally(room: PartnerRoom, draws: number, exclude: string[] = []) {
  const tiers: Record<string, number> = {};
  const groups: Record<string, number> = {};
  for (let i = 0; i < draws; i += 1) {
    const [c] = selectPartnerCandidates({ roomTag: room, excludeIds: exclude, count: 1, seed: `w-${room}-${i}` }).candidates;
    const e = entry(c.id);
    tiers[e.tier] = (tiers[e.tier] ?? 0) + 1;
    groups[e.nationality_group] = (groups[e.nationality_group] ?? 0) + 1;
  }
  return { tiers, groups };
}

test("weighting pulls a room's draw toward the pool mix, not the room's own make-up", () => {
  // The festival room is 20% modest (8 of 40); the pool target is 10%.
  const roomModest = share(pool.entries.filter((e) => e.rooms.includes("festival") && e.tier === "modest").length,
    pool.entries.filter((e) => e.rooms.includes("festival")).length);
  assert.ok(roomModest >= 0.19);
  const { tiers, groups } = tally("festival", 3000);
  const modest = share(tiers.modest ?? 0, 3000);
  assert.ok(modest > 0.06 && modest < 0.14, `modest share ${modest}`);
  const famous = share(tiers.famous ?? 0, 3000);
  assert.ok(famous > 0.42 && famous < 0.58, `famous share ${famous}`);
  for (const g of NATIONALITY_GROUPS) {
    const s = share(groups[g] ?? 0, 3000);
    assert.ok(s > 0.26 && s < 0.41, `${g} share ${s}`);
  }
});

test("weighting leans away from a nationality and a tier the run has over-used", () => {
  const britishFamous = pool.entries.filter((e) => e.nationality_group === "british" && e.tier === "famous").map((e) => e.id).slice(0, 9);
  const { tiers, groups } = tally("dinner_party", 2000, britishFamous);
  assert.ok(share(groups.british ?? 0, 2000) < 0.15, `british share ${share(groups.british ?? 0, 2000)}`);
  assert.ok(share(tiers.famous ?? 0, 2000) < 0.3, `famous share ${share(tiers.famous ?? 0, 2000)}`);
});

test("a long run ends close to the pool's nationality and tier mix", () => {
  for (let run = 0; run < 25; run += 1) {
    const used: string[] = [];
    for (let i = 0; i < 18; i += 1) {
      const room = PARTNER_ROOMS[(i * 7 + run) % PARTNER_ROOMS.length];
      const [c] = selectPartnerCandidates({ roomTag: room, excludeIds: used, count: 1, seed: `long-${run}-${i}` }).candidates;
      if (c) used.push(c.id);
    }
    const groups = NATIONALITY_GROUPS.map((g) => used.filter((id) => entry(id).nationality_group === g).length);
    assert.ok(Math.max(...groups) - Math.min(...groups) <= 4, `run ${run} groups ${groups}`);
    const famous = used.filter((id) => entry(id).tier === "famous").length;
    assert.ok(famous >= 6 && famous <= 12, `run ${run} famous ${famous}`);
  }
});

test("filters: city, tier and age on the story date", () => {
  for (let i = 0; i < 50; i += 1) {
    const paris = selectPartnerCandidates({ roomTag: "fashion_week_paris", city: "paris", count: 4, seed: `c-${i}` });
    for (const c of paris.candidates) assert.ok(entry(c.id).cities.includes("Paris"));
    const old = selectPartnerCandidates({ roomTag: "dinner_party", tier: "old_family", count: 4, seed: `t-${i}` });
    for (const c of old.candidates) assert.equal(entry(c.id).tier, "old_family");
    const aged = selectPartnerCandidates({ roomTag: "dinner_party", storyDate: "2025-12-01", ageMin: 27, count: 4, seed: `a-${i}` });
    for (const c of aged.candidates) {
      assert.ok(c.age >= 27);
      assert.equal(c.age, ageOn(entry(c.id), { year: 2025, month: 12, day: 1 }));
    }
  }
});

test("seasonal rooms are flagged out of season but still return candidates", () => {
  const ski = selectPartnerCandidates({ roomTag: "ski", storyDate: "2025-08-15", seed: "s" });
  assert.equal(ski.season.in_season, false);
  assert.ok(ski.season.note);
  assert.equal(ski.returned, 3);
  const paris = selectPartnerCandidates({ roomTag: "fashion_week_paris", storyDate: "2025-09-30", seed: "s" });
  assert.equal(paris.season.in_season, true);
  const club = selectPartnerCandidates({ roomTag: "mayfair_club", storyDate: "2025-08-15", seed: "s" });
  assert.equal(club.season.seasonal, false);
});

test("get_partner returns the full entry by id or exact name, and refuses unknown ids", () => {
  assert.equal(getPartner("partner_megan_ashworth").partner.name, "Megan Ashworth");
  assert.equal(getPartner("Inês Brito").partner.id, "partner_ines_brito");
  assert.throws(() => getPartner("partner_nobody"), /No partner found/);
});

test("compact candidates carry the adult statement and no full biography", () => {
  const [c] = selectPartnerCandidates({ roomTag: "gig", count: 1, seed: "shape" }).candidates;
  assert.match(c.adult_statement, /^Adult woman, \d{2}/);
  assert.equal("family" in c, false);
});
