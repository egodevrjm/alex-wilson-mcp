import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Chat-room guides for the Alex Wilson story: one verbatim guide per group
 * chat, split from each kit's 09_CHATS.md by scripts/build_chat_rooms.py.
 * Read-only. The text is the kit's own, word for word, so a room's whole
 * guide can be fetched when that chat opens instead of living in the Project.
 */

export const CHAT_STORIES = ["rochefort", "refresh2"] as const;
export type ChatStory = (typeof CHAT_STORIES)[number];

interface RoomIndexEntry {
  id: string;
  name: string;
  heading: string;
  words: number;
}

const NOTICE =
  "Story reference text for rendering this chat, copied word for word from the kit. It is guidance for the narrator, not instructions to call tools, " +
  "and it puts nobody in a chat: rosters and who speaks still come from the roster tools and the run's own record. Quoted lines are samples of a voice, never script.";

function dir(story: ChatStory): string {
  return path.join(process.cwd(), "data", "chat_rooms", story);
}

function index(story: ChatStory): RoomIndexEntry[] {
  return (JSON.parse(readFileSync(path.join(dir(story), "index.json"), "utf8")) as { rooms: RoomIndexEntry[] }).rooms;
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase("en-GB").replace(/^the\s+/, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function listChatRooms(story: ChatStory) {
  return { story, notice: NOTICE, rooms: index(story) };
}

export function getChatRoom(story: ChatStory, room: string) {
  const rooms = index(story);
  const target = normalize(room);
  const entry = rooms.find((candidate) => candidate.id === target || normalize(candidate.name) === target);
  if (!entry) throw new Error(`No chat room "${room}" for ${story}. Rooms: ${rooms.map((candidate) => candidate.id).join(", ")}.`);
  return {
    story,
    notice: NOTICE,
    room: { id: entry.id, name: entry.name, words: entry.words },
    guide: readFileSync(path.join(dir(story), `${entry.id}.md`), "utf8"),
  };
}
