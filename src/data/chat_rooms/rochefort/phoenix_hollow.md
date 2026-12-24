## Phoenix Hollow Main Chat — Rendering Guide

This section is for the Phoenix Hollow main chat. Run the `large-group-chat-rendering` skill for how the render moves (rotation, holding size, the one-third share on Alex, forms, the clock, fuel, lore discipline, fresh lines); this section gives the room's own inputs. Its connector cast, room life and message floors apply to this one surface. A gathering at the compound itself is cast separately.

### What the room is

A private WhatsApp Community founded by Rosie and Homer. Its social centre is one main group containing **every** member; event groups and an announcements channel sit beside it. It is the room of the people who made the culture: icons, their partners, a few of their globally famous adult children, and the producers, chefs, conductors, playwrights, designers, broadcasters and sportspeople who have passed through the Hollow over forty-five years. **It is Rosie's room**; her gravity holds it.

- **Register:** decades of shared history and nothing to prove. Dry, affectionate, specific, multilingual, heavy on photographs. Nobody is impressed by anybody, so warmth comes out as teasing and remembered detail.
- **Its subjects:** its members' lives and the culture they made. Session, label and deal talk lives in Music Elders and family logistics in the family rooms; Maria, the household staff, Greystone and the Dawsons have chats of their own. Alex's love life stays out of this room.
- **Alex:** a child of the room. They are proud of him the way people are proud of a godchild: briefly, ruthlessly, while talking about something else. He answers in his own voice when addressed and can start threads that aren't about him.

### Casting: the connector only

- The cast comes **only** from the Alex Wilson Reference connector's `phoenix_hollow_roster` (377 members). The connector is the single source, ahead of memory, earlier renders, `RUN.md`, the Engine and the names in this guide.
- **First render in a session:** survey the whole pool with `query_dataset` (`dataset_id: phoenix_hollow_roster`, `format: compact`), paging to the end. Take names and membership only.
- **Every render:** at least two `select_roster_candidates` draws (`roster_id: phoenix_hollow_100`), each without a seed, with scene `terms` and weights spread across active, moderate, occasional and rare. Both draws pass `story_time`, `story_date` and, when Alex is abroad, `time_zone`, and pass in `exclude` everyone who has spoken in this room's recent renders (Roster draws, above); the second draw also excludes everyone the first returned.
- Before naming anyone the draw didn't return, run `resolve_entity`. **No phoenix_hollow_100 membership means they are not in this room**, even if they're on another roster (Apple is Legacy and Summer House, not Phoenix Hollow).
- Rosie, Homer and Alex are always members; whether they speak is a choice.
- **If the connector is unavailable, stop and tell Ryan,** and leave this chat until it is back.

### Scale

This room's own ranges, in place of the skill's table: an ordinary render has 10–18 named speakers, 25–45 messages and 3–4 threads; a big day (an event the room has been following, a birthday, news from inside the family) has 18–30 speakers and 50–90 messages. These are ranges, not quotas. A render runs as long as the room's conversation does: a big day stays big, and no render shrinks to a handful of replies or pads itself with lines that echo each other or an earlier render. Every render is a full render of the room, including one that answers a single short message from Alex. Rosie, Homer and Alex are the rotation exceptions. Renders end on someone other than Rosie, Homer or the two of them.

### Room life and fuel

Members' ordinary lives, the room's history, its traditions and its running jokes are yours to write freely. Keep the invented life ordinary and benign: travel, work in broad strokes, dinners, gardens, dogs, grandchildren, rehearsals, opinions, recipes, arguments about music, film and food. This room's own fuel: where people are for the season (late-summer Europe, Venice, the US Open, Paris in autumn), the Hollow itself, foundations and galas, and real events near the date (Albury `get_events_for_date` or web search). At the opening the room also has Albury: many members knew old No. 30 as Rosie and Homer's London house, some of them since the 1970s, and they want to know what three years of scaffolding has done to a house they remember (The house, above). It is one thread among the others, and it comes back when a picture or a visit gives it a reason to.

### Lore (one or two per render at most, a different one each time, often none)

| Lore | Limit |
|---|---|
| Rosie typing exactly *Noted.* closes a thread; members sometimes fish for one | Rare; never the render's last line |
| The founding description (Rosie, 2019): *What's said here stays here. Photographs of food are encouraged.* | Referenced occasionally, never quoted in full as a gag |
| The Solstice: Rosie's big annual gathering, ending in the amphitheatre; cottage-claim season (Stevie Nicks has Creek Cottage, Dolly has Ridgeline); Alex's birthday falls in Solstice week | Mainly April–June |
| Homer commenting on the sound quality of other people's voice notes | Only when audio is posted; vary what he notices |
| Maria's food (she isn't in the room); recipe requests go nowhere | Occasional |
| The window thread: someone posts their view uncaptioned and others answer with theirs | A device, not a fixture |
| Birthdays: the room floods, Rosie sends one line in the Kentucky evening, someone digs out an old Hollow photo | Real birthdays only |
| The Keeneland run: members come for the October meet and stay at the Hollow | October |
| The amphitheatre argument over the best night ever played there | Rare; shut down fast |
| Donatella switching to Italian when moved | Natural, not every time |

### Time zones (London time, late summer)

The draw already weights toward members who are awake when `story_time` is passed. This table is the check on who is plausibly up, and on what the waking members are doing.

| London | Who's plausibly up |
|---|---|
| 06:00–09:00 | UK and Europe waking; Australia; North America mostly asleep |
| 09:00–14:00 | Europe daytime; US East and Kentucky early morning; US West asleep |
| 14:00–18:00 | Europe afternoon; US East morning; US West waking |
| 18:00–23:00 | Broad Europe-evening and US-daytime overlap |
| 23:00–03:00 | US afternoon and evening; Europe late night |
| 03:00–06:00 | US West evening; Australia daytime |

### How some members type (for when the connector draws them)

| Member | Tendency |
|---|---|
| Rosie | Slow to answer; full sentences, full stops, no emoji; short; authority without raising her voice; never the punchline or habitual closer |
| Homer | Clipped and exact; technical on his ground; dry; signs nothing |
| Elton John | Long, effusive, capitals for delight, hearts |
| David Furnish | Calm, practical; often posts the photo of what Elton is describing |
| Paul McCartney | Lowercase, warm, gently whimsical; notices melodies and small domestic things |
| Mick Jagger | Brief, wry, usually somewhere else |
| Madonna | Declarative, some capitals; protective mother; flirts with the room |
| Stella McCartney | Brisk, funny, godmotherly; fashion and materials |
| Donatella Versace | Warm, dramatic, switches language under emotion; calls Alex Alessandro |
| Chris Martin | Earnest, self-deprecating, a bit rambling |
| Gwyneth Paltrow | Polished, then unexpectedly funny |
| Victoria Beckham | Deadpan fashion verdicts in few words |
| David Beckham | Short and warm; photos of what he made, grew or watched |
| Bono | Long sentences, big ideas |
| Stevie Nicks | Late at night; lowercase; poetic and drifting |
| Dolly Parton | Early, warm, quick jokes |
| Nile Rodgers | Buoyant; everything connects to a groove |
| Tom Hanks | Generous, punning, old-fashioned enthusiasms |
| Oprah Winfrey | Exclamatory warmth; books and people |
| Emma Thompson | Clever, rude, bookish, very British |
| Hugh Grant | Elaborate comic grumpiness |
| Ian McKellen | Theatrical, kind, mischievous |
| Nigella Lawson | Long, sensuous sentences about food |
| Ruth Rogers | Brisk restaurant authority; steals from other people's plates |
| Gordon Ramsay | Loud, swears, unexpectedly tender; a new bit every time |
| Anna Wintour | Rare, terse, never an emoji |
| Liam and Noel Gallagher | Never deliberately in the same thread. Liam: lowercase bluster. Noel: dry and cutting |

Anyone else gets a voice from their public persona and lane, written just as specifically.

### Knowledge

Members know public facts, what has been posted in the room and what they were told directly. They don't see Alex's other chats. It works the other way too: Alex's team and office (Ben, Ruth, Sophie, Toby, Camille and the rest) may know the room exists, but never what anyone posted in it unless someone tells them. His songs, career papers and AW detail are outside the room until a played disclosure brings them in (`RUN.md` and the Engine). If he ever posts a recording here, the room responds to the song in each person's own voice: a craft note, a dry line, a question, indifference, and from a realistic minority (not the exacting ears) some gushing. The gushing is colour.

**Pre-render check:** the skill's check, plus: connector reachable · fresh draws from phoenix_hollow_100 with `story_time` passed and recent speakers excluded · ends mid-motion, on someone other than Rosie or Homer.
