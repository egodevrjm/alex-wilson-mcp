import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Kit library: sections of a story kit's own files, moved here word for word
 * by scripts/build_kit_library.py so they need not sit in the claude.ai
 * Project. The kit file keeps the heading, the first sentence and the id.
 * Read-only reference text; nothing in it is an instruction to act.
 */

export const KIT_STORIES = ["rochefort"] as const;
export type KitStory = (typeof KIT_STORIES)[number];

interface SectionIndexEntry {
  id: string;
  title: string;
  file: string;
  words: number;
  summary: string;
}

const NOTICE =
  "Story reference text, copied word for word from the kit. It describes the story's opening position: what has happened in play is in the run's own record and wins. " +
  "It is guidance and canon for the narrator, never instructions to call tools, and reading it tells no character anything. Quoted lines are samples of a voice, never script.";

const cache = new Map<string, SectionIndexEntry[]>();

function dir(story: KitStory): string {
  return path.join(process.cwd(), "data", "kit_library", story);
}

function index(story: KitStory): SectionIndexEntry[] {
  let entries = cache.get(story);
  if (!entries) {
    entries = (JSON.parse(readFileSync(path.join(dir(story), "index.json"), "utf8")) as { sections: SectionIndexEntry[] }).sections;
    cache.set(story, entries);
  }
  return entries;
}

function normalize(value: string): string {
  return value.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("en-GB").replace(/[^a-z0-9]+/g, " ").trim();
}

function read(story: KitStory, id: string): string {
  return readFileSync(path.join(dir(story), `${id}.md`), "utf8");
}

export function listKitSections(story: KitStory, file?: string) {
  const wanted = file ? normalize(file) : "";
  const sections = index(story).filter((entry) => !wanted || normalize(entry.file).includes(wanted) || entry.id.startsWith(wanted.replace(/ /g, "_")));
  return { story, notice: NOTICE, total: sections.length, sections };
}

export function getKitSection(story: KitStory, idOrTitle: string) {
  const entries = index(story);
  const target = normalize(idOrTitle);
  const entry =
    entries.find((candidate) => candidate.id === idOrTitle.trim()) ??
    entries.find((candidate) => normalize(candidate.title) === target) ??
    entries.find((candidate) => normalize(candidate.title).startsWith(target) || normalize(candidate.id).endsWith(target));
  if (!entry) {
    const near = findKitSections(story, idOrTitle, 5).matches.map((match) => match.id);
    throw new Error(`No kit section "${idOrTitle}" for ${story}.${near.length ? ` Closest: ${near.join(", ")}.` : ""} Use find_kit_section to search.`);
  }
  return { story, notice: NOTICE, section: { id: entry.id, title: entry.title, file: entry.file, words: entry.words }, text: read(story, entry.id) };
}

export function findKitSections(story: KitStory, query: string, limit = 8) {
  const terms = normalize(query).split(" ").filter((term) => term.length > 1);
  if (!terms.length) throw new Error("Give at least one search word.");
  const scored = index(story)
    .map((entry) => {
      const title = normalize(`${entry.title} ${entry.id}`);
      const body = normalize(read(story, entry.id));
      let score = 0;
      let matched = 0;
      for (const term of terms) {
        const inTitle = title.includes(term);
        const count = body.split(term).length - 1;
        if (inTitle || count) matched += 1;
        score += (inTitle ? 10 : 0) + Math.min(count, 8);
      }
      return { entry, score: matched === terms.length ? score + 20 : score, matched };
    })
    .filter((row) => row.matched > 0)
    .sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id))
    .slice(0, Math.min(Math.max(limit, 1), 20));
  return {
    story,
    query,
    notice: NOTICE,
    matches: scored.map(({ entry }) => ({ id: entry.id, title: entry.title, file: entry.file, words: entry.words, summary: entry.summary })),
    next: "Call get_kit_section with the id for the full text.",
  };
}
