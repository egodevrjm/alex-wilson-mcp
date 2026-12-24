#!/usr/bin/env python3
"""Move named sections of a kit's upload files into the connector, word for word.

Usage: python3 scripts/build_kit_library.py <story> <upload dir> <manifest.json> [<stub output dir>]

The manifest lists, per file, the exact heading lines to move ("*" = every
second-level section). Each section (its heading, body and any deeper
subsections) is written to data/kit_library/<story>/<id>.md and indexed. With
a stub output dir, a copy of each kit file is written there with the moved
sections replaced by the heading, the section's first sentence and a pointer
to get_kit_section.
"""
import json, re, sys, unicodedata
from pathlib import Path

def slug(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")[:60]

def main():
    story, upload, manifest_path = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
    stub_dir = Path(sys.argv[4]) if len(sys.argv) > 4 else None
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    out = Path(__file__).resolve().parent.parent / "data" / "kit_library" / story
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.md"):
        old.unlink()
    index, seen = [], set()
    for entry in manifest["files"]:
        name, prefix = entry["file"], entry["prefix"]
        lines = (upload / name).read_text(encoding="utf-8").split("\n")
        wanted = entry["headings"]
        if wanted == "*":
            wanted = [l for l in lines if l.startswith("## ")]
        spans = []
        for heading in wanted:
            starts = [i for i, l in enumerate(lines) if l.rstrip() == heading]
            if len(starts) != 1:
                raise SystemExit(f"{name}: heading {heading!r} found {len(starts)} times")
            start = starts[0]
            level = len(heading) - len(heading.lstrip("#"))
            end = len(lines)
            for i in range(start + 1, len(lines)):
                m = re.match(r"^(#+) ", lines[i])
                if m and len(m.group(1)) <= level:
                    end = i
                    break
            spans.append((start, end, heading))
        spans.sort()
        for (a, b, _), (c, _, h2) in zip(spans, spans[1:]):
            if c < b:
                raise SystemExit(f"{name}: {h2!r} sits inside another moved section")
        for start, end, heading in reversed(spans):
            title = heading.lstrip("# ").strip()
            section_id = f"{prefix}__{slug(title)}"
            if section_id in seen:
                raise SystemExit(f"duplicate id {section_id}")
            seen.add(section_id)
            text = "\n".join(lines[start:end]).strip() + "\n"
            (out / f"{section_id}.md").write_text(text, encoding="utf-8")
            body = [l for l in lines[start + 1 : end] if l.strip() and not l.startswith("#") and not l.startswith("|")]
            first = re.split(r"(?<=[.!?])\s", body[0])[0] if body else ""
            index.append({"id": section_id, "title": title, "file": name, "words": len(text.split()), "summary": first[:240]})
            if stub_dir:
                stub = [heading, ""]
                if first:
                    stub += [first, ""]
                stub += [f"**Full text in the connector:** `get_kit_section` (Alex Wilson Reference) with `story: {story}` and `id: {section_id}`. Fetch it before writing anything that turns on this.", ""]
                lines[start:end] = stub
        if stub_dir:
            stub_dir.mkdir(parents=True, exist_ok=True)
            (stub_dir / name).write_text("\n".join(lines), encoding="utf-8")
    index.sort(key=lambda r: r["id"])
    (out / "index.json").write_text(json.dumps({"story": story, "sections": index}, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(story, len(index), "sections,", sum(r["words"] for r in index), "words")

if __name__ == "__main__":
    main()
