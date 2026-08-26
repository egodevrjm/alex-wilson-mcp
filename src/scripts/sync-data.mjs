import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = path.resolve(projectRoot, "../..");
const targetRoot = path.join(projectRoot, "data");
const checkOnly = process.argv.includes("--check");

const files = {
  "DATA/SHARED/entity_registry.csv": "entity_registry.csv",
  "DATA/OVERLAYS/roster_memberships.csv": "roster_memberships.csv",
  "DATA/VIEWS/legacy_100_person_roster.csv": "legacy_100_person_roster.csv",
  "DATA/VIEWS/phoenix_hollow_100_person_roster.csv": "phoenix_hollow_100_person_roster.csv",
  "DATA/VIEWS/summer_house_125_person_roster.csv": "summer_house_125_person_roster.csv",
  "DATA/SHARED/real_world_event_patterns.csv": "real_world_event_patterns.csv",
  "DATA/SHARED/award_show_patterns.csv": "award_show_patterns.csv",
  "DATA/SHARED/media_programme_patterns.csv": "media_programme_patterns.csv",
  "DATA/SHARED/diary_cycle_patterns.csv": "diary_cycle_patterns.csv",
  "DATA/SHARED/social_comment_people.csv": "social_comment_people.csv",
  "DATA/SHARED/social_comment_brands.csv": "social_comment_brands.csv",
  "DATA/SHARED/social_comment_culture_accounts.csv": "social_comment_culture_accounts.csv",
  "DATA/SHARED/social_comment_trigger_rules.csv": "social_comment_trigger_rules.csv",
};

function digest(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

await mkdir(targetRoot, { recursive: true });

const results = [];
for (const [sourceRelative, targetName] of Object.entries(files)) {
  const source = path.join(workspaceRoot, sourceRelative);
  const target = path.join(targetRoot, targetName);

  if (!checkOnly) await copyFile(source, target);

  const [sourceData, targetData] = await Promise.all([readFile(source), readFile(target)]);
  const valid = digest(sourceData) === digest(targetData);
  results.push({ file: targetName, valid });
}

const failures = results.filter((result) => !result.valid);
if (failures.length) {
  console.error(JSON.stringify({ status: "mismatch", failures }, null, 2));
  process.exit(1);
}

console.log(
  JSON.stringify(
    {
      status: checkOnly ? "snapshot_current" : "snapshot_updated",
      files: results.length,
    },
    null,
    2,
  ),
);
