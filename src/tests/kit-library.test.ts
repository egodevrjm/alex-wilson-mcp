import assert from "node:assert/strict";
import test from "node:test";

import { findKitSections, getKitSection, listKitSections } from "../lib/kit-library";

test("every indexed section loads, starts with its heading and matches its word count", () => {
  const { sections } = listKitSections("rochefort");
  assert.ok(sections.length >= 100);
  assert.equal(new Set(sections.map((section) => section.id)).size, sections.length);
  for (const section of sections) {
    const loaded = getKitSection("rochefort", section.id);
    assert.ok(loaded.text.startsWith("#"), section.id);
    assert.equal(loaded.text.split(/\s+/).filter(Boolean).length, section.words, section.id);
  }
});

test("sections are found by id, by title and by search", () => {
  assert.equal(getKitSection("rochefort", "Freddie Ashworth").section.id, "friends__freddie_ashworth");
  assert.match(getKitSection("rochefort", "friends__freddie_ashworth").text, /Freddie/);
  assert.equal(findKitSections("rochefort", "Jonty Dawson").matches[0].id, "friends__jonathan_jonty_dawson");
  assert.ok(findKitSections("rochefort", "FB-02 Tom Ford Beauty").matches.some((match) => match.id.startsWith("meeting__")));
  assert.ok(listKitSections("rochefort", "cellar").sections.every((section) => section.id.startsWith("cellar__")));
  assert.throws(() => getKitSection("rochefort", "no such section at all"), /No kit section/);
});
