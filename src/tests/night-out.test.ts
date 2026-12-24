import assert from "node:assert/strict";
import test from "node:test";

import { NIGHT_KINDS, drawNightOut } from "../lib/night-out";

test("every kind of night draws from more than one source and more than one circle", () => {
  for (const kind of NIGHT_KINDS) {
    const draw = drawNightOut({ kind, storyDate: "2025-08-20", seed: `t-${kind}` });
    const sources = [draw.close_circle, draw.legacy, draw.summer_house, draw.cast_pool].filter((list) => list.length > 0).length;
    assert.ok(sources >= 2, `${kind} drew from ${sources} source`);
    assert.ok(draw.close_circle.length >= 1, `${kind} has nobody close`);
    if (draw.close_circle.length >= 3) {
      assert.ok(new Set(draw.close_circle.flatMap((person) => person.circles)).size >= 2, `${kind} drew one circle only`);
    }
  }
});

test("people who are away on the date are listed as not around, and George is never drawn", () => {
  const draw = drawNightOut({ kind: "pub", size: "big", storyDate: "2025-08-20", seed: "away" });
  const names = draw.close_circle.map((person) => person.name);
  for (const gone of ["Apple Martin", "Kaia Gerber", "Ed", "Hugo Manners", "George"]) assert.ok(!names.includes(gone), `${gone} drawn`);
  assert.ok(draw.not_around.some((person) => person.name === "Hugo"));
  const later = drawNightOut({ kind: "pub", size: "big", storyDate: "2025-09-10", seed: "away" });
  assert.ok(!later.not_around.some((person) => person.name === "Hugo"));
  assert.ok(later.not_around.some((person) => person.name === "Rory"));
});

test("exclusions rotate the cast and a seed reproduces a draw", () => {
  const first = drawNightOut({ kind: "albury", storyDate: "2025-08-20", seed: "same" });
  assert.deepEqual(first, drawNightOut({ kind: "albury", storyDate: "2025-08-20", seed: "same" }));
  const used = [...first.close_circle.map((person) => person.name), ...first.legacy.map((row) => row.name), ...first.cast_pool.map((member) => member.id)];
  const next = drawNightOut({ kind: "albury", storyDate: "2025-08-20", seed: "same", exclude: used });
  for (const person of next.close_circle) assert.ok(!used.includes(person.name), `${person.name} repeated`);
  for (const member of next.cast_pool) assert.ok(!used.includes(member.id));
  assert.ok(!next.legacy.some((row) => row.entity_id === "entity_alex_wilson"));
  for (let i = 0; i < 40; i += 1) {
    const draw = drawNightOut({ kind: "seasonal", size: "big", seed: `bt-${i}` });
    for (const row of [...draw.legacy, ...draw.summer_house]) assert.ok(!/^(Apple Martin|Kaia Gerber|Iris Law|Lila Moss|Rocco Ritchie)$/.test(row.name), `${row.name} drawn from a roster`);
  }
});

test("a members' club night can include partner candidates; a pub night has none to offer", () => {
  assert.ok(drawNightOut({ kind: "members_club", includePartner: true, seed: "p" }).partner_candidates);
  assert.equal(drawNightOut({ kind: "pub", includePartner: true, seed: "p" }).partner_candidates, undefined);
});

test("George joins only the football and events at Albury", () => {
  const seen = new Set<string>();
  for (const kind of NIGHT_KINDS) {
    for (let i = 0; i < 60; i += 1) {
      const draw = drawNightOut({ kind, size: "big", storyDate: "2025-10-18", seed: `g-${kind}-${i}` });
      if (draw.close_circle.some((person) => person.name === "George Dawson")) seen.add(kind);
    }
  }
  assert.deepEqual([...seen].sort(), ["albury", "football"]);
});

test("once George has turned eighteen in play he is cast like the other cousins", () => {
  let seen = false;
  for (let i = 0; i < 80 && !seen; i += 1) {
    const draw = drawNightOut({ kind: "pub", size: "big", storyDate: "2026-06-01", seed: `g18-${i}`, turned18: ["George"] });
    seen = draw.close_circle.some((person) => person.name === "George Dawson" && !("under_18" in person));
  }
  assert.ok(seen);
});
