import assert from "node:assert/strict";
import test from "node:test";

import { CHAT_STORIES, getChatRoom, listChatRooms } from "../lib/chat-rooms";

test("every story has ten room guides that load by id and by name", () => {
  for (const story of CHAT_STORIES) {
    const rooms = listChatRooms(story).rooms;
    assert.equal(rooms.length, 10);
    for (const room of rooms) {
      const byId = getChatRoom(story, room.id);
      assert.ok(byId.guide.startsWith("#"), `${story}/${room.id} has no heading`);
      assert.equal(byId.guide.split(/\s+/).filter(Boolean).length, room.words);
      assert.equal(getChatRoom(story, room.name).room.id, room.id);
    }
  }
});

test("Summer House carries its casting inputs and unknown rooms fail clearly", () => {
  const guide = getChatRoom("rochefort", "Summer House").guide;
  assert.match(guide, /summer_house_125/);
  assert.match(guide, /Villa Serena/);
  assert.throws(() => getChatRoom("rochefort", "nowhere"), /No chat room/);
});
