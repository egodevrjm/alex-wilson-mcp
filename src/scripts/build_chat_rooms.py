#!/usr/bin/env python3
"""Split a kit's 09_CHATS.md into one verbatim guide per chat room.

Usage: python3 scripts/build_chat_rooms.py <story> <path to 09_CHATS.md>
Writes data/chat_rooms/<story>/<room_id>.md and index.json. The text is copied
word for word; nothing is rewritten.
"""
import json, re, sys
from pathlib import Path

ROOMS = [
    ("brain_trust", "Brain Trust", r"^#### Brain Trust\s*$", 4),
    ("boys", "Boys", r"^#### Boys\s*$", 4),
    ("london_lot", "London Lot", r"^#### London Lot\s*$", 4),
    ("legacy", "Legacy", r"^#### Legacy\b.*$", 4),
    ("phoenix_hollow", "Phoenix Hollow", r"^## Phoenix Hollow Main Chat.*$", 2),
    ("dawson_family", "Dawson Family", r"^### Dawson Family\s*$", 3),
    ("coven", "Coven", r"^### Coven\b.*$", 3),
    ("lads", "Lads", r"^### Lads\b.*$", 3),
    ("summer_house", "Summer House", r"^### Summer House\s*$", 3),
    ("almanach", "The Almanach", r"^### The Almanach\b.*$", 3),
]

def main() -> None:
    story, source = sys.argv[1], Path(sys.argv[2])
    lines = source.read_text(encoding="utf-8").split("\n")
    out = Path(__file__).resolve().parent.parent / "data" / "chat_rooms" / story
    out.mkdir(parents=True, exist_ok=True)
    index = []
    for room_id, name, pattern, level in ROOMS:
        starts = [i for i, line in enumerate(lines) if re.match(pattern, line)]
        if len(starts) != 1:
            raise SystemExit(f"{room_id}: expected one heading, found {len(starts)}")
        start = starts[0]
        end = len(lines)
        for i in range(start + 1, len(lines)):
            m = re.match(r"^(#+) ", lines[i])
            if m and len(m.group(1)) <= level:
                end = i
                break
        text = "\n".join(lines[start:end]).strip() + "\n"
        (out / f"{room_id}.md").write_text(text, encoding="utf-8")
        index.append({"id": room_id, "name": name, "heading": lines[start].lstrip("# ").strip(), "words": len(text.split())})
    (out / "index.json").write_text(json.dumps({"story": story, "rooms": index}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(story, sum(r["words"] for r in index), "words in", len(index), "rooms")

if __name__ == "__main__":
    main()
