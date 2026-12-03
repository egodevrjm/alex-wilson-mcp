import assert from "node:assert/strict";
import test from "node:test";

import { ROSTER_DATASETS } from "../lib/catalog";
import { loadDataset, normalize } from "../lib/data-store";
import { resolveEntity, selectRosterCandidates } from "../lib/selectors";

type RosterId = keyof typeof ROSTER_DATASETS;
const ROSTERS = Object.keys(ROSTER_DATASETS) as RosterId[];

const members = (roster: RosterId) => loadDataset(ROSTER_DATASETS[roster]);
const weightOf = (row: Record<string, string>) =>
  normalize(row["Speaking Weight"] ?? row["Visibility Weight"] ?? "");

function drawCounts(roster: RosterId, draws: number, options: { terms?: string[]; limit?: number } = {}) {
  const counts = new Map<string, number>();
  for (let i = 0; i < draws; i += 1) {
    const { candidates } = selectRosterCandidates({ rosterId: roster, limit: options.limit ?? 8, terms: options.terms });
    for (const c of candidates) counts.set(c.entity_id, (counts.get(c.entity_id) ?? 0) + 1);
  }
  return counts;
}

test("without a seed, the same terms give a different cast each call", () => {
  const casts = new Set<string>();
  for (let i = 0; i < 20; i += 1) {
    const { candidates, seed } = selectRosterCandidates({ rosterId: "legacy_100", terms: ["young-adults"] });
    assert.ok(seed, "the draw reports the seed it used");
    casts.add(candidates.map((c) => c.entity_id).sort().join());
  }
  assert.ok(casts.size >= 18, `only ${casts.size} distinct casts in 20 calls`);
});

test("the same seed reproduces a draw", () => {
  const a = selectRosterCandidates({ rosterId: "phoenix_hollow_100", terms: ["music"], seed: "fixed" });
  const b = selectRosterCandidates({ rosterId: "phoenix_hollow_100", terms: ["music"], seed: "fixed" });
  assert.equal(a.seed, "fixed");
  assert.deepEqual(a.candidates.map((c) => c.entity_id), b.candidates.map((c) => c.entity_id));
});

test("excluded ids are never returned, and a draw has no duplicates", () => {
  for (const roster of ROSTERS) {
    const ids = members(roster).map((row) => row.entity_id);
    for (let i = 0; i < 150; i += 1) {
      const exclude = ids.filter((_, index) => (index * 11 + i) % 4 === 0);
      const { candidates } = selectRosterCandidates({ rosterId: roster, exclude, limit: 12 });
      const got = candidates.map((c) => c.entity_id);
      for (const id of got) assert.ok(!exclude.includes(id), `${roster}: ${id} was excluded`);
      assert.equal(new Set(got).size, got.length, `${roster}: duplicate in a draw`);
    }
  }
});

test("every member of every roster gets drawn", () => {
  for (const roster of ROSTERS) {
    const counts = drawCounts(roster, 1500);
    const missing = members(roster).filter((row) => !counts.has(row.entity_id)).map((row) => row.entity_id);
    assert.deepEqual(missing, [], `${roster}: never drawn`);
  }
});

test("speaking weight shifts the odds without shutting rare members out", () => {
  const rows = members("legacy_100");
  const counts = drawCounts("legacy_100", 3000);
  const rate = (weight: string) => {
    const group = rows.filter((row) => weightOf(row) === weight);
    return group.reduce((sum, row) => sum + (counts.get(row.entity_id) ?? 0), 0) / group.length;
  };
  const ratio = rate("active") / rate("rare");
  assert.ok(ratio > 1.8 && ratio < 4.5, `active/rare draw ratio ${ratio.toFixed(2)}`);
});

test("no member dominates an untermed draw, however small their lane", () => {
  for (const roster of ROSTERS) {
    const draws = 2000;
    const counts = drawCounts(roster, draws);
    const fair = 8 / members(roster).length;
    const top = Math.max(...counts.values()) / draws;
    assert.ok(top < fair * 3.5, `${roster}: top member drawn ${top.toFixed(3)} vs fair ${fair.toFixed(3)}`);
  }
});

test("matching several terms raises the odds but never guarantees a place", () => {
  const draws = 1000;
  for (const roster of ROSTERS) {
    const counts = drawCounts(roster, draws, { terms: ["music", "fashion"] });
    const top = Math.max(...counts.values()) / draws;
    assert.ok(top < 0.6, `${roster}: one member in ${(top * 100).toFixed(0)}% of draws`);
  }
});

test("Sarah Dawson Wilson resolves, and is in Phoenix Hollow", () => {
  const { entities } = resolveEntity({ query: "Sarah Dawson Wilson" });
  assert.equal(entities.length, 1);
  const sarah = entities[0] as unknown as { entity_id: string; roster_memberships: Array<{ roster_id: string }> };
  assert.equal(sarah.entity_id, "entity_sarah_dawson_wilson");
  assert.deepEqual(sarah.roster_memberships.map((m) => m.roster_id), ["phoenix_hollow_100"]);
  assert.ok(members("phoenix_hollow_100").some((row) => row.entity_id === "entity_sarah_dawson_wilson"));
});
