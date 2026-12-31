# Decisions log

A running record of what was added to Sunny Star Adventure, and why, for the decisions made
without stopping to ask. Newest first. Live game: https://nikkyzam.github.io/sunny-star-adventure/

## 2026-12-31: Who publishes the game

- **The owner named the seller:** Nikkyzam Consulting Services, with support@nikkyzam.com for questions. Both are now in the privacy policy (which used to point to GitHub), on the page for parents, in the Leader's Guide and in `LICENSE`. The address is only on pages for grown-ups, not in the children's game.

## 2026-12-29: What a real Xbox One showed us (round 60)

- **The owner opened the game in Edge on an Xbox One,** the first real console it has met, and sent a photo: black ground, no faces, signs or name tags; it "keeps trying to exit"; it "keeps crashing". Three things no test here could have found.
- **Black ground:** everything missing was painted on a canvas while loading; everything from files was right. On that browser a painted canvas arrives at the graphics chip as nothing. There (and on any device that fails a small check at the start) the paint is now handed over as plain numbers (`tv.ts`).
- **Crashing** (the likely causes: a crash can't be seen from here):
  - After ten smooth seconds the game stepped up to Ultra HD by itself. A console now stays at the simple picture, 1280 x 720.
  - Every song ever played was kept unpacked, up to 39 MB each. Now only the one that is playing is, on every device.
- **Exiting:** in Edge's normal mode the B button means "back". "Back" now pauses, on a console and with a phone's back button. On a console's title screen it takes two presses to leave.
- **On a television:** everything keeps away from the edges, no touch buttons, and a line says how to give the controller to the game (hold ☰, Use game controls).
- **A black box:** on an Xbox only, and only on the device: after a sudden stop the title screen says when and where, to be photographed.
- **The plan:** the browser is the test bench; the goal is a real Xbox app holding the same game.
- **Test:** `shots-tv.mjs` pretends to be an Xbox with the same fault. A real one still has to confirm it.

## 2026-12-29: A title screen that tells the story, our own lettering, and verses without typing (round 59)

- **Why:** the first thing a buyer sees was the weakest screen in the game: whatever happened to grow at the start of level 1, the kid lit from behind, thirteen small rows of text, and on a phone held sideways the Play button was cut off.
- **A place of its own** (`titlestage.ts`): the kid on a flowery hill with two friends, their pet, lambs and a bunny; across the bay a village and the Lighthouse. **Nine lamps line the path, and each one a child has brought home is burning.** In the evening the sky is golden. The level underneath isn't drawn meanwhile.
- **The kid always has room:** the picture is slid to wherever no card covers it, on any screen. Upright phones have the name above, the kid between, and the card below; sideways phones have the card in two halves.
- **Lettering:** everything was in Comic Sans, which looks unfinished and isn't on Android tablets or Chromebooks. Now Fredoka (SIL Open Font License, 47 KB, its licence kept in `src/fonts`), in the menus and on every sign, name tag and certificate.
- **Dungarees** have clean straps: they are made from the shirt's own surface and cut dot by dot.
- **A new kid starts as one of six looks,** hair showing, instead of always the same boy in a cap.
- **Put the words in order** (`versetiles.ts`): a verse can be built from word tiles, for children who can't type yet and for controllers. It opens the way, but only a *typed* verse is recorded as known by heart, so parents' and teachers' records keep their meaning. The grown-ups' sum still can't be answered with a controller, on purpose.
- **Firefox:** tried for the first time, at computer and tablet size, with no errors (`ENGINE=firefox`, `shots-safari.mjs`).
- **Consoles, asked about:** Xbox is the likeliest first (Edge can open the game today; Microsoft lists Xbox as supported by WebView2). PlayStation and Switch have no route for web games that could be found, so they would need a native port or a rebuild. Nothing has been tried on a console yet.
- **Tests:** `shots-tiles.mjs` opens a new place with a made-up controller alone, and with taps on a phone.

## 2026-12-29: A Leader's Guide: ten sessions a church can use on Sunday (round 58)

- **Asked for:** "make it ready for sell". The niche is churches, Sunday schools and homeschool families, and what they plan and pay for is lessons. The game had the worlds and the class mode, but a leader still had to work out what to do with them.
- **The Leader's Guide** (`public/leaders.html`, and `leaders-guide.pdf` to print, one page a session): ten sessions of about forty minutes, for ages 4 to 11. Each has a Bible reading, one idea, a memory verse, a question to begin with, something to play, three questions to talk about, something to do away from the screen, and a prayer. Fifteen minutes of the forty are screen time, on purpose.
- **One tap opens the right place.** A session's link sets its verse and puts "▶ Start: 🐑 The Lost Sheep" on the title screen's big button (`sessions.ts`, `?go=`). Only names from a fixed list do anything; after the first start, Play is Play again.
- **Written for a hall with one screen,** because that is what most churches have: two children play while the others cheer, the youngest can be the Helper Star, and it works without internet once it has been opened on that device.
- The page is made by `scripts/build-leaders.mjs`, which takes the verses from the game's own library and stops if a link would go nowhere.
- It says a church may print and copy the pages for its own use. That is a permission the owner is giving: change the line if it should be otherwise. **Somebody who teaches children in a church should read the sessions before they are sold.**
- The grown-ups' progress page now also shows the Creation Book and the party games' gold medals.
- **Measured, for buyers:** a first visit downloads 4.2 MB and is playable in about 4 seconds on a 10 Mbit/s line (2.4 on a fast one).
- **Test:** `shots-leaders.mjs` opens all ten links from the page itself and checks that each starts what the guide says, with its verse.

## 2026-12-29: What a fresh pair of eyes found (round 57)

- **Why:** six rounds of new code in one day, all tested by whoever wrote it. A separate reviewer read all of it without being told what to expect. It found five real bugs, two of them in a child's first few minutes. Each was first reproduced on the live version by a new test, then fixed.
- **With a Helper Star, the party games could not be started from the sign** ("Hop off first, both of you"). The star is kept out of harm's way by counting as "riding", and the sign took that at its word. My own test had started the game by a back door.
- **With a Helper Star, a level could not be finished** unless the little one flew to the portal as well. The star now simply goes where player 1 goes.
- **A fourth cloud could take away the one player 1 was standing on.** The oldest cloud still goes, but never the one underfoot.
- **The second controller made the ring on cards run away** to the far end at one push: both controllers shared one memory of which way the stick was held.
- **A brand-new child who chose Party games got the storm film over their first race** and could not move. The party games now come first, and the story keeps, storm and all, until they press Play.
- Smaller: the hush names the right animal when a different one comes over; in the two-player derby both halves have shadows when the carts are far apart; a message held back during a game is not shown on the title screen.
- **Lesson:** a test should start a thing the way a child does. `shots-together.mjs` does, for all five.

## 2026-12-29: The Helper Star, for a much younger brother or sister (round 56)

- **Why:** the last idea from the round 54 look: a helper's part. "2 Players" needed two children who could both run, jump and keep up. A three-year-old falls in the sea, loses the hearts, and spoils it for both.
- **Player 2 can be a little flying star** (`helperstar.ts`). It can't fall, be hurt or get lost: it floats beside player 1, never more than a few metres off. The camera stays with player 1.
- **Its one button makes a little cloud:** a step up where there is ground, a bridge where there is not (a gap, the sea). Three at a time; each melts after a while, never from under anybody's feet. It gathers coins and stars by touching them.
- So the small one can only ever help, and the big one has a reason to say thank you. It works the other way round too: an older child as the star, making a way for a little one.
- In the party games player 2 is a child like any other; afterwards the star is back.
- "2 Players" now always asks who is playing (before, only when other kids were saved on the device).
- **Fewer packages:** the project's starting template had installed five that nothing used (a 2D game engine, a physics engine, icons, two test tools), about 200 MB. Gone; the built game is the same, byte for byte.
- **Test:** `shots-helper.mjs`, with keys and with fingers on a tablet.

## 2026-12-29: The Creation Book, and every verse in King James wording (round 55)

- **Why:** the second idea from round 54: discovering creatures with no way to fail. The worlds were already full of animals with real habits; nothing asked a child to look at them.
- **The Creation Book** (`creation.ts`): 22 creatures. For each: **meet** it (come near), **watch** it (stand still for a few seconds, and it teaches you its secret, a true fact), and **be a friend** (feed, pat, ride, help). No clock, no order, nothing to lose. "But ask now the beasts, and they shall teach thee." (Job 12:7)
- **Standing still is the skill.** Everything else in the game rewards moving. Here the nearest animal gets curious about a child who is quite still, walks over, and looks at them; after that it trusts them for a while and doesn't trot off. Moving too soon costs nothing.
- An animal a child hasn't met is grey, with a hint of where to look; its secret stays a secret until they have watched it.
- A 🐾 appears at the top once there is a creature in the book. A step pays 2 coins, a whole page 5, the whole book 50.
- **At a horse, donkey or alpaca the button is for riding,** so for those three a ride together is how you make friends (a child could never have patted one).
- **King James wording everywhere.** Families are promised King James verses, but 25 of the short sayings around the game were in modern wording, which can belong to a publisher. All are now King James, the title screen's too ("Ye shine as lights in the world"). The memory-verse library was already right. `check-verses.mjs` goes over all 206 quotations in a second and stops at modern words. It is a safety net: somebody should still check them against a printed Bible.
- The book waits its turn to speak: at first "You met the Sea turtle!" pushed "the eggs are hatching!" off the screen.
- **Found while looking at the pictures:** in the alpacas' field the hot-air balloon stood between the camera and the child and filled the whole screen. It now goes see-through whenever it is in the way. And you hop *on* a horse or a bike, not *in*.
- A bouncy slime patrolled straight through that field and bumped whoever stood still in it. It has moved, and nothing bumps a child who is quietly watching a creature.
- **Test:** `shots-creation.mjs`.

## 2026-12-29: Pass the Lamp, a game with no losers (round 54)

- **Asked for:** "check out the new mario games". Looked at reviews of the three from 2026 (a tennis game, a park of short games to play together, a book of creatures to discover) and the newest racing and party games, for what makes them fun. **Ideas only: no names, characters, levels or looks from them are in this game.**
- **What stood out:** children love helping each other against the clock, and one of the gentlest new games has no way to fail. Every party game here still had a first and a last.
- **Pass the Lamp** (`partygames.ts`): one team, one lamp, eight dark lamp posts. The flame sinks while one person holds it, and only being passed on makes it bright again, so nobody can do it alone. If it goes out, it is burning again a moment later. The athletes pass to a child whenever they can. "Let your light so shine before men." (Matthew 5:16)
- Everybody shares first place, and there is gold for all on the mats. On the Star Trail everybody moves on three.
- **For later, from the same look:** a helper's part for an older child, and a Creation Book of creatures to find and get to know.
- **Test:** `shots-lamp.mjs`: one child, two children, and two who only stand there (the athletes come to them).

## 2026-12-29: The Soapbox Derby, a cart race with a split screen (round 53)

- **Why:** racing is what children ask for most, and nothing in the game was a race you drive.
- **What it is** (`derby.ts`): home-made wooden carts, three laps round a dirt track on a hilltop above the clouds, about a minute. One or two children, with athletes to make four. Carts, track and rules are our own; there is nothing to throw at anybody.
- **Made for small hands.** The carts roll by themselves, the track carries them round, and nobody can turn the wrong way, fall off or get stuck: a cart has a place along the track and across it, and that is all. A child who only holds the tablet still finishes. Steering into the bends, hopping logs and puddles and catching the arrows is what wins.
- **Easy mode** (on to begin with) drifts less, and the athletes wait more for a child who is behind.
- **Two children, two pictures:** the screen is split down the middle, player 1 on the left, the same side as their stick. The shadows are worked out once for both halves. At 1280 x 720 here: 59 frames a second for one player, 48 for two (Best picture).
- **Quiet while it matters:** during any party game, other messages ("Today's challenge…") wait until it is over.
- The drifting clouds keep clear of the two hilltops while they are out (one floated through the track).
- Your best lap is kept, to beat next time. "I press toward the mark for the prize." (Philippians 3:14)
- **Level 1's autopilot test** (`playtest-clear.mjs`) ran without a graphics chip at about two frames a second and fell off ledges, in the old build as well. At a normal frame rate it collects all ten stars and finishes, so it now runs that way.
- **Test:** `shots-derby.mjs` drives whole races with real keys and with two thumbs on a tablet and a phone.

## 2026-12-29: The Star Trail, a giant board game (round 52)

- **Asked for:** "more fun games". The nine party games are quick; this one ties them together into something to sit down to, about ten minutes long.
- **What it is** (`startrail.ts`): thirty tiles wind up a green hill above the clouds to a great golden star. Throw the die (JUMP), hop along. One or two children, with athletes to make four. The rules are the oldest there are (throw and move); the hill, the tiles and the kindness rule are ours.
- **Every tile is kind.** A star to keep, a rainbow lift of four, another throw, a puddle (back two, the only one that goes backwards). A **kindness** tile takes you *and whoever is farthest behind* on two: a gift for the last, given by a friend. "Bear ye one another's burdens." (Galatians 6:2). Nobody is ever out.
- **Party game tiles:** everybody goes down to the field for one of the nine games, and back up again. The better the place, the farther on: three, two or one.
- **"Thy word is a lamp unto my feet"** (Psalm 119:105): little lamps along the way light up as somebody passes.
- **Waiting is hard when you are four:** the athletes throw at once and hop fast, about two seconds and a half each. A child waiting for their turn can press JUMP to hop and cheer.
- **It is chance, not gambling:** nothing is staked or bought, the die is fair, and everybody gets coins at the end.
- **The way in is shorter:** the title tile is now 🎉 Party games. Choose who is playing, then the list of games opens straight away.
- The daily challenge can now ask for one of the new games or the Star Trail, and Coach Kiko tells children about them.
- The sky had a hole in its far side, seen from the corners of a world and from up here: the camera now sees far enough.
- **Test:** `shots-trail.mjs` plays a whole game with real keys, every kind of tile, and a game for two. Two new store pictures (`make-store-shots.mjs`).

## 2026-12-29: Party games for two, on a tablet, a keyboard or controllers (round 51)

- **Asked for:** "more fun games", after "can we add games like mario party sports". All our own; nothing is copied from any game.
- **Two children on one tablet.** "2 Players" only worked on a keyboard: on a touch screen the second child could not be moved at all.
  - Each child now has half the screen: a stick in the outer corner and a jump button beside it, blue on the left, orange on the right, with name tags to match. Everything they share is in the middle.
  - Nobody has a hand free to look round, so the camera turns gently the way they both walk. A finger near the top still turns it.
  - If other kids are saved on the device, it asks who is playing, so a brother or sister plays as their own character. Player 1 keeps the coins: it is their game.
- **Sports Day for two.** Two children against two athletes; the third athlete cheers. In the Long Jump they take turns and the camera follows whoever is jumping. A tie between the children is a tie: they share the place and the mat.
- **Game controllers** (`gamepad.ts`): sticks and buttons in play, and a bright ring that moves from button to button on every card. Buttons are named by where they are ("the bottom button"), because every maker labels them differently. A controller only presses what a child could press: it can't type, so it can't pass the grown-ups' question. In Baby Play any button does something. Tested with made-up controllers only; no real one has been tried.
- **Four new games** (`partygames.ts`), nine in all:
  - **Sack Race:** every press of JUMP is one hop. One button, so the youngest can play.
  - **Egg and Spoon:** run too long and the egg turns red and wobbles off; slow down to steady it.
  - **Colour Mats:** run to the colour Coach calls, then to the picture. Every mat has both, for children who see colours differently.
  - **The Lost Sheep:** touch a lamb and it follows; lead it home to your own fold. Luke 15:6.
- **A list at the sign:** three surprise games, or one favourite, each with the best medal so far. The big prize (10 to 20 coins) is for a whole Sports Day; one game pays 3.
- **Small things put right:** the 📖 button lay on top of the hearts on an iPad-sized screen; the sticker row lay on 🗣️ on phones; a new Shine Level popped up over the winners.
- **For a buyer:** a `LICENSE` (all rights reserved), and `licenses.txt`, which every build writes from the packages that are really in it.
- **Tests:** `shots-two.mjs` (real keys, real fingers, three small screens), `shots-pad.mjs`, `shots-party.mjs` (each new game played through the controls).

## 2026-12-29: Children who are shaped like children; neat hems; real dungarees (round 50)

- **Why:** in the sharper picture the girl still had a grown woman's outline (the base model is an adult; its bust was squashed, not gone), and her shirt had a ragged hem. Not right for a children's game.
- **One child's shape for girls and boys:** the front of the chest is now a single gentle curve from tummy to collarbone, measured on the body itself, and nothing comes further forward. A flatter seat too.
- **Straight hems on the girl's shirts:** the cut along the waist left out the triangles where her thighs reach up at the hips.
- **Dungarees** were trousers with a gap of skin at the waist. They now come up over the tummy, with a strap over each shoulder.
- **Test:** `shots-bodies.mjs` films every outfit on both, front, back and running, on one sheet.

## 2026-12-29: A cleaner, sharper picture, up to Ultra HD (round 49)

- **Asked for:** "can the whole game look cleaner like UHD or something".
- **What was wrong** (looked at full size, before and after):
  - Drawn at the screen's own dots only, so edges looked stepped on an ordinary screen.
  - Weak daylight: yellow came out mustard, sand khaki, grass dark.
  - Dark smudges all over the city's paving, and blotches in the sand.
  - Villagers' bodies in flat facets under smooth heads; grain on every shirt.
  - A hard grey disc under each kid, on top of their real shadow.
  - The whites of the eyes tinted green by light from the grass.
- **Ultra HD:** draws more dots than the screen has and blends them down, up to 3840 x 2160 in all, with shadows twice as fine.
  - A 1920 x 1080 window is drawn at true 4K. On the busiest island that ran at 49 frames a second here, against 52 without it.
  - The title screen's button goes round Auto, Ultra HD, Best, Simple.
  - **On Auto,** an ordinary screen tries Ultra HD after 8 seconds of play and keeps it only if it stays smooth and costs little (remembered for the device). If not, it steps back. Tablets, phones and newer laptops have sharp screens already, so Auto leaves them alone, which is kinder to the battery.
- **Cleaner everywhere, at every level:** stronger daylight (night, space and Bethlehem unchanged; dusk a little brighter), finer sand and grass, neat paving slabs, smooth bodies, a soft shade underfoot, bright eyes, name tags and signs at twice the dots, textures sharp into the distance.
- Checked all 17 worlds and dusk side by side: nothing washed out. Store pictures remade in Ultra HD.
- **Safari:** until now every test ran in Chromium. `shots-safari.mjs` plays the game in Safari's engine (WebKit) at Mac, iPad and iPhone sizes: it starts, draws, walks (keys, and a thumb on the glass), jumps, opens Baby Play, with no errors. A real device still needs trying.
- **On the iPhone simulator, in real Safari:** it loads, sound plays, and a thumb on the glass walks the kid. Two fixes from it: cards now fit between the browser's own bars, and Sports Day opens looking down the field (a gate post stood in the way).
- A saved photo is now called `shine-like-stars-photo-….jpg` (it still had the game's old name).
- **Test:** `shots-uhd.mjs` films four views, measures speed, and checks the automatic choice on a quick, a slow and a sharp-screened device; `shots-polish.mjs` checks the button.

## 2026-12-29: Two more Sports Day games, and a different mix each time (round 48)

- **Why:** three games are fun twice. Five, with three picked each time, stay fresh.
- **The Hurdles:** the sprint with four low hurdles. Run into one and it is knocked: back a step to hop it. Knocked twice, it stays down, so no child gets stuck.
- **Stop and Go:** run on GO, stand like a statue on STOP. Move and it is four steps back, once; the child is then held still until GO (at first they could run on through the rest of the STOP). There is half a second's grace, because little legs need time to stop.
- **Today's games:** a race on the track first, then two of the others. Never the same three in the same order twice running.
- **The view** swings round to look down the track or runway at each start, so "forward" is always toward the finish, and to the child's face on the podium.
- **Fixed:** the gate and its banner stood in front of the track (moved between the track and the runway); the banner's words were two floating labels that overlapped (now painted on); grass tufts grew through the track (the field is mown).
- **Test:** `shots-sports.mjs` (25 checks) now also plays a round with real key presses: a dash, all four hurdles, and a long jump. It runs in three parts side by side, about a minute.

## 2026-12-29: Sports Day: three party games on a new Sports Field (round 47)

- **Asked for:** "can we add games like mario party sports".
- **Decision:** our own party-sports games, in that spirit: short, bright events against friendly rivals, with a countdown, medals and a podium. Our own field, characters, rules and names; nothing copied from any other game.
- **Where:** a new Sports Field island west of Adventure Island. A sandy path leads from the west beach over Treasure Rock (which could only be reached by boat before). The title screen has a "🏅 Sports Day" tile that starts right at the field. Coach Kiko stands by the gate.
- **The three games** (press E at the sign):
  1. **The Dash:** a 24-metre sprint in four lanes. "3, 2, 1, GO!"; nobody can cross the line early.
  2. **The Long Jump:** run, jump at the white board, land in the sand. Three tries, the longest counts; a try with no jump does no harm. Then the athletes jump one by one.
  3. **The Star Scramble:** 14 stars pop up over the field a few at a time; whoever gathers most wins.
  - Each game gives 4, 3, 2 or 1 points. At the end everyone stands on a mat with a medal overhead.
- **The rivals:** three young athletes who live at the field (Zippy Zoe, Dashing Dan, Hoppy Hana). They are the game's own kid characters, moved by `sportsday.ts`, so the village's own comings and goings are untouched.
- **Kind by design:**
  - Everyone gets a ribbon and coins (20, 15, 12 or 10 the first time each day; 3 after that, so it is never a chore).
  - A tie goes to the child. The athletes' long jumps are set close to the child's best, a little either side, so it is always a contest and never a walkover either way.
  - Nothing is lost by coming last, and it can be played again straight away. Walking off the field just pauses it.
  - Two King James verses: Hebrews 12:1 at the start, 1 Corinthians 9:24 at the end.
- **One player for now.** In a room with friends or with two on a keyboard the sign says so.
- The big "3, 2, 1, GO!" words are drawn over the game, not on hide-and-seek's dark screen.
- The Shine book counts sports days and gold medals.
- **Test:** `shots-sports.mjs` (15 checks) plays all three games and the podium.

## 2026-12-29: A home-screen icon from inside the game (round 46)

- **Why:** a child comes back to what they can find by themselves. An icon on the home screen does that; a web address a grown-up has to type does not. The game could already be installed, but nothing offered it.
- **Now:** "📲 Put the game on this device" among the grown-ups' links on the title screen.
  - Android and computers: it appears when the browser says the game can be installed, and opens the browser's own install question. It goes once installed.
  - iPad and iPhone: Safari has no such question, so the button shows the two taps (Share, then Add to Home Screen).
  - Opened from the home screen already: no button.
- The parents' page has a "Put it on the home screen" section for each kind of device.
- Nothing is installed without the browser asking the person.
- **Test:** `shots-welcome.mjs` plays the browser's part, and an iPad's.

## 2026-12-29: No hat, so the hair shows (round 45)

- **Why:** every kid always wore a hat (a cap if nothing else), which hid most of the eight hair styles.
- **Now:** the wardrobe's hat row starts with 🚫 "no hat". It is free for everyone.
  - How: it is a new last entry in the hat list (number 13), shown first in the row, so saved choices and online play keep their numbers. An older copy of the game in the same room shows a cap for it.
- **Fixed on the way:** on a phone held upright the wardrobe had grown to cover the whole kid (from the wardrobe change in round 39). It keeps to the lower half again.
- **Test:** `shots-heads.mjs` checks both.

## 2026-12-29: A look over the characters in the world (round 44)

- Looked at the new heads in cars, on bikes, in photos and in Bible-times clothes, not only in portraits.
- **Heads sit lower.** From the side a grown-up's neck looked long, like a head on a stalk. Heads now rest on the shoulders with a short neck (kids' a little lower too). Head cloths and veils follow.
- **The crown rests on the head.** It was made for the old cartoon head's hair and floated above the new one.
- **A silver moustache for silver hair.** Noah's came out nearly black.
- `shots-heads.mjs` now also films villagers from the side.
- README: an "At a glance" section for a buyer or a new developer (what it is, what is in the box, where to read more, rights, and an honest list of what isn't done).

## 2026-12-28: A welcome screen, and a kind message when there is no 3D (round 43)

- **What was wrong:** the game is a 2 MB download (670 KB compressed). Until it arrived, the page was blank blue, on a slow connection for many seconds. On a device or browser without 3D graphics the page stayed blank for good, with an error only a programmer would see.
- **Welcome screen:** the smiling star, the name, "Getting the world ready…" and a sliding bar. It is part of the page itself (`index.html`), so it shows at once. It goes when the game's first picture is on screen.
- **Slow download:** after 15 seconds it adds why: the first visit downloads the whole game and needs the internet; after that it starts quickly, even offline.
- **No 3D:** it says so plainly, suggests an up-to-date browser or another device, and offers Baby Play (which needs no 3D) and the parents' page.
- Still animation for people who ask for reduced motion.
- **Test:** `shots-welcome.mjs` holds the game's code back, waits out the 15 seconds, and pretends to be a device without 3D.

## 2026-12-28: The whole suite again, after the several-kids change

- The change to how things are saved (one set of keys per kid) touches everything, so the whole suite (75 tests) was run on the live build.
- 67 passed in the run. The other 8 passed when rerun alone with the computer calm: other programs pushed its load average past 500 during the run, and the tests replay timed key presses and page loads.
- One was a flaw in a test, now fixed: the Baby Play check "a tap on nothing still makes bubbles" tapped a fixed corner, where a bubble sometimes was. It now picks a spot no bubble covers.
- No game bugs found.

## 2026-12-28: A tidy top bar on phones (round 42)

- **What was wrong:** on a phone held upright, the status pills wrapped into four ragged rows in the middle of the screen, under the verse-book button and into the round buttons.
- **Now:** two short rows from the left edge (beside the verse book when it shows), clear of the buttons on the right, with smaller pills. The clock and the score are left out on phones: they mean little to a small child and took a row. The world's name is cut short with "…" if long.
- Tablets and computers are unchanged.

## 2026-12-28: The parents' page as a product page (round 41)

- **Why:** it is the page a parent, a church or a buyer reads before letting a child play, and it was a plain wall of text.
- **Now it opens with:** the cover picture with "Play the game" and "Baby Play" buttons, a row of trust badges (no accounts, no chat, nothing to buy, King James verses, works offline…), and the six screenshots with captions. The detailed sections follow as before.
- **Made exact:** the badge says "No ads on this site", and the Advertising section starts "This site shows no ads", then explains what would happen on a portal that uses them. Before, the page said the game "may show a short ad" while the site description said "no ads".
- Privacy wording now says progress stays on the device "unless a grown-up turns on the optional cloud backup", and that the cloud copy includes which verses were memorized (by reference).

## 2026-12-28: Several kids on a device, a grown-ups' progress page, and backups (round 40)

- **Asked for:** "how do I check progress of ava, joy and jojo", then "can we push the progress to firebase so it doesnt get lost from their local".
- **What was there:** one kid per device, and a small progress list hidden inside the teachers' screen.
- **Up to four kids per device.** 👥 beside the name opens "Who's playing?". Each kid has their own made-up nickname, look, pet and saved progress. Choosing a kid reloads the page as them.
  - How: the first kid keeps the old storage keys (`game.<key>`), so nobody loses anything; the others use `game.k1.`, `game.k2.`, `game.k3.`. The grown-up's chosen verses belong to the device, not to a kid.
  - Still no real names. The grown-ups' page says to ask the child which nickname is theirs, and shows each kid's pet and hat.
- **"Grown-ups: how are the kids doing?"** on the title screen, behind the sum. A card for each kid: time played (new: counted from now on), verses said from memory, lamps home, Shine Level, worlds, jobs, friends, kind things, Daily Stars. A kid other than the first can be removed (two taps).
- **Backup file.** One file with everything, saved and loaded from that page. Works today with nothing to set up.
- **Cloud backup with Firebase.** This changes the earlier rule "nothing is uploaded", because the user asked for it. Kept as safe as it can be:
  - Off unless the site is built with a Firebase project, and then off until a grown-up turns it on behind the sum.
  - No account: Firebase's anonymous sign-in, and a 16-character random family code. Typing the code on a new device brings the progress back.
  - Never sent: verses a grown-up typed, a kid's painting, anything typed by a child.
  - The grown-up can turn it off or delete the cloud copy from the same page.
  - Plain web requests, no library, so the game is no bigger.
  - It backs up at most every three minutes of play, when something changed, and once more when the game is put away.
- **Not done, needs the owner:** creating the Firebase project and setting two repository variables (`FIREBASE.md` has the steps and the security rules). Until then the live site shows only the backup file.
- **Found on the way:** a new kid's nickname was only saved once they changed something, so it could be a different one on the next visit. It is saved at once now.
- **Test:** `shots-kids.mjs` (21 checks), with a stand-in for Firebase inside the test.

## 2026-12-28: The wardrobe, a share preview and store pictures (round 39)

- **Asked for:** "continue revamping and make it ready for sell."
- **The wardrobe (dress-up):**
  - The kid now stands close up beside it. Before, they were small and far away, and on a phone held sideways the panel covered them completely and ran off the screen.
  - It has a heading ("My look"), larger swatches, and the Done button stays in view while the list scrolls.
- **A new kid starts in teal**, not orange. Orange was close to most skin tones, so the default kid looked washed out on the title screen. Kids who already chose keep their choice.
- **A share preview:** a link to the game now shows a picture, a title and a line of text in chats, on church pages and in newsletters (Open Graph and Twitter tags; `public/og-cover.jpg`). Before, a shared link showed nothing.
- **Store pictures:** `scripts/make-store-shots.mjs` films the cover and six 1280 × 720 screenshots in the real game (title, wardrobe, Adventure Island, a villager talking, Bethlehem, Baby Play) into `public/shots/`. Run it again after any change to the look. The install card (manifest) shows them, and has a shortcut to Baby Play.

## 2026-12-28: A new title screen: Play first, the kid beside the menu (round 38)

- **Asked for:** "keep on revamping the whole app and make it ready for sell."
- **What was wrong:** the front door was one tall white card of text and buttons. Play sat below the settings, and the card scrolled.
- **Now:**
  - On wide screens the menu sits on the left and the kid stands beside it in the world, looks at you and waves now and then. (Phones keep the island fly-round behind the menu.)
  - Play is the big button, straight under the kid's name.
  - The other ways to play are four tiles: Christmas in Bethlehem, Play with friends, 2 Players, Baby Play.
  - Easy mode and Graphics are small chips at the bottom; the key list is folded into "How to play".
  - It fits without scrolling on a laptop and a tablet.
- Every button kept its id, so the game code and the tests are unchanged.
- No glasses on Bible-times people (Goliath had round glasses). The moustache turns up at the ends, so it never reads as a frown.
- **Tests:** the whole suite, 73 tests, passed on the release build first time.

## 2026-12-28: Our own characters: round heads with drawn faces, for every kid and grown-up (round 37)

- **Asked for:** "I am very interested in good looking characters… if we have to create our own, it is fine."
- **What was wrong:** the free base bodies came with realistic grown-up faces. On children they looked stiff, stern and adult; the villagers had flat faces with black dots for eyes.
- **Decision:** keep the bodies and their animations, and give every person our own head (`starhead.ts`).
  - A smooth round head with a soft jaw, little ears and a small nose.
  - A face we draw ourselves: big friendly eyes with a shine, fine brows, a smile with dimples, rosy cheeks. Girls and women have lashes; some men have a moustache.
  - Eye colour suits the skin and hair (five colours).
  - Our own hair, built from soft shapes: Short, Long, Buns, Buzz, Curly, Pigtails, Ponytail, Bob for kids (three more than before on the dress-up screen), and a neat side cut, a bun and a bald top for grown-ups. Grandmas and grandpas have silver hair.
  - The old head, eyes, brows and hair are taken off the body (the triangles the head bone moves). The pack's hair files are no longer downloaded.
- **Faces that feel:** the mouth moves when someone talks. A sad villager has a sad face (brows up in the middle, a small frown) until cheered up, then a big open smile. The kid smiles wide when sending a sticker or dancing. Everyone still blinks.
- **Children's shape:** shorter legs and arms and narrower shoulders than before, so with the bigger head a kid reads as a child, not a small grown-up.
- **Hats and glasses** were made for the old cartoon head's size, which the new head matches, so they fit as they are. Glasses lenses are now clear, so the eyes show. The crown sits a little lower. Bible-times head cloths and veils are fitted to the new head.
- **Not changed:** bodies, clothes, animations. If the model files can't load, the old code-built cartoon kids still appear.
- **Test:** `shots-heads.mjs` films eight kids (each hair style, skin and outfit) and ten grown-ups; `shots-village.mjs` checks the sad and happy faces.

## 2026-12-28: A story behind every job and every daily task (round 36)

- **Asked for:** "make everything premium with good stories, adventure etc behind any task so kids will love it."
- **Already had stories:** the Lighthouse Lamps story through every world, and the six "find what was lost" quests.
- **Had none:** jobs ("take this pizza to…") and the daily challenge ("skip a stone 4 times").
- **Jobs:** each of the 13 jobs now has one to three little stories that take turns. The boss says why it matters today before the instructions, and how it ended with the pay.
  - Pizza: "Grandma Gigi has been helping a neighbour all day and hasn't had a bite to eat." → "A warm supper for a tired helper!"
  - Sky cargo: "The clinic on the far hill needs its medicine, and the road is washed out." → "You flew where no road goes."
  - Beach cleanup: "Baby turtles hatch here soon, and bottles get in their way." → "Now the baby turtles have a clear path to the sea."
  - The Bible jobs end on a King James verse (Genesis 9:13, Jonah 2:9, Matthew 25:40, Psalm 24:1).
- **Daily challenge:** each of the 16 kinds of task has a story on the card and an ending when done. "Captain Coral's best is 3 skips. Can you beat the captain?" → "You beat Captain Coral's record!"
- The stories don't change which tasks a day gets (the same day still gives every child the same three).
- **Test:** `playtest-jobs.mjs` checks the story and its ending; `shots-daily.mjs` checks the three stories on the card.

## 2026-12-28: Baby Play, a gentle toy for the littlest ones (round 35)

- **Asked for:** "create one for a baby to keep them occupied while parents are working or doing something else."
- **Decision:** its own page (`#/baby`), linked from the title screen, not a mode inside the 3D game. A baby can't steer a character, and the page opens fast without loading the big game's worlds.
- **What it is:** any touch, or any key, makes something nice happen. Nothing to get wrong, nothing to read, nothing to win. Five scenes take turns, about a minute each, with a slow fade between:
  - Bubbles to pop.
  - Animal friends who peek out of bushes and say their name ("Cow! Moo!"). Tap the grass and a flower grows.
  - A rainbow to play like a xylophone (each bar has a little face).
  - Fish that swim to a finger.
  - A night sky: a tap makes a star, a drag makes a trail.
  - Left alone for a few seconds, the scene plays softly by itself.
- **Our own characters:** eight animals and the fish are drawn by code (`src/baby/animals.ts`). No emoji, so they look the same on every device.
- **Kind to babies:**
  - Nothing flashes: every glow fades in and out slowly.
  - All notes are from one soft scale, so mashing still sounds sweet; at most 12 sounds a second; low volume; sound can be off.
  - Words are said by the device's own voice ("God made the stars. Twinkle, twinkle!").
- **A timer the grown-up sets** (5, 10, 15, 20 minutes or no limit; 10 to start with). When it ends: night sky, "Twinkle, twinkle, little star" as a lullaby (a 1761 tune, public domain), "Night night", and touches go quiet. Screen time for babies should be short, so the toy winds down by itself.
- **Can't leave by accident:** the only way out is to hold the 🔒 for 3 seconds, then answer a sum (the same grown-up gate idea as the rest of the game). A wrong answer goes back to playing. The card tells parents about Guided Access and App pinning, since a web page can't block the home button.
- **Safe:** only the chosen time and sound setting are kept, on the device; nothing sent; no ads; no links inside the toy.
- **After a review** (five findings, all fixed): the toy goes silent when the tab is hidden or the device is locked; the lock and the sum work from a keyboard (Tab, hold Enter), and the toy ignores keys while the sum is up; the set-up card fits a 320 px phone; the wording about what is saved is exact; the test also fails on console errors and failed downloads.
- **Test:** `shots-baby.mjs` (20 checks: every scene, keys, the lock, the sleepy ending, a phone held upright).

## 2026-12-28: Write back to a letter (round 34)

- **Why:** a letter you can answer turns into a conversation. Kind act → letter → reply → thank you: each step gives a reason to go and see that villager again.
- **What:**
  - Each letter in My Letters has "Write back:" with three stickers: ❤️ 😊 🌟 (no typing). Tapping one sends it: "💌 Your ❤️ is on its way to Grandma Gigi!" The letter then shows "💌 You wrote back: ❤️".
  - The next time the kid talks to that villager, or a friend waves hello, they say thank you once:
    - ❤️: "💌 I got your ❤️, Brave Fox! It made my heart so happy!"
    - 😊: "…It made me smile all day!"
    - 🌟: "…You're a star too!"
    - (Before any story line, but only once.)
  - The Shine book counts "💌 n letters answered".
- **Safe:** stickers only, nothing typed, nothing leaves the device.
- **Test:** `shots-village.mjs` writes back ❤️ to the newest letter, then talks to its writer and checks the thank-you. The village, Shine, story, quests and island tests all passed on the release build.

## 2026-12-28: Today's kindness (round 33)

- **Why:** the daily challenge is what brings kids back each day. Now it also points them to a kind thing to do, and to the friendly things added lately that they might not have found yet.
- **What:**
  - The challenge card (📅) has a fourth line, apart from the three: "💛 Today's kindness".
    - The kindnesses take turns, one each day: give someone flowers, cheer someone up, find out what a friend loves, practise a pet trick, wish someone a happy birthday.
    - Each comes with a hint how ("look for a little rain cloud", "look for the balloons").
    - One that can't be done is skipped: tricks without a pet, or favourite things when every villager has already told theirs.
  - Doing it gives +10 coins. A moment later, once the kind thing's own message has been read: "💛 Today's kindness: done!", with "And let us not be weary in well doing." (Galatians 6:9)
  - The morning note about today's challenge mentions it too.
  - On a "cheer someone up" day, someone on Adventure Island feels sad about a minute in, not several minutes.
  - The Shine book counts "💛 n kind days".
  - Missing a day loses nothing.
  - The three challenge tasks for each day are unchanged (the kindness is kept apart), so the 📅 pill still counts three.
- **Test:** `shots-daily.mjs`: day A's card shows the kindness (a pet trick). A ⭐ by the puppy does it; the thank-you comes, and the pill still says 0/3.

## 2026-12-28: Cheer up a sad friend (round 32)

- **Why:** villagers already run to help the kid (🆘); now the kid can help them. Characters who have feelings seem real, and it teaches kindness: "Rejoice with them that do rejoice, and weep with them that weep" (Romans 12:15).
- **What:**
  - A few minutes into a world, then every 7–11 minutes, someone a little way off feels sad.
    - A little 🌧️ rain cloud floats over their head (seen from afar).
    - Their head hangs low, looking at the ground.
    - A note says "Someone on the island looks a little sad. Can you find the little rain cloud…?"
  - Close by, they say why, from 8 gentle reasons: "😢 My kite blew away in the wind…", "I tried to bake a cake, and it went all flat…"
  - Any kindness within a few steps cheers them up: ❤️, 🎉, 👋, ⭐, 👉, or a silly dance 💃.
    - The cloud turns into a 🌈 that floats away.
    - They say "😊 Thank you, Brave Fox! You've cheered me right up!" and dance.
    - +5 coins, with "A merry heart doeth good like a medicine." (Proverbs 17:22)
    - A thank-you letter comes later (1 Thessalonians 5:11).
  - **No pressure:** if nobody comes, after 4 minutes they feel better by themselves ("🙂 I feel a little better now."). Nothing is lost.
  - Never a shopkeeper, a job giver, a quest giver, the birthday villager or Goliath.
  - While sad they don't wave hello, run over or go visiting.
  - The Shine book counts "🤗 n cheered up".
  - Like showers, it doesn't come by itself in automated tests.
- **Test:** `shots-village.mjs` makes someone sad close by (a debug command), checks they say why, takes a picture, then a ❤️ cheers them up.

## 2026-12-28: Favourite things and friend cards (round 31)

- **Why:** a character feels real when you know something about them. Finding out what each friend loves is a gentle reason to talk to everyone, and the friends book becomes a collection that grows with every friend.
- **What:**
  - Every villager has a favourite thing, the same every time (chosen from their name), from 24 friendly ones: butterflies, baking cakes, flying kites, the sound of the sea…
  - Only a friend tells you. Talk to a friend (after the first hello) and they say "😊 Can I tell you a secret, Brave Fox? I really love 🪁 flying kites!" A note says it's now on their card.
  - In the Shine book (✨), each friend is now a button. Tapping one opens their card (read aloud when read-to-me is on):
    - what they love (or "❓ Talk to them to find out!")
    - 🎂 if it's their birthday today
    - games played together, and the last one
    - letters from them
    - where they live ("Lives on Adventure Island", "Lives in Sunshine City")
  - The Shine book counts "😊 n favourite things".
- **Safe:** all fixed text; stays on the device.
- **Test:** `shots-village.mjs`: a friend tells their favourite thing; the card shows it and their home, with a picture. The kind-word check now allows two more goes, since a friend's first chat may be their favourite thing.

## 2026-12-28: Best friends remember (round 30)

- **Why:** real friends remember what you did together. It turns a game you played into a shared memory, and gives the next game a reason.
- **What:**
  - At the end of hide and seek, Catch me or Copy me, each villager who played remembers it, and on which day (kept for the 300 most recent).
  - When a 💖 best friend runs over to say hello on a later day, they add, a moment after the hello: "😄 Remember our game of hide and seek yesterday? That was so much fun!" ("yesterday" only if it was; otherwise just "Remember our game of …?").
  - Not on the same day (they've only just played).
- **Test:** `shots-village.mjs` gives the best friend a memory of Catch me from yesterday and checks they say so after running over.

## 2026-12-28: Pet naps; good morning (round 29)

- **Why:** small things that make the world feel alive and aware: a pet that gets sleepy, friends who know what time it is.
- **What:**
  - **Pet naps:** when the kid stands still for 20 s, the pet lies down to sleep. It sinks a third of its height, so its legs fold away and its tummy is on the ground, and breathes slowly; realistic pets slow their idle animation; the dove settles on the ground with its wings folded.
    - A 💤 drifts up from it.
    - The nearest villager whispers "🤫 Shh… your puppy is having a nap!"
    - It wakes the moment the kid moves. Saying ⭐ to a sleeping pet wakes it too (the trick waits for next time).
    - Not while riding, at hide and seek, Catch me or Copy me, or while the pet is off saying hello or sniffing.
  - **Good morning:** a friend's hello when the kid comes near goes by the device's clock: "☀️ Good morning, Brave Fox!", "👋 Good afternoon…", "🌙 Good evening…". Very late at night: "🌙 Hello, Brave Fox! It's very late. Sleep well soon!"
- **Test:** `shots-village.mjs` makes the kid idle a long while (a debug command), checks the nap and 💤 with a picture, then walks and checks the pet wakes. The friend-hello check accepts the time-of-day greetings.

## 2026-12-28: Thank-you letters (round 28)

- **Why:** a kindness that the game remembers. Kids love getting post, and a letter from a villager you helped says "what you did mattered". It gives a gentle reason to come back that never punishes anyone for staying away: letters wait.
- **What:**
  - A kind act brings a letter from that villager about **3 minutes later** (real time), or the next time the kid plays if they've gone:
    - giving flowers
    - wishing a happy birthday
    - your pet saying hello
    - a new friend (❤️)
    - a new best friend
  - When it comes: "📬 A letter from Grandma Gigi! Tap 📬 to read it." A 📬 appears in the top bar with how many are new, gently growing and settling (slow, no flashing; still if the device asks for reduced motion).
  - Tapping 📬 opens **My Letters**, newest first. Tapping a letter reads it aloud (local voices only).
  - The letters are fixed text with the kid's game nickname, the villager's name and the pet. Each ends with a KJV verse:
    - flowers: Proverbs 15:13
    - birthday: 1 Thessalonians 5:16
    - pet: Psalm 145:9
    - friend: Proverbs 17:17
    - best friend: Philippians 1:3
    - e.g. "Dear Brave Fox, thank you for the lovely flowers! I put them in a vase by my window, and they make me smile every morning. Love, Grandma Gigi."
  - The Shine book counts "📬 n letters".
- **Limits:** each kind from each villager once a day; four letters a day at most; the 40 newest are kept (read ones go first).
- In automated tests letters only come when the test asks, so one never pops up in the middle of another check.
- **Safe:** nothing typed by anyone, nothing sent anywhere (it's all on the device).
- **Test:** `shots-village.mjs` gives flowers, delivers the letter at once (a debug command), and checks the 📬, the card and the verse, with a picture.

## 2026-12-28: A big speed-up for tablets (round 27)

- **Why:** Adventure Island, where most of the villager fun is, ran at about 2 frames a second on a slow tablet (measured with the computer's CPU slowed 4×). A game that stutters is a game kids put down.
- **Found by profiling:**
  - Three glass materials (a bee jar, a meadow glass, the message bottle) used real refraction ("transmission"). Whenever one was on screen, three.js drew the whole scene a second time every frame, and looked up every material's shader twice.
  - The open sea recomputed smooth-shading normals for 24,000 triangles every other frame.
  - 4,600 separate meshes, each a draw call.
  - (Also seen, and fine: about 9 s into play, slow devices switch to Simple graphics and every shader is rebuilt once.)
- **What:**
  - The glass is plain see-through glass. It looks nearly the same at this size.
  - The sea works out its normals exactly, along with the wave heights (the waves are a sum of sines).
  - New `batcher.ts`: once a level settles, still meshes that share a look are drawn together in batches (three's BatchedMesh, each copy with its own colour).
    - Batches are split into 40 m squares, so whole squares off screen are skipped with no work each frame.
    - The originals stay in place for the game to move, hide, recolour or remove; the batches follow them every frame.
    - Anything that starts moving, changes material or shape, or leaves the world goes back to drawing by itself.
    - `?batch=0` turns it off.
- **Adventure Island before → after:**
  - draw calls 5,791 → 1,534
  - full speed 23 → 60 fps (the screen's limit)
  - CPU slowed 4×: 2.3 → 11 fps
  - Other levels already ran at 60 fps even slowed (Sunshine City 37). Pictures with batching on and off match: only moving things differ.
- **Next, if needed:** the shadow pass is now about a quarter of the frame, and the game's own logic about an eighth.
- `__perf()` now also reports the batches and how many shader programs there are.
- **Test:** the whole suite (71 tests) on the speed-up build: 69 passed.
  - `shots-village` failed only on its new checks for rounds 28–32, which were added to the test while the suite ran, before those rounds were built.
  - `shots-farm` was a race in the test, not a game bug: it pressed E by the goat and teleported away before the next frame handled the press (batching off made no difference). The test now waits for the press to land.
  - Then, with rounds 28–33 built in, 20 related tests all passed on the release build (village, daily, farm, stickers, Shine, fetch, story, showers, animals, mounts, moves and the village playtests).

## 2026-12-28: Teach your pet tricks (round 26)

- **Why:** a pet you can teach is a pet you bond with, and "practice makes perfect" is a lovely thing to learn. It's a reason to come back to your pet: patient, gentle, and never lost.
- **What:**
  - Say ⭐ with your pet within 5 m and it has a go at a trick.
  - It learns a new one at 3, 6, 10 and 15 goes of practice: **Spin**, **Bunny hops**, **Roll over**, **Dance on two legs**.
  - Before it knows a trick, its tries are small and wobbly. Once learned, it does them properly.
  - Each new trick: +2, and "🐾 Your puppy learned a new trick: Spin! +2 "A righteous man regardeth the life of his beast." (Proverbs 12:10)".
  - The first ⭐ explains: "🐾 Your pet is trying a trick! Say ⭐ again to practise: practice makes perfect."
  - Each pet learns for itself, so a new pet starts fresh while the puppy keeps what it knows. The Shine book shows "🐾 n/4 pet tricks" for the pet you have.
  - The villager nearest says "🐾 What a clever puppy!" instead of "⭐ Wow!".
- On two legs, the pet is lifted so its back feet stay on the ground. The dove does its tricks in the air, and loops the loop for the last one.
- **Not:** while riding, at hide and seek, Catch me or Copy me (⭐ is a Copy me move), while the pet is off saying hello or sniffing, or more than once every 1.2 s.
- **Test:** `shots-village.mjs` says ⭐ three times by the pet and checks it learns Spin (+2, Proverbs 12:10). It then skips ahead to the 15th go and checks the last trick, with a picture.

## 2026-12-28: Flowers to pass on (round 25)

- **Why:** kindness that travels. A best friend gives the kid something, and the kid gets to give it on. Flowers already made someone's day (bought at the city flower shop), but you couldn't see them.
- **What:**
  - **You can see the flowers now:** a little paper-wrapped bunch (pink, yellow, white, purple, orange), held in front of the chest by the same hand-reach as the umbrella.
    - The flower shop's flowers show in the kid's hand.
    - Whoever is given flowers holds them for 40 s.
  - **A best friend's present, once a day:**
    - The first 💖 best friend to run over to the kid each day carries a bunch.
    - On arriving: "💖 I missed you, Bouncy Bunny! I picked these flowers for you. 💐 Give them to someone, to make their day!", and the flowers pass to the kid's hand.
  - Giving them is the existing flower moment: talk to anyone → "💐 Flowers? For me? Oh, how kind of you! …", +5, Ephesians 4:32, and now they stand holding them.
- **Not:** when the kid already holds flowers (one bunch at a time). No streak, nothing lost by missing a day.
- **Test:** `shots-village.mjs` (phone part) checks the best friend brings flowers, then that giving them to another villager gives +5 and Ephesians 4:32, with the villager holding them; with a picture.

## 2026-12-28: A villager's birthday, every day (round 24)

- **Why:** a small, warm reason to visit each day that never punishes missing one. Celebrating someone else's day is a lovely thing for a child to practise, and it makes the village feel like real people with lives of their own.
- **What:**
  - On each level with three or more ordinary villagers, one of them has a birthday today, picked from the date and the level.
    - Never a worker, a shopkeeper, a quest giver, Goliath or the boat folk, so their own jobs aren't crowded out.
  - They hold three balloons (pink, yellow, blue) that bob about, and their name tag wears a 🎂.
  - Coming within 6 m, they wave and say "🎂 It's my birthday today!", and the 🎉 sticker glows for 10 s.
    - A friend says it in the same breath: "👋 Hi, Bouncy Bunny! 🎂 It's my birthday today!"
    - They say it again each time the kid comes back after being more than 15 m away.
  - Saying 🎉 near them:
    - they dance and say "🎂 Thank you! Hooray!", then "😊 You made my birthday so happy, Bouncy Bunny!"
    - confetti in three colours, falling, not flashing
    - +3 coins, and the toast "🎂 You wished … a happy birthday! +3 "This is the day which the LORD hath made; we will rejoice and be glad in it." (Psalm 118:24)"
    - It counts once a day for each birthday person; after that they say "🎈 Thank you for my birthday wishes!"
  - On a birthday, neighbours out visiting choose the birthday villager first (from up to 24 m), and arrive with "🎉 Happy birthday!"; the birthday villager dances and says "😄 Thank you! Come in, come in!".
  - The Shine book counts 🎂 birthdays.
- **Also:** when a visitor and the person who lives there are both within talking distance, talking goes to the one who lives there. A visitor standing beside Chief Blaze used to get the kid's hello instead of him, so the kid couldn't ask for the job.
- **Ethics:** no streaks, no missed-day penalty, nothing to buy; a different villager tomorrow.
- **Test:** `shots-village.mjs` checks the 🎂 tag and three balloons, the hello and the glowing 🎉, then that 🎉 gives +3 and the Psalm, with a picture. The debug command `birthday-rearm` makes the hello deterministic in the test.

## 2026-12-28: Villagers call the kid by their nickname (round 23)

- **Why:** being known by name is the heart of feeling welcome. The kid already has a game nickname (two words from fixed lists, such as "Bouncy Bunny"), shown on their HUD. Villagers who know the kid now use it.
- **What:**
  - Meeting someone for the first time: "👋 Nice to meet you, Bouncy Bunny! …" before their usual first line.
  - Friends wave with "👋 Hi, Bouncy Bunny!", whether greeting the kid as they come near or waving back.
  - Best friends say "💖 There you are, Bouncy Bunny!", "💖 I missed you, Bouncy Bunny! …" and "💖 Hello, Bouncy Bunny!".
- **Safety:** the nickname is only ever the made-up two-word game name; never a real name, and nothing typed.
- **Test:** `shots-village.mjs` checks a friend from before says hello using a two-word nickname.

## 2026-12-28: The pet says hello to villagers (round 22)

- **Why:** the pet followed the kid everywhere but never met anyone. A dog that trots up to a neighbour for a pat is one of the most real, warm little moments there is.
- **What:**
  - When the kid has stood still for 2.5 s within talking distance of a villager, the pet trots over to just in front of them, on the kid's side.
  - The villager bends down to give it a pat (the pat gesture), says "🐶 Hello, puppy!" (the kid's own pet: "🦊 Hello, fox!", "🐲 Hello, baby dragon!"…) and then "😊 So sweet!".
  - The pet does its happy spin, then goes back to the kid.
  - Once per villager per visit.
- **Not:** during hide and seek, Copy me, Catch me or the pet's sniffing; not to Goliath, boat folk, someone walking somewhere, or someone on a different level.
- **Test:** `shots-village.mjs` stands by a villager (the kind-word check), then checks the pet's hello and the villager's pat, with a picture.

## 2026-12-28: The older tests now test the real build

- **Found:** 28 test scripts ignored the `DIST` setting and always loaded an old `dist/` folder from 19 November. So the playtests for jobs, city, faith, the islands, driving, flying, photos and others had been checking a weeks-old game, not what was being shipped.
- **Fixed:** every script now loads `DIST` (falling back to `dist/`).
- **Then ran all 25 on today's build.** No game bugs turned up; three things in the tests needed fixing:
  - Eleven tests drew the game in software (`swiftshader`). Adventure Island is now too much for that: starting it blocked the page for 20–30 s, and the tests timed out. They now use the real GPU, as the village test always has.
  - `playtest-jobs` stood where the bosses used to live (Chief Blaze has moved to the fire station). It now finds each villager by name, wherever they live.
  - `playtest-faith` once caught the game paused mid-job, and passed when run again. Its failure message now names any open overlay, to pin it down if it comes back.
- **Later the same day:**
  - `playtest-quests` moved to the GPU too.
  - `playtest-faith`'s picture spot moved off the ark's travel gate; landing on the gate opened it and paused the game, which was the mid-job pause.
  - The village test waits up to 45 s for friends walking home from a far hiding place (it used to give up at 25 s), and walks to where they are.
- **Checked:** Adventure Island draws about the same as before the villager rounds (~5,800 draw calls; the same frame times on the GPU and with the CPU slowed 4×). The new village life didn't make it heavier.

## 2026-12-28: The kid comes alive when left standing (round 21)

- **Why:** put the controller down and the kid froze like a statue. Characters children love do little things while they wait. It makes the kid feel like *theirs*, and it's a smile when they come back to the screen.
- **What** (`updateIdle`), only after the kid has stood still for a while:
  - After 4 s, when nobody's close enough to look at, the kid glances about: down at their pet, off into the distance, up at the sky.
  - After 12 s they turn round to face the camera and give the player a little wave.
  - 40 s later a little dance, then a wave, and so on.
- **When not:**
  - anyone near: a villager close by (they'd be talking), or a friend online within 4 m
  - riding, sitting, in the air, a storm, the Lighthouse game, eyes shut at hide and seek, or the camera out
  - any movement starts the count again
- No sound, so it never nags; it's something to notice, not a call to play.
- **Test:** `shots-village.mjs` stands still at the start, then checks the kid waves while facing the camera (within 0.7 rad), with a picture.

## 2026-12-28: "My friends" in the Shine book (round 20)

- **Why:** the count of friends in My adventures is a number; children want to see *who*. A page of names is a collection that grows with kindness, and a reminder of who to go back and play with.
- **What:**
  - Under My adventures, "❤️ My friends" lists every friend as a chip: 💖 best friends first (purple), then ❤️ friends (pink).
  - Up to 60 are shown, then "+N more".
  - With no friends yet it says how to make one: "Say ❤️ to a villager to make a friend!"
- Names are the villagers' own made-up names; nothing about the child is shown.
- **Test:** `shots-village.mjs` checks the list in the Shine book shows the friends made in the test, with 💖 for the best friends.

## 2026-12-28: A best friend runs over to say hello (round 19)

- **Why:** coming back to a world should feel like coming home. Friends already wave from 6 m; a best friend should be *glad you came*.
- **What:**
  - Once per visit, a 💖 best friend who spots the kid within 17 m (on foot, same level) runs over: "💖 There you are!" (follow mode, so they run to catch up).
  - When they reach the kid: a wave and "💖 I missed you! I'm so glad you came back. Shall we play a game together?"
  - They then tag along like any follower, so the game button (🙈 / 🙌 / 😆) is right there.
- **Limits:**
  - workers or anyone with no straight way over give a big wave and "💖 Hello, best friend!" instead
  - not during Copy me or Catch me, not while riding, not when the parade is full, and not someone out visiting or being visited
  - 17 m keeps it inside the parade's 20 m "too far to keep up" rule
- No coins: it's a welcome, not a reward to farm.
- **Test:** the phone part of `shots-village.mjs` plants a best friend from before, stands 12 m from their spot, and checks they come running and say they missed the kid.

## 2026-12-28: 💖 Best friends (round 18)

- **Why:** the friends' games (🙈 Hide and seek, 🙌 Copy me, 😆 Catch me) needed something that grows from playing them, a reason to come back to the same villagers. Friendship that deepens with time spent together is the kindest kind of progress.
- **How:**
  - Every friends' game played to the end counts for each villager who played it: everyone found, a Copy me finished (whatever the score), everyone caught.
  - Three games together and that villager becomes a 💖 best friend, and a ❤️ friend too if they weren't one already.
  - Their name tag turns purple with 💖 at once.
  - A moment after the game's own cheer, they dance and say "💖 Best friends!". One toast names everyone new: "💖 You and Grandma Gigi are best friends now! +5 'There is a friend that sticketh closer than a brother.' (Proverbs 18:24)".
- **Ethics:**
  - It only ever goes up: no decay, no "visit or lose them", no daily requirement.
  - The +5 is play coins, once per best friend moment.
- **Stored:** `friendPlays` (name → games, the 300 most played) and `bestFriends` (names). Shown in My adventures (💖 best friends).
- **Test:** `shots-village.mjs` plays all three games with the same three villagers, then checks that they became best friends (the toast with Proverbs 18:24), that their tags wear 💖, and the Shine book count.

## 2026-12-28: Neighbours visit each other (round 17)

- **Why:** villagers stood on their spots all day; even with glances and chats, a village where nobody ever goes anywhere looks like a stage set. People pop round to see each other.
- **What:** now and then (about one village-life moment in six, at most two at once), a free villager 9–30 m from the kid strolls over to a neighbour 5–16 m away:
  - at 1.5 m/s, along a walkable line (no walls, drops or deep water), stopping 1.3 m short, as people stand to talk
  - they turn to each other: "👋 Hello, neighbour!", a wave back, "😄 Come in, come in!", then a couple of chat bubbles
  - after 6.5 s: "👋 Bye!" and home again (put straight back if that's out of sight and far from the kid)
  - nobody sets off again for 75 s, so it's never the same two over and over
- **Who:**
  - workers, shopkeepers, quest givers, boat folk and anyone the story needs stay put; the neighbour being visited stays put too
  - 👉 asked of either one gets "😊 I'm visiting a friend!" / "😊 My friend is visiting!"
- **Code:** two new parade modes, `visit` (stroll to the end) and `chat` (stand and talk, then home with a goodbye), plus a `visit` event when they arrive.
- **Test:** `shots-village.mjs` starts a visit with the debug hook, then checks the villager sets off, arrives within 2.2 m of the neighbour to chat, and ends up home again. It also takes a side-on picture of the chat.

## 2026-12-28: A kind word about the kid's pet or hat (round 16)

- **Why:** the kid chooses a pet and a hat on the dress-up screen (and earns more as Shine gifts), but nobody in the world ever noticed. Being noticed is what makes characters feel real, and it rewards dressing up.
- **What:** after hello, and after any weather, lamp rumour or news about the kid's adventures, a villager may say one kind word, once per visit (`kidPraise`). Examples:
  - "What a lovely puppy! 🐶 I can see they love you."
  - "Is that your fox? 🦊 How sweet! God made every creature."
  - "I love your crown! 👑 You look wonderful."
  - "What a splendid sailor hat! ⚓"
- **Who says it:**
  - the kid's friends always do, and about one villager in three
  - so it stays a nice surprise and villagers keep their own lines
  - neighbours pick different things (the pet or the hat, and different wording)
- Every pet and hat has a plain name (husky puppy, little lamb, knight's helmet, star crown…). Nothing is said about the kid's body, skin, hair or clothes: only things they picked to show off.
- **Test:** `shots-village.mjs` talks to a free villager (one in three) and checks for a kind word.

## 2026-12-28: Villagers glance about, and watch a kid run past (round 15)

- **Why:** a crowd that stares straight ahead until you're 6 m away looks like shop dummies. Real people glance at each other, at something across the field, and turn their heads when a child runs by.
- **What changed** (`npcs.ts`, `lookFor`), in order of what wins:
  1. A kid within 6 m: looked at in the face (as before; the body turns too).
  2. A kid running or riding past within 15 m (faster than 2.5 m/s, smoothed): heads follow them as they go by. Head only, so it reads as noticing, not staring. Only about 3 in 5 villagers do this (chosen by name), so a whole street doesn't turn at once.
  3. Otherwise, every 1.3–6.5 s a villager picks a glance and turns their head back again:
     - 30%: at the nearest neighbour's face (within 6 m)
     - 28%: at something 9 m off, at eye level or up at the sky, within a wide cone in front
     - otherwise: straight ahead for a while
- The head turn is the same neck-and-head turn the models already had (±1.1 rad, never behind them), so it can't look broken. Walking villagers and far-off ones (beyond 45 m, which animate less often) don't glance.
- **Test:** `shots-village.mjs` samples the head turns of the villagers 9–40 m from a kid standing still for 6 s, and checks at least two of them looked about.

## 2026-12-28: 😆 Catch me! (tag with the friends who follow you) (round 14)

- **Why:** running about is what small children love most in a playground, and chasing is the oldest game there is. It's an active game anywhere there's open ground, with nothing to read.
- **How it plays:** the game button now goes round three friends' games: 🙈 Hide and seek (two or more friends) → 🙌 Copy me → 😆 Catch me → round again. With one friend it's Copy me and Catch me in turn.
  - The friends (up to three) giggle "😆 Catch me!" and run off, each its own way: 6–10 m away from the kid, zig-zagging off again whenever the kid comes close.
  - They stay within 22 m of where the game began, never into deep water, up a drop or through a wall (the same walking checks as the parade).
  - A friend who has got away and stands far off waves "😆 Over here!".
  - Touch one (within 1.4 m) and they're caught: "😆 You got me!", a dance, and they follow the kid again.
- **Fair for small legs:**
  - They run at 4.8 m/s, against the kid's 7.
  - After about 5 s of being chased they tire ("😮‍💨 Puff, puff!") and slow to 3.7 m/s, so a determined toddler always gets them.
  - Nobody can be caught in the first 1.2 s, so it's never over before it starts.
- **The end:**
  - Everyone caught: +3 play coins and 1 Corinthians 9:24, "So run, that ye may obtain."
  - After 75 s without catching everyone: "😅 Phew! You caught 2 of 3. Well run!", with no penalty, and everyone comes back to follow.
  - It stops quietly if the kid rides off, wanders away (34 m) or a storm comes.
  - Counted in My adventures (😆 Catch me).
- **Code:** a new parade mode `flee` (a walk along a given line at a given speed that stands at its end). `rejoin` takes over from `unhide`, so both hiders and runners come back the same way.
- **Tests:** `shots-village.mjs` checks:
  - after Copy me the button offers Catch me
  - the start toast
  - the friends run more than 3.5 m away
  - a friend chased for a while gets tired
  - each catch is cheered
  - the 1 Corinthians toast and +3 coins
  - the Shine book count
  - It also takes a picture of the friends running off.

## 2026-12-28: 🙌 Copy me! (follow the leader with the friends who follow you) (round 13)

- **Why:** walking about with a parade is nice, but the friends needed something to *do* together even where there's nowhere to hide. Copy me works anywhere, needs no aiming or speed, and teaches the sticker buttons by playing.
- **How it plays:** with one or more villagers following, the game button offers "🙌 Copy me". With two or more it takes turns with 🙈 Hide and seek, offering whichever wasn't played last, so both get found.
  - Over six rounds, a friend does a move: 👋 a wave, ⭐ a star, 🎉 a cheer (both with a happy hop), 💃 a dance, or ⬆️ a jump. They show it in a bubble ("💃 Dance!").
  - The kid copies with the same button: stickers 1, 2 and 5, dance 7 or Space on a keyboard; on a phone, the same sticker buttons and JUMP.
  - With several friends, they take turns leading.
- **Kind to small players:**
  - A wrong move gets "🙂 Try again!" and the right button starts to glow: a slow grow-and-shrink, never a flash.
  - The button also glows after 2.6 s of waiting. After 7 s the friend shows the move again ("👀 Like this!"), then moves on with "🙂 Next one!".
  - No penalties and no timer on screen.
- **The end:** everyone dances. Four or more copied: +3 play coins and Ephesians 5:1, "Be ye therefore followers of God, as dear children." Fewer: "Well done! Play again any time." Games are counted (`copyGames`) in My adventures (🙌).
- During the game, the wave, star and cheer stickers count as moves and don't set off the usual villager answers, and the kid's dance doesn't start a dance party.
- **Tests:** `shots-village.mjs` checks:
  - after hide and seek the button offers Copy me
  - the start toast
  - a wrong move gets "Try again" with a glowing button
  - all six moves copied
  - the leader's happy hop
  - the Ephesians toast and +3 coins
  - the count in the Shine book
  - It also takes a side-on picture of a friend doing a move.

## 2026-12-28: The pet sniffs out hiders, and villagers have heard what the kid has done (round 12)

- **The pet helps at hide and seek:** after 35 s of looking, the kid's pet (everyone starts with a puppy) sniffs out whoever is still hiding nearest. It runs to them with a happy chirp ("🐾 Sniff, sniff… your pet has found someone! Follow them!"), then spins when it gets there. It does this again every 16 s.
  - Pets jump straight to the kid when more than 14 m away, so the pet is led there a few metres at a time and never just appears beside the hider.
  - Hiding giggles still come first, at 25 s.
- **Villagers have heard about the kid** (`kidNews`): after hello, when there's no weather or lamp news to share, a villager mentions something the kid has done. Each villager says one thing per visit, and different villagers pick different things:
  - "I heard you've found 3 rainbows! God always keeps His promises. 🌈"
  - "Was that you splashing in all those puddles?"
  - "I heard you found everyone at hide and seek!"
  - "The sailors say you guided 5 boats home…"
  - "Everyone's talking about you: 4 friends!"
  - "6 jobs done! You're such a good helper."
  - Only things the kid has actually done are mentioned, so the village feels like one place that notices and is proud of them.
- **Tests:** `shots-village.mjs` skips ahead to the sniffing and checks the pet runs toward a hider (with the toast). It checks a villager mentions the hide and seek win after hello.

## 2026-12-28: Village life from a distance, friends who say hello, and "My adventures" in the Shine book (round 11)

- **Why:** more of "make characters more real" and "draw and keep players on". A village where everyone stands still facing the same way, until you walk right up to them, doesn't feel lived in. And the things a kid has done (friends made, rainbows found, games won) were only ever mentioned once in a toast.
- **Which way villagers face** (`npcs.build`): before anyone comes close, each villager faces a neighbour standing within 5 m, as if chatting. Otherwise they face roughly where kids arrive, each a little differently. Before, everyone was created facing the same way (north).
- **Village life** (`updateVillageLife`): every couple of seconds, someone 9–30 m from the kid does something small. The distance means it's seen across the field and never gets in the way of talking or tests.
  - **A snack or a drink:** the hand comes up to the mouth.
  - **A wave across the field:** only from someone the kid has met this visit or made a friend of. They turn to face the kid first.
  - **A little chat:** two neighbours turn to each other and swap sticker bubbles ("🌸 Lovely day!", "🐟 Big fish today!", "🙏 God is good!"…).
  - Nobody walking with the kid, hiding, under an umbrella or busy with a gesture is picked. A new `turnTo` lets a villager turn smoothly when the kid isn't close.
- **Friends say hello:** the first time each visit that the kid comes within 6 m of a friend (❤️), the friend waves and says "👋 Hi, friend!".
- **My adventures** (Shine book): a row of chips under the Shine bar shows lamps home (of 9), friends, rainbows, big splashes, hide and seek games won, boats guided home, jobs done, Daily Stars and castle stickers (of 20). Zeros are shown softly, as a gentle invitation, never a warning; everything is counted on this device only.
- **Tests:**
  - `shots-village.mjs` checks the Shine book shows a friend, a hide and seek win and 0/9 lamps (`99-village-adventures.png`).
  - On a phone, it checks that a friend from before waves hello on meeting.

## 2026-12-28: Hide and seek with the villagers following (round 10)

- **Why:** hide and seek is the game every young child knows. It's "not just walking about" in the purest way: looking, peeking round corners, the thrill of finding someone. It builds on the villagers who now follow the kid.
- **How it plays:**
  - **Starting:** with two or more villagers following, the use button offers "🙈 Hide and seek".
  - **Counting:** the screen goes dark while the kid counts to ten with their eyes shut ("No peeking!", 5 s, and the kid can't move). Each friend says "🙈 OK!" and slips away to hide.
  - **Seeking:** "Ready or not, here I come!" A friend is found when the kid gets close, or sees them on screen (not behind anything) for a moment. They say "😄 You found me!" and follow again.
  - **The end:** finding everyone brings +5 play coins and Matthew 7:7 ("Seek, and ye shall find."), and games won are counted on this device.
  - **Hints:** after 25 s, anyone still hidden giggles now and then ("👀 Hee hee!" in a bubble that shows through walls, with a giggle sound).
  - **No pressure:** after 2½ minutes, or if the kid goes far away or rides off, the game ends gently ("👋 Here I am!") with nothing lost.
- **Hiding places** (`hidingSpots` in `boot.ts`): just behind a building, wall, hedge or stall that's taller than a person, 6–30 m away, on the far side from the kid, or a little round to either side.
  - The spot must be on dry ground the kid can reach and not indoors. It must be clear of walls and other people, at least 4 m from other hiding places, and out of sight of both the kid's eyes and the camera (head and knees).
  - Sight is checked with a ray against the world's solid boxes.
  - A hider's name tag is hidden while they hide: at 2.3 m up it would peek over a hedge.
- **Tests:** `shots-village.mjs` checks the offer, the dark counting screen, that the kid can't walk off while counting, that every friend is out of sight at their spot, "Ready or not", finding each one (cheered), and Matthew 7:7 with +5. Pictures: `99-village-counting.png`, `99-village-hiding.png`.

## 2026-12-28: The villagers answer the kid's stickers: they come along, run to help, dance along and make friends (round 9)

- **Why:** the user asked to "make characters more real" and for "not just walking about". Villagers only ever stood on their spot and turned to face the kid. Most children play offline, where five of the seven sticker buttons (⭐ 👉 🆘 🎉 ❤️ and 💃) did nothing but put a bubble over the kid's own head. Now every button is a way to play with the villagers, with no typing: they answer in short fixed sticker phrases.
- **What each button does:**
  - **👉 Follow me!** The nearest villager within 8 m says "👍 OK!" and comes along. Up to five can follow, two by two behind the kid. Three make a parade, with Psalm 133:1 ("Behold, how good and how pleasant it is for brethren to dwell together in unity!").
    - **Who can't come:** people at work stay put: shopkeepers and job givers ("💼 Sorry, I'm working!"), Skipper Sue ("⛵ I must mind my boat!"), quest givers, whoever the story needs just now, and Goliath.
    - **Going home:** after 75 s they say "👋 Bye!" with a wave and walk home. They also turn back if the kid rides off, swims or is carried more than 20 m away, or stays on a ride for 25 s.
  - **🆘 Help!** The nearest villager within 15 m who has a clear way across says "💛 Coming!" and runs over. They pat the kid on the shoulder and say "Are you all right? There, there…". If a heart is missing, they give one back (at most once a minute). The first time brings Galatians 6:2.
  - **❤️ Friends!** The nearest villager answers "❤️ Friends!" and becomes the kid's friend. Friends are counted once each, on this device. The first brings Proverbs 17:17; 5, 10, 25 and 50 friends bring +5 play coins once each.
  - **💃 Dance:** everyone within 10 m joins in. Three or more make a dance party, with confetti and Psalm 149:3 the first time.
  - **👋 Hi!** Villagers close by wave back with a real wave (the hand up beside the head, three waves), and the nearest two say "👋 Hi!" ("👋 Hi, friend!" to a friend). The kid waves too, and so does a friend's kid online.
  - **🎉 Yay! and ⭐ Wow!** Villagers cheer, or say "⭐ Wow!".
- **How they walk** (`parade.ts`): everyone walks a path of points half a metre apart, with no path-finding.
  - A follower walks the short straight line from home to the kid (only if it's clear of walls, drops and deep water), then the kid's own footsteps, so they go round corners the way the kid did.
  - The kid's steps are only recorded on foot and out of deep water.
  - They walk a step to either side of the path. This keeps the middle clear: the first test pictures showed a follower straight behind the kid hiding them from the camera. The side spot is only used where there's room to stand.
  - Going home, they walk the same path back with any loops cut out. Anyone walking home who is out of sight and 14 m behind the kid is simply put back.
- **Not done:** villagers still don't stroll about on their own. Jobs, quests, the story arrow and many tests rely on them standing at their spots; a follower is only away for a minute or so, by the kid's choice.
- **Tests:** new `shots-village.mjs`.
  - **Parade:** three villagers joining one by one (with the parade toast); walking behind the kid two by two; nobody between the camera and the kid.
  - **Stickers:** the kid and the villagers waving; the dance party; a friend counted only once.
  - **Going home:** followers turning back when the kid goes far away, and all getting home.
  - **🆘 Help:** someone running over and giving a heart with Galatians 6:2.
  - **Workers and phones:** a job giver staying at work; 👉 on a phone's sticker bar.
  - **Pictures:** `99-village-*.png`.

## 2026-12-28: Clouds gather before a shower, villagers talk about the weather, and the kid gets an umbrella (round 8)

- **Why:** a shower that just switches on feels mechanical. Real weather is noticed and talked about, and the people in the world are the best way to show it ("make characters more real"). Kids also want to be part of it.
- **Clouds gather:** in the half minute before a shower the sky greys a little (up to a quarter of the way to the shower's grey). The rain then carries on from however grey it had got, so the sky never jumps.
- **Villagers talk about it** (`weatherLine` in `boot.ts`): after hello, a villager mentions the weather when there's some to mention, once each per phase per shower. Otherwise they talk about the lamps as before. Different villagers say different things:
  - **Before the rain:** "Look at those clouds! I think it's going to rain soon. ☁️", "My knees say rain is coming! They're never wrong."
  - **During it:** "Lovely rain! ☔ The flowers and the frogs are so happy.", Job 5:10 (KJV), "Splish splash! Have you jumped in a puddle yet? 💦"
  - **While puddles last:** a nudge to jump in one.
  - **While the rainbow is out:** "They say there's a treasure where it touches the ground. Run and see!", and the seven colours.
- **The kid's umbrella:** while it rains, each kid holds one up too: yellow for player 1, sky blue for player 2. It's put away whenever they ride or sit on anything, and comes down when the rain stops. The toast says "Up go the umbrellas! ☂️".
- **Tests:** `shots-showers.mjs` now brings the shower 14 s forward and checks that the clouds gather first and that a villager mentions the rain coming. It checks the kid's umbrella is held over their head in the rain and goes away after.

## 2026-12-28: Puddles to jump in after a shower (round 7 of "continue until you are satisfied")

- **Why:** jumping in puddles is one of the simplest joys there is for small children, and a shower is the perfect time for it. It turns the shower into something to do, not just something to watch ("not just walking about").
- **What happens** (`Puddles` in `weather.ts`, `boot.ts` `puddleSpots`/`splash`):
  - **Where:** when a shower starts, up to a dozen puddles are laid on open, flat ground 4–26 m round the kid. They're never in the water, indoors, against a wall or on a ledge, and at least 3 m apart. They use the same `standable` check as the rainbow's end.
  - **Filling:** they fill over 8 s of rain, with little rings rippling out where the drops land. Each has a lumpy outline from one of four shared shapes, turned and sized differently, in a shiny blue-grey that catches the sky.
  - **Splashing:** running through one makes a little splash in time with the steps. Jumping in makes a BIG splash: spray, two rings spreading over the water, and a splash and a plop.
  - **Counting:** big splashes are counted on this device. The first says "💦 SPLASH! Jumping in puddles is the best!". At 10, 25, 50 and 100 there's a little cheer and +5 play coins, once each, so it can't be farmed for coins.
  - **Drying:** they stay about 75 s after the rain stops, then dry up over 20 s. A new world clears them at once.
- **Tests:** `shots-showers.mjs` checks that puddles gather on open ground near the kid, are still there after the rain, give a SPLASH when jumped in (counted), give the 10-splash cheer and +5, and dry up afterwards. Picture: `99-showers-splash.png`.

## 2026-12-28: Rain showers, umbrellas and rainbows on the outdoor worlds (round 6 of "continue until you are satisfied")

- **Why:** the worlds always had the same weather. A shower makes a world feel alive, and it gives the villagers something real to do: they put their umbrellas up ("make characters more real"). The rainbow afterwards gives kids somewhere to run ("not just walking about"). It also carries the faith theme, God's rainbow promise, in a moment kids will remember, and it's a gentle reason to keep playing a little longer with no pressure.
- **What happens** (`src/game/weather.ts`, `boot.ts` "Rain showers and rainbows"):
  - **When:** on Sunny Meadow, Bubbly Beach, Jungle Vines, Adventure Island, Sunshine City, Noah's Ark, Paradise Resort and David and Goliath (`showers: true` in `world.ts`), a shower comes about 2½–3½ minutes into a visit, then every 4–6 minutes.
  - **The shower:** over 4 s the sky fades to that world's own sky gone grey (a golden evening stays warm), the sunlight softens to overcast, and rain falls round the camera with a quiet pitter-patter. It says: "🌧️ Pitter-patter! A little rain shower. Keep watching the sky for a rainbow afterwards! 🌈".
  - **The umbrellas:** each villager puts one up, a moment apart, with a pop if you're near. It's held in their right hand beside the head, with eight panels in colour and white. Their name tag rises above it.
  - **The rainbow:** after 24 s the rain stops, the umbrellas come down and the sky clears over 5 s. Then a rainbow comes out with one end touching the land 16–32 m from the kid, ahead of the camera, never in the water, on a roof or indoors. A kid on foot gets a soft 3½ s camera glance up at it (their controls don't change). "🌈 A rainbow! Can you run to where it touches the ground?"
  - **The chest:** where it touches there's a little chest with a soft column of light, so it can be found from afar. Reaching it opens the lid: +12 play coins, rainbow sparkles, nearby villagers cheer, and Genesis 9:13 (KJV). Noah's Ark adds "God's promise to Noah, and to you!". The rainbows found are counted on this device ("That's 3 rainbows!").
  - **No pressure:** the rainbow stays 90 s and missing it costs nothing, since another shower comes a few minutes later.
- **Waits its turn:** never during the storm scene, the lighthouse game (starting it clears any shower and rainbow at once), indoors, or on a story page. Rain is never drawn indoors or under the sea, and there's no thunder or lightning.
- **Rain that shows:** a plain line is only ever one pixel wide in WebGL, which is invisible on a bright day. So `Rain` draws thin strips turned to face the camera. The storm scene uses the same `Rain`.
- **The sky mood can blend now:** `skyMood(m, k)` goes `k` of the way from the real sky, fading the sky dome out over the mood's colour. Fading the dome means making it see-through, which needs a rebuilt shader (`needsUpdate`), so that happens once per change, not every frame. A mood's fog can be "grey": the world's own fog colour greyed and darkened, and its distances can be relative to the world's own.
- **Characters** (`player.ts`): `setUmbrella(on, colour)` holds an umbrella in the right hand. On the human models the hand reaches up to the grip, which sits beside the head. On the simple fallback models the arm is raised. A villager holding an umbrella doesn't start other hand gestures. The umbrella itself is in `umbrella.ts`.
- **Tests stay predictable:** in an automated browser (`navigator.webdriver`) showers only come by themselves when the link asks (`&weather=1`). Long playtests on shower worlds won't be rained on halfway through.
- **Tests:** `scripts/shots-showers.mjs` checks:
  - the first shower's timing, the grey sky, the rain and the toast
  - every villager's umbrella going up, held over the head
  - the rainbow's end on land nearby, the umbrellas coming down and the sky clearing
  - the chest's coins, verse and count, the next shower's timing, and "That's 2 rainbows!"
  - a phone, and a golden-evening shower that stays warm
  - no showers on the Moon, and a shower that waits for the lighthouse game to end

  Pictures: `99-showers-*.png`.

## 2026-12-28: The Night of the Big Storm plays as a short opening scene (round 5 of "continue until you are satisfied")

- **Why:** the whole story hangs on one event, the storm that blew the nine lamps away, but a new player only read about it on a page. Seeing it happen gives them a reason to care before the first page asks for help ("add a theme and story line to everything", "not just walking about").
- **What happens** (`src/game/storm.ts`, `boot.ts` `startStorm`/`updateStorm`/`stormCamera`): the very first time a new story begins on Adventure Island, before its first page:
  - The sky goes dark, rain sweeps past, wind rises and falls, and thunder rolls twice, far away. The words say "One dark and stormy night, the wind blew and blew…".
  - The camera looks across the water at the Lighthouse, with its nine lamps rattling on the gallery.
  - At 2.6 s a great gust ("WHOOSH! The wind blew the Lighthouse's nine lamps far away!") whirls the lamps up and off in every direction, each a warm glow with a little trail. The camera follows them up.
  - At 7.5 s the sky comes back and the story's first page opens: "The Night of the Big Storm".
- **Gentle on purpose:** no lightning flashes or anything that strobes (photosensitive kids), no scary sounds, and it's short. Any key or a tap anywhere on the scene skips it ("Tap to skip ⏩" in the corner).
- **It plays like a little film:** black bars top and bottom and no buttons (`body.cinema` in `index.css`). Only the sound button stays, so a grown-up can turn the thunder off. The kid can't walk, jump, talk or ride during it.
- **Waits its turn:** the daily surprise message holds until the storm is over, so it doesn't cover the storm's words. It never plays again once the first page has been seen, nor with `?story=0`, nor anywhere but the island. It isn't needed elsewhere: a new player always starts on the island, and a kid who starts somewhere else gets the "how it all began" page.
- **One sky-mood helper for the storm and the lighthouse fog** (`skyMood` in `boot.ts`): it keeps the real sky and puts it back afterwards. While a mood shows, the sky dome and the sun hide and the sky is the fog's own colour, so the horizon melts into the mist. (Tinting the dome couldn't match, because the dome's colours go through tone mapping and the fog's don't, which left a light band along the horizon.) The fly-through hoops hide during the storm, as they already did in the lighthouse game.
- **Sounds** (`audio.ts`): a new `longHiss` helper for noise longer than the 1-second buffer (looped, with its filter moving and fading in and out). It makes "storm" (wind plus two low rolls of thunder) and "whoosh" (the gust).
- **Tests:** `scripts/shots-story.mjs` checks that a brand-new story starts with the storm, with the dark sky, the film bars and the buttons hidden. It checks that the gust blows the lamps more than 10 m from the lantern, that WHOOSH shows while the page waits, and that afterwards the sky and buttons come back and the first page opens. On a plain link, it checks that the storm plays and a tap skips it. Pictures: `99-story-storm-1/2.png`.

## 2026-12-28: Sailors on the lighthouse boats, and a keeper's tally (round 4 of "continue until you are satisfied")

- **Why:** the boats in Shine the Light were empty, so finding one felt like ticking a box. A person on board who is visibly lost, and then visibly glad, turns it into helping someone, which is the whole story's point ("make characters more real").
- **The sailors** (`src/game/beacon.ts`): each little boat has a lookout at the bow in a yellow rain hat, with their own skin tone and shirt colour.
  - Lost: they shade their eyes with one hand and turn their head and body to look all round for the way.
  - Found: they turn to face the lighthouse and wave both arms over their head, a "Thank you! 💛" pops up over the boat and fades after a few seconds, and they sail home still waving.
  - The toast says it too: "Toot toot! "Thank you!" That boat can see the way home!"
  - They're simple shapes (capsules and spheres, a smile, a hat), not full villagers, so five boats cost almost nothing.
- **A keeper's tally:** every boat guided home is counted on this device. The top line at the end of a round says "All home safe! You've guided 15 boats home". At 10, 25, 50 and 100 boats there's a milestone toast with +10 coins: "Keeper Kai says you're a natural!", "You're a real lighthouse keeper now!", "Every sailor knows your light!", and Matthew 5:14 at 100. Like everything else, it only goes up: no streaks, no timers, nothing to lose.
- **Tapping the top line during a round** explains the controls, instead of opening the story recap page in the middle of the game.
- **Test fix:** `playtest-island` now gives the island's first load 60 s instead of 20 (it ran out twice while the machine was busy, and passed whenever it ran alone).
- **Tests:** `scripts/shots-beacon.mjs` adds close-ups of a lost sailor (not waving) and a found one (both arms up, the thank-you showing), the tally after a round, the top line's count, tapping the top line, and the 10-boat milestone with its coins.

## 2026-12-28: Shine the Light: work the lighthouse's great lamp and guide lost boats home (the user asked for "not just walking about")

- **Why:** finishing the story lit the Lighthouse, but then there was nothing more to do with it. The story's whole idea is light that helps people find their way, so the reward for lighting the lamp is being allowed to work it. It's a real little game (aim, hold, find), it's quick, and it can be played again. That keeps kids coming back without any streaks or timers.
- **How it plays** (`src/game/beacon.ts`):
  - Bounce up to the top of the lighthouse (the spring is beside it). On the gallery the button offers "🔦 Shine the light".
  - Fog rolls in and the day dims to a misty dusk. Five little sailboats (red, blue, green, yellow, purple) are lost in the fog, two at a time, each with a big ❓ that shows through the fog.
  - Turn the great beam with ◀ ▶, A/D, the stick or a drag, and hold it on a boat. Its lantern warms up, and after a moment it lights, toots, turns and sails off round the island for home (+3 coins).
  - All five home: +10 coins, a cheer with the time, and "Let your light so shine before men" (Matthew 5:16). The fastest round is kept on this device ("That's your best yet!"), which is gentle self-competition with nothing to lose.
  - Then the fog clears and play goes on. E or the 🚪 Stop button ends a round at any time. Leaving the level ends it too, and the weather is put back first.
- **Design details:**
  - The camera stands behind the lamp and looks along the beam, so turning the beam turns the view. Boats out of sight get the story's arrow at the edge of the screen, and the top line counts the boats home.
  - The kid stays at the lamp (no walking or jumping off the gallery while working it). Story pages wait until the round is over.
  - The beam picks the side of the lighthouse with the most open sea, and never swings back over the land. Boats only appear on water.
  - Only after the story's ending, so the great lamp is dark until the kid has lit it (with the story off, as on test links, it's always there). Villagers mention it after the ending: "Keeper Kai says you can work the great lamp yourself!"
- **Tests:** `scripts/shots-beacon.mjs`:
  - the button on the gallery; the fog and dimming; boats over water in front of the lamp; the top line
  - D turns the beam right on screen, A left, and a drag turns it too; the kid stays put
  - guiding all five home; the coins; the cheer and the best time; the fog clearing afterwards
  - playing again; E to stop; no jumping; not offered before the story's ending, offered after it

## 2026-12-28: The story in the world: villagers talk about the lamps, and Skipper Sue's lost boat (the user asked to "continue until you are satisfied")

- **Why:** the story had a line at the top and chapter pages, but the places themselves didn't know about it. A theme "in everything" means the people and the sea should feel the storm too, and the ending should change something you can see.
- **Villagers talk about the story.** After hello, everyone in a place who isn't busy with a job, a quest or the current step says one line about the storm and their lamp, once a visit. Neighbours say different things, then go back to their own chatter. Before the lamp is found they give hints ("I think that lamp landed somewhere really high up. Maybe on top of a tall tower?"). Afterwards they thank you, or tell the Bible story ("God gave Nineveh a second chance. He is kind and full of love."). Adventure Island counts the lamps coming home ("3 of the Lighthouse's lamps are home!"), sends you to Keeper Kai when all nine are back, and thanks you after the ending. Lines are in `CHATTER` in `src/game/storydata.ts`.
- **Skipper Sue's lost boat** (`src/game/lostboat.ts`): a fishing boat drawn in code, with a red and white hull, a blue-roofed wheelhouse, a mast with a flag and a lantern, crates, rope and a lifebuoy.
  - From the start, it drifts in slow circles outside the harbour mouth, rocking on the waves, with its lantern dark and a big ❓ over it. You can see it from the dock and the beach. The circle is clear of the pirate ship's.
  - Sail out, or wade (the bay is shallow), and Skipper Sue calls out: "The storm blew out the Lighthouse, and now I can't find my way into the harbour! Please help Keeper Kai find the lamps!" As lamps come home she says how many she can see twinkling.
  - At the finale its lantern lights, and it sails in round a curve and ties up beside the dock ("⛵ Look! Skipper Sue can see the Lighthouse. Her boat is sailing home!"). The first time you're near after that, she thanks you with 20 coins from her catch, once.
  - This gives the story a reason you can see from the first minute (a lost boat needs the Lighthouse) and an ending that changes the island.
  - She is a real villager standing on the boat, so she can be talked to, but she is never picked as a stop for letter deliveries. She's called Skipper Sue because the island already has a Guard Gus. With the story off (test links) her boat is simply tied up at home.
- **Tests:** `scripts/shots-lostboat.mjs`: the boat lost and drifting with Sue aboard, her call-out up close, villager chatter once a visit, the lamps counted, the trip home at the finale, mooring at the dock, the 20-coin thank-you once, and the story-off case.

## 2026-12-28: The Lighthouse Lamps: one story through every place (the user asked to "Add a theme and story line to everything", "and not just walking about")

- **The story:** a storm blew the nine lamps out of the island's Lighthouse. They flew away through the travel gates, to places all over the world and even to long, long ago. Now the Lighthouse is dark, and the boats can't find their way home. Keeper Kai needs a helper. In every place, the child helps the people there, finds that place's lamp, and sends it home. When all nine are back, the Lighthouse shines again.
- **The theme** is Matthew 5:14-16, "Ye are the light of the world… Let your light so shine before men, that they may see your good works". It matches the game's name (Philippians 2:15). Each lamp is named for the good thing done to win it: Helping, Kindness, Wonder, Promise, Second Chances, Courage, Joy, Never Giving Up, and the Star.
- **Why a lighthouse:** Adventure Island already had one, out on the water and reachable only by boat. It is a goal you can see from the hub, and it gets brighter every time a lamp comes home.
- **Every chapter is things to do, not walking about.** The steps reuse what each place already had (jobs, lost-animal quests, shops, boats, trampolines), so each one has a real task and a reward:

  | # | Place | Chapter | What the child does | Verse |
  |---|---|---|---|---|
  | 1 | Adventure Island | The Night of the Big Storm | meet Captain Coral, bring Shepherd Sam's three lambs home, climb Lookout Hill for the lamp, sail out and give it to Keeper Kai | Matthew 5:14 |
  | 2 | Sunshine City | The Lamp in the City | meet Mayor Marigold, find Granny Whiskers' kittens, buy flowers and give them away, bounce up Sunshine Tower | Ephesians 4:32 |
  | 3 | Moon Base | The Lamp on the Moon | meet Zib, find moon crystals for Blorp, drive the moon buggy, moon-jump up the floating rocks | Psalm 8:3 |
  | 4 | Noah's Ark | The Lamp and the Rainbow | help Noah load the animals two by two, find Shem's doves, bounce up onto the deck | Genesis 9:13 |
  | 5 | Jonah and the Big Fish | The Lamp and the Big Fish | sail Jonah to Nineveh, meet the King, sail to the big fish and bounce onto its back | Jonah 4:2 |
  | 6 | David and Goliath | The Lamp of Courage | Jesse sends bread and cheese to Eliab at the camp, pick five smooth stones for David, King Saul gives the lamp | Joshua 1:9 |
  | 7 | Paradise Resort | The Lamp at the Resort | meet Manager Mia, clean the beach with Lifeguard Leo, find Grandma Ruth's coins, bounce onto the hotel roof | Luke 15:9 |
  | 8 | Sky Islands | The Lamp in the Clouds | clear two Sky Islands, then the lamp waits by the next portal | Isaiah 40:31 |
  | 9 | Bethlehem | The Brightest Light | meet Shepherd Eli, find the Wise Men's gifts, follow the star to Mary and baby Jesus | John 8:12 |

- **Always a next step:**
  - a line at the top says what to do now ("🪔 2/9 · Help Shem find his doves")
  - a gold arrow at the edge of the screen points the way when the goal is out of sight
  - a gold beam and ring stand on the goal, and a ❗ floats over the person to talk to
  - goals over water point to the sailboat first ("hop in the sailboat first")
  - tapping the line opens the chapter page again, with "👉 Now: …"
  - When a place's chapter is done, the line names the next lamp and where to travel. The travel list marks places with a lamp still out there (🪔) and the next one ("✨ next lamp"). The title screen shows "The Lighthouse Lamps: 3 of 9 home · Next: …", and its welcome line now tells the story.
- **Pages:** each chapter opens with a picture-book page (emoji art, a few short lines, the verse, the nine lamps) and ends with a "… is home!" page. Pages pause the game and are read aloud when Read to me is on. A held jump can't skip a page in its first 0.7 seconds. A child who starts somewhere other than the island sees the beginning of the story first. Chapters can be done in any order; the "next" suggestion follows the story order.
- **The lamps:** a brass and warm-glass lantern that bobs in its beam. The first one is carried in the child's hands to Keeper Kai. The rest fly home over the sea in a sparkling arc: +25 play coins and 300 points each. The Lighthouse gallery has nine lamp places that light up one by one, and its glow grows with each. With all nine, two beams sweep across the sky.
- **The finale:** "All 9 lamps are home! Go back to Adventure Island". Keeper Kai is waiting, fireworks go up over the Lighthouse, +100 coins, and a last page, "The Lighthouse Shines!", ends on Matthew 5:16: that's how God's light shines through us, by helping people.
- **Safety:** the story is saved on this device only (`game.story`), the same as everything else. No new text input, nothing sent anywhere, and coins stay play coins.
- **For tests:** the story is on for everyone. Test links that jump straight to a place (`?level=`) leave it off unless they add `story=1`, and `story=0` turns it off. Tests that open the plain link now add `story=0`. `scripts/shots-story.mjs` plays the whole story (83 checks): every chapter and lamp, the boat pointer, the pages and the Space guard, the finale, a plain link, and `story=0`. `scripts/playtest-story-reach.mjs` checks that a child can really get to every lamp, playing each climb with the arrow keys and real physics: walking up Lookout Hill, bouncing up Sunshine Tower and onto the hotel roof (steering in the air), hopping up the moon rocks, walking up the ark's ramp, and wading out to the spring that bounces them onto the big fish.
- **Fixed along the way:**
  - The first lamp sat a metre from Lookout Hill's party balloon, so picking it up also grabbed the balloon and floated the child off the hill. It now waits on the hill's east edge, the side children climb up from, clear of the balloon, the star and the scroll. A test checks it.
  - In daylight, glows added on top of a bright sky barely showed. The lamps are now warm gold glass with a painted gold halo, the Lighthouse's glow sits in front of its lantern, and its beams fade outward from the light.
  - The hidden Shine Level pop-up was catching taps in the middle of the screen. On an upright iPad it sat right over ▶ Play, so tapping Play did nothing. The cause was a `#ui-overlay button` rule that turns taps on for every button. Hidden pop-ups now can't be tapped, and screen readers skip them.
  - On an upright phone the emoji sticker row covered the third row of status pills. Now the sticker row, and the story line, sit just under the status pills, however many rows they wrap into.
  - On a phone held sideways, story pages shrink to fit, and their button always stays in view.

## 2026-12-26: Sunshine City rebuilt bright and busy, with shops to visit (the user asked for "city and nice buildings like wobbly life")

- **What we made:** our own bright toy-town look, in the same open-world spirit as Wobbly Life, not a copy of that game's buildings or style. Sunshine City (level 12) already had streets, traffic, jobs and glass towers, but it looked sparse and muddy. The plain blocks were dark brick, big squares stood empty, and the orange evening light dulled everything.
- **A sunny day:** blue sky, white sunlight and a light paving bounce. The city has a sunny name, and colours read best in daylight.
- **New buildings, made in code** (`src/game/citybuild.ts`). Each is a painted box dressed like a real building:
  - a darker plinth, a band over the ground floor, white corner quoins, a cornice and a parapet
  - white-framed windows with sills, some with curtains; window boxes of flowers; coloured shutters on shops
  - **shops:** big shop windows, a glass door, a fascia with a painted sign (emoji and name) and a striped, scalloped awning
  - **flats:** balconies with railings and pot plants, a front door with a canopy, roof gardens
  - **offices:** ribbon windows and a glass lobby
  - **civic buildings:** steps, columns and a pediment
  - **warehouses:** roller doors and high windows
  - **on the roofs:** wooden water tanks, air-conditioning boxes and stair huts, kept to the back corners so the stars and landing spots on rooftops stay clear
  - Every building in the city shares four materials and is merged into four meshes. Speed on a slowed-down computer went from 17 to 19 frames a second, and draw calls from 479 to 472.
- **The Town Hall** stands on the fountain square, with a clock tower whose hands keep real local time. It strikes the hour with bells when you're in the city, and "Read the big clock" says the time in words, with Ecclesiastes 3:1.
- **Twelve new buildings** fill the empty spaces:
  - peach flats and the doctor's beside the towers
  - a café and a flower shop either side of the fire station lawn
  - a sweet shop and a surf shop by the east beach
  - flats, a library and a balloon shop by the west beach
  - a juice bar and a gift shop on the seafront
  - The old blocks became a toy shop, the Sunshine Market, an ice cream parlour, a bakery, a pet shop, pink flats, and a harbour market and boat house. The walk-in houses got signs and awnings, and they're painted plaster in a bright city instead of the kit's red brick, which turned every colour muddy.
- **Things to do** (`src/game/cityfun.ts`). Treats at the counters cost play coins and use powers the game already has:
  - ice cream ◉2: super speed
  - a warm bun ◉2: mega jumps, with John 6:35 the first time
  - a lollipop ◉1: giant
  - a juice or a hot chocolate ◉1: +1 ♥
  - a balloon ◉3: float up
  - flowers ◉2: talk to any villager to give them. "You made someone happy!" +5 coins, with Ephesians 4:32. Kindness pays back more than it costs.
  - The doctor gives a free check-up (hearts full), and the library reads a random Bible verse (read aloud if Read to me is on).
  - Without enough coins, the shopkeeper says what it costs and takes nothing.
  - The bakery faces the avenue because the trampoline up to its roof stands on its north side.
- **Pigeons** on the fountain square and in Maple Park:
  - They peck about and bob their heads as they walk.
  - They flutter up and circle if you run at them; walking past slowly is fine.
  - Stand still and "Feed the pigeons": they come round for crumbs, with Matthew 6:26 the first time.
  - Being fed, they trust you and only running scares them. A jump across the map, such as a respawn, doesn't count as running.
- **Tests:**
  - new `shots-city`: every counter, each treat and its power, coins taken, too few coins, flowers given to Mayor Marigold, the clock's real time, pigeons fed, scared and settling, and pictures (99-city-*)
  - `playtest-city`'s travel-gate check expected exactly 8 places; there are 9 since Bethlehem was added, so it now accepts 8 or more. It failed on the old build too.

## 2026-12-26: My Little Garden, which grows in real time (keeping players coming back, kindly)

- **Why:** the best reason to come back tomorrow is something you made that has grown while you were away. It's gentle, true to life, and needs no pressure: plants never wilt or die, so nothing is lost by staying away.
- **Where:** on the grass by the house near the start of Adventure Island, so every child passes it. It has four raised wooden beds inside a white picket fence, with a way in, a sign ("🌱 My Garden · Plant · Water · Grow") and a watering can (`src/game/garden.ts`).
- **Growing:** "Plant a seed" puts in the next kind not grown yet: a sunflower, tulips, strawberries, roses, daisies or a big pumpkin.
  - It grows in real time, even when the game is closed: a sprout after a minute, a little plant after 10 minutes, a bud after 45 minutes, and in bloom after 3 hours. Each stage is its own model, swaying gently.
  - "Water the…" moves it halfway to its next stage straight away, once a stage. The first watering gives 1 Corinthians 3:6 ("I have planted, Apollos watered; but God gave the increase").
  - "Look at the…" says, in a child's words, when the next stage comes ("in about 12 minutes", "in a few hours", "tomorrow").
  - A 💧 floats over a thirsty bed and a ✨ over one ready to pick. Children near the garden hear when something sprouts, buds or blooms.
- **Picking:** +10 coins (which also fill the Shine bar) and a garden verse: Matthew 6:28, Ecclesiastes 3:11, Song of Solomon 2:12, Genesis 8:22, Ecclesiastes 3:1–2 or Genesis 1:12. Each new kind goes in the garden book ("3 of 6 kinds grown"), and growing all six earns +25 coins.
- **Coming back:** the title screen says what's waiting ("🌻 2 things are ready to pick in your garden!"). Soon after play starts on Adventure Island, there's a welcome back: "Your garden grew while you were away. Go and see!"
- **Fence:** the pickets are solid, so children go in through the gap and not through the fence. A test walked a child at it from three sides in every direction.
- **Shirt hems:** where a top hangs over trousers, the part of the trousers hidden under it now hugs the body, so its rough edge can't poke out through the hem.
- **Slow devices:** a blink shorter than one frame used to be skipped completely, so on a slow tablet children never blinked. A blink now always shows for at least one frame. The faces test counts blinks rather than watching for them.
- **Tests:** new `shots-garden`:
  - four empty beds, planting, and watering (half the wait)
  - a sprout a minute later, with its message
  - each bed getting a different kind
  - the stages and the bloom, by moving the garden's clock on
  - picking (coins, the book, a verse)
  - the title line and the welcome back after time away
  - all six kinds with the bonus
  - pictures of every kind and stage (99-garden-*)

## 2026-12-26: Shine Levels, gifts, sparkle trails and the Treasure Shop (the user asked for "ideas that will draw and keep players on")

- **Why:** coins only bought two houses, so after a while there was nothing to save up for and no sense of growing. Children come back for a goal they can see and a gift at the end of it. This round adds that, kept kind: no real money, no timers, no "come back or lose it", nothing random to gamble on.
- **Shine Levels** (`src/game/shine.ts`):
  - Every coin a child earns also fills their Shine bar, and spending coins never empties it.
  - Level 2 takes 30 coins (a few minutes of play), then a little more each time (70, 120, 180...), so the first gifts come fast and later ones take a few visits. Levels carry on past 16.
  - Each level has a name about light, from "Little Light" up to "Shine Like Stars" (the game's name), and a KJV verse about light (Matthew 5:16, Psalm 119:105, Proverbs 4:18 and others).
  - Children who were already playing start at the level their saved coins reach. The first time they play, a welcome card says so.
- **Fifteen gifts**, one for each level from 2 to 16: five hats, five pets and five sparkle trails, taking turns.
  - **New pets:** a little lamb, bunny and dove (the dove flies at the child's shoulder) are built in code. The fox, fawn and pony are the game's real animated animals, the fawn and pony made small like babies.
  - **New hats:** sun hat, big bow, a glowing star crown and a cowboy hat.
  - **Sparkle trails** (`src/game/trails.ts`): sparkles, hearts, stars, a rainbow or falling petals follow a child as they run, and twinkle gently when they stand still. Friends playing online see each other's trails.
- **The celebration:** a new level brings fireworks, a burst of sparkles and a dance. A card shows the level, the gift and the verse, and tapping it puts the gift on. Read to me reads it aloud. If a big reward jumps several levels at once, there's one card.
- **The Shine book:** tap the ✨ pill in the top bar (it fills up like a little bar) or the Shine line on the title screen, which always names the next gift ("50 more coins to 🦊 Fox"). It shows every gift (got, wearing, or the level it comes at); tap one to wear it.
- **The Treasure Shop**, in the same book: eight more treats bought with coins earned by playing. They are a sunflower, a sailor hat, a top hat, music-note and snowflake trails, a turtle, a penguin (both waddle) and an alpaca, priced from 40 to 150 coins.
  - The first tap on a treat asks "Tap again: buy for ◉ 80", so nothing is bought by accident. A treat that costs more than the child has says how many more coins they need.
- **Dress up:** gifts that aren't theirs yet are shown greyed with a small badge (🔒 and the level, or the price). Tapping one says how to get it, and a shop treat opens the shop. There's a new Trail row. A saved look can't wear something not yet earned.
- **Tests:** new `shots-shine`:
  - the bar filling, level 2 at 30 coins with its card, gift and verse, and tapping the card putting the trail on
  - sparkles following a running child
  - the book with 15 gifts and 8 treats
  - a treat that costs too much not being bought, and the top hat bought with two taps
  - a big reward jumping to level 9 with one card
  - the welcome for a child with coins saved
  - the badges and tips on the dress-up screen
  - pictures of every new hat, pet and trail (99-shine-*)

## 2026-12-26: children who look and move like children (the user asked to "make characters more real")

- **Faces** (`src/game/faces.ts`): the kids' body model is a grown-up's, shrunk. Its face is now reshaped once when it loads, as a child's face:
  - bigger eyes set wider across the face
  - a shorter chin and a smaller nose
  - fuller cheeks
  - thinner, lighter eyebrows, made flatter so they no longer stand off the skin like little slabs
  - a slightly thicker neck
- **Proportions:** a bigger head on a shorter neck, a narrower chest, slimmer arms and legs, and a flatter chest for girls.
- **Grown-up make-up removed:** the skin picture had grey-blue eye shadow painted round the eyes. It's now blended into the skin around it when the game starts.
- **Warm skin in the shade:** under a cap, faces were lit only by blue sky and green grass, which made skin look olive and made the whites of eyes and the undersides of eyebrows green. Light from the sky and ground now keeps most of its brightness but little of its colour on skin, eyes and hair, a little warmer on skin, as real skin looks. Sunlight is unchanged.
- **Blinking:** kids blink every 2 to 6 seconds, sometimes twice. Each blink is the eye squashed to a line, with skin-coloured lids, so it reads as a real blink, not a dark slit. Grown-up villagers whose eyes are their own part (all the men, and women in dresses) blink too.
- **Relaxed hands:** fingers curl softly toward the palm instead of sticking out stiff and flat.
- **Clothes:** the shirt's bottom edge and the ends of sleeves and shorts used to follow the body model's big triangles, so they were zig-zag. They're now cut straight, and the shirt flares a little at the waist.
- **Tests:** new `shots-faces`:
  - the kid blinks, and their eyes are open more than 85% of the time
  - a blink caught on camera
  - at least two villagers blink
  - no errors
  - pictures of a girl and a boy, close up and from the side, hands, hems and a villager (99-faces-*)

## 2026-12-24: baby sea turtles and dolphins on Sunset Island (the user chose "More fun things")

- **Why here:** the new train takes children to Sunset Island, so the island needs something to do. Sea life fits a beach island, and it's gentle and real.
- **The turtles' nest** (`src/game/turtles.ts`) is on the east beach: a low sandy mound ringed with pebbles, with a little sign ("🐢 Turtle nest · Shh! Babies!").
  - **Uncovering it:** "Brush the sand away gently", three times. The second brush shows the eggs, and after the third they wiggle and hatch.
  - **Six hatchlings** with patterned shells and paddling flippers crawl one after another, straight down the beach to the sea.
  - **Helping:** the middle two get stuck behind a short piece of driftwood ("Lift the turtle over the log"), and two others topple onto their backs and wave their flippers ("Turn the baby turtle over"). That's four small helps per nest. The log was shorter after a first try where it trapped all six, which felt like a chore.
  - **The seagull:** it circles overhead and comes down beside a turtle that has no child nearby. That turtle tucks in and waits, and walking over sends the gull flapping away with a squawk. Nothing bad ever happens to a turtle; this is a kids' game.
  - **Reaching the sea:** each turtle splashes in and swims off. When all six are safe it's +10 coins (the first time) and Matthew 18:14 ("It is not the will of your Father which is in heaven, that one of these little ones should perish"). Forty seconds later there's a new mound to uncover.
- **Dolphins:** a pod of three swims round Sunset Island just offshore, which takes them under the train bridge too, so children on the train see them.
  - They're smooth grey-blue with pale tummies, fins and moving tails. Each leaps out in a big arc every few seconds, with splashes and happy clicks and whistles.
  - The first time one leaps near a child, it's +5 coins and Psalm 104:25 ("So is this great and wide sea, wherein are things creeping innumerable, both small and great beasts").
- **New sounds:** a seagull's "kee-ow" and a dolphin's clicks and whistle, both made in code like the others.
- **Daily challenge:** a new task, "Help the baby turtles reach the sea".
- **Tests:** new `shots-turtles`:
  - the nest, three brushes, and the hatching
  - the seagull landing by a lonely turtle, the turtle hiding, and the gull flapping off when a child walks over
  - every toppled and stuck turtle helped, and all six reaching the sea with the coins and verse
  - three dolphins, a leap nearby, and the message with Psalm 104:25
  - no errors

  The game now keeps its last 20 messages for tests (`toasts` in the debug view), because messages replace each other quickly. Pictures 99-turtles-*: nest, eggs, hatchlings, gull, stuck, flipped, dolphin. `shots-daily` now plays day 20048, since the new task changed the old day's mix. The full suite is now 46 tests.

## 2026-12-23: the Sunset Line, a little steam train over the sea (the user chose "More fun things")

- **What it is:** a miniature railway, the kind found in a park, in `src/game/train.ts`:
  - A green steam engine (brass bands and dome, a tall chimney, red wheels with moving coupling rods, a cowcatcher and a lamp) pulls two open carriages, one yellow and one pink, each with striped canopies and two benches.
  - It runs from **Seaside Halt** on the main island's east beach, past the little sandbar, over a wooden trestle bridge to **Sunset Island** station. It goes round Sunset Island's west meadow and comes back over a second bridge, so it always runs forwards.
  - The bridges have piers, side beams and railings.
  - The stations have brick platforms with paving and a white edge line, a striped canopy, a bench, a blue name board and a brass bell on a post.
  - The engine puffs steam with every half turn of its wheels, with a lazy puff while it stands. It toots as it leaves and as it comes in, with a "chff" sound when you're close.
- **Why a train, and why there:** the main island is now full, but the sea between the east beach and Sunset Island was empty. Sunset Island could only be reached by boat, so most children never saw it. Now there's a fun way there that small children can manage. Fisher Finn moved off the bridge's landing to stand by the new station, and he and Captain Coral now mention the train.
- **It runs to a timetable worked out from the clock**, not from when the level loaded. It stands 11 seconds at each station, and one round trip is about 53 seconds. So:
  - friends playing online see the same train in the same place, and can sit in it together (riding shows 🚂 on their name tag);
  - the station bell can say exactly when the next train comes.

  Because of this, ringing the bell doesn't make the train leave sooner.
- **Playing:**
  - **Getting on:** wait on the platform. When the train is in, the button says "🚂 Hop in", which puts you on the nearest free bench. There are 4 seats, enough for both local players.
  - **On the move:** the button reads "Toot toot!" and blows the whistle, so a child can't fall off over the sea.
  - **At a station:** the button reads "Hop off", and so does pushing the stick or a move key.
  - **First ride across:** riding all the way to Sunset Island the first time gives +10 coins and Psalm 121:8 ("The LORD shall preserve thy going out and thy coming in…").
  - **The bell:** "Ring the station bell" says "All aboard! It leaves in N seconds" or "The train will be here in N seconds".
  - **Safety:** a child standing on the rails gets nudged aside by the train, never run over.
  - **Daily challenge:** a new task, "Ride the train to the other station".
- **Tests:** new `shots-train`:
  - two stations
  - the train standing at Seaside Halt, and getting on
  - sitting at carriage height
  - pulling out, and the whistle on the move without falling off
  - the button saying "Toot toot!"
  - riding over the sea
  - arriving at Sunset Island with the coins and verse
  - hopping off onto the platform
  - the bell saying when the train comes
  - a child on the track being nudged off
  - no errors

  Pictures 99-train-*: halt, engine, aboard, bridge, sunset, and the whole line from above. The daily test's days still fit with the train in the mix. The full suite is now 45 tests.

## 2026-12-23: sell-ready polish, round 2 (the user chose "Sell-ready polish" again)

- **Friends online now see what each other is doing.** Before, only position, stickers and stars travelled between players. A friend sitting on a throne, swing or carousel, or riding a horse, looked to everyone else like they were sitting in a **car**: the "riding" flag meant "in a car" to the other player, and every mount sets it. Fixed, and more:
  - Each player now also sends a number for what they're sitting on or riding (horse, donkey, alpaca, dragon, balloon, throne, slide, swing, roundabout, seesaw, zip line, fire pole, carousel, Ferris wheel) and whether they're seated. It's an index into a fixed list, never text, the same rule as names and stickers.
  - The other player sees their friend sitting (or in the riding pose) with that icon on their name tag, e.g. "👑 Bouncy Panda", instead of floating in a car.
  - The horse, swing or throne itself still lives in each player's own game. Copying every animal and ride over the network would be a much bigger job for little gain.
  - **Cheers:** when a player earns 10 or more coins at once (that's how every finished activity pays: the eggs, a pot, honey, Poppy, a fish...), friends on the same level see them do a 🎉 "Yay!" with a little dance and sparkles, and hear a chime if nearby. It's limited to one cheer every 4 seconds.
- **Joining a room waits longer: 30 seconds instead of 12.** While testing, the free public matchmaking server took about 15 seconds just to answer, so joining would have failed with "Couldn't find that room" even with the right code. This is one more reason to run your own server (`VITE_PEER_HOST`, see MONETIZATION.md) before selling.
- **Sound stops when the game is out of sight** (another tab, the home screen, a locked iPad) and carries on when the player comes back. Before, the title music kept playing in a hidden tab. Game portals require this. iPads that leave sound "interrupted" after a call also get it back on the next tap.
- **Shirt hem tidied.** The shirt's overlap over the waistband used to hang a tongue of fabric down the middle of the back, with a hole showing the trousers. Its edge now sits higher (spine weight 0.08 instead of 0.03). Lower brings the tongue back, and much higher (0.1, 0.15) shows skin at the sides. Two tiny slits remain at the back hem; they read as seams.
- **First load checked:** about 11.5 MB before the title screen (the game code is 1.75 MB, about 0.54 MB compressed, plus the scenery, animations and kids' models), and playable in about 5 seconds here. That's acceptable for the game portals, so I didn't take the risk of re-compressing the models. Also removed a leftover old copy of the game code from the published folder. Nothing used it, but it was still being published.
- **Tests:** new `playtest-online-fun` (two players in a room on the castle island: the throne shows 👑 and sitting with no car, standing up clears it, a horse ride shows 🐴 with no car, a cheer arrives, no errors). `shots-polish` also checks that sound stops while hidden. Both online tests now wait up to 45 seconds to make a room, and `playtest-online` can test any build (`DIST=`). Its shared-star step now hops onto a star, because rooms start on the big island and no longer have stars straight ahead. The full suite is now 44 tests. The two online ones need the internet and say SKIPPED if the matchmaking server can't be reached.

## 2026-12-23: sell-ready polish, round 1 (the user chose "Sell-ready polish")

This round shipped together with the farmyard: the farmyard's test run was still going when the user picked this, so both went out in one update.

- **Installable, with an app icon.** It now has a proper icon instead of a plain green square: a smiling gold star in a blue sky with clouds. `scripts/make-icons.mjs` draws it in every size phones, tablets and browsers ask for (192, 512, a "maskable" one for Android, and 180 for iPhone/iPad). An app manifest means it can be added to a home screen and opens full screen like an app. The page has the theme colour and Apple home-screen tags.
- **Works offline.** A small offline helper (`sw.js`) is generated at build time in `vite.config.ts`:
  - After the first visit it keeps the game's own files, so the game starts with no internet (church halls, car journeys).
  - Models, music and pictures are saved the first time they're used.
  - Each build gets its own name, so a new version replaces the old copy.
  - Builds for game portals (Poki, CrazyGames) don't get one, because those sites host the game themselves.
  - Tested: the game opened with the network switched off still starts and plays.
- **A graphics setting** (✨ Graphics on the title screen) cycles through Auto, Best and Simple, and is remembered.
  - **Simple** draws at normal pixel density instead of up to 2× on sharp screens, and uses a smaller shadow map with cheaper shadow edges.
  - **Auto** (the default) watches how smoothly the game runs during the first 8 seconds of play, after 2 seconds of loading. Below 32 frames a second it quietly switches to Simple. It doesn't pop up a message, because a child doesn't need one.
  - `?gfx=simple` or `?gfx=best` tries one without saving it.
- **The children look like children.** The base bodies are grown-ups (adult proportions, a woman's figure on the girl, muscles), so they now get:
  - **Proportions:** the head is about 20% bigger, the legs 10% shorter, the arms about 9% shorter, and the shoulders and chest narrower. This is done with bone scaling, so clothes, hair, cap and glasses all follow.
    - The walk and run animations carried size values for every bone, which put the grown-up leg length back on every step. They're now dropped for the resized bones.
    - Walking speeds use the shorter stride, so feet don't slide.
    - The body is lowered so the shorter legs reach the ground. Tested: feet on the ground standing and walking.
  - **Shape:** the body mesh itself is reshaped once, in its rest pose: a slimmer, flatter chest (most on the girl), narrower hips and a smaller bottom. The skin's muscle detail is softened by about half.
    - Rebuilding the normals at first wrote over data the model file packs together with them (the bone weights), which broke the skeleton. The test caught it, and the normals now get their own buffer.
- **Fixed: the girl's face looked green.** This was already in the live game. Two causes:
  - Her model file carries vertex colours (a mask from the tools it was made in) that tinted her face. Skin now ignores them.
  - In shade (under her cap) skin only got the sky's and grass's blue-green light. Skin now has a soft warm glow, the way light passing through real skin looks warm.
  - Skin tone now comes from a greyed copy of the skin texture, so it's one even tone from face to feet.
  - (The green skin choice in Dress up is still there on purpose.)
- **Fixed: skin showing at the waist.** The strip of body where the top meets the trousers or shorts belonged to neither piece. Tops now overlap the waistband, sitting just outside the trousers. The belt that used to hide the gap is gone.
- **The online-play server can be swapped without code changes.** Build variables `VITE_PEER_HOST` (and `VITE_PEER_PORT`, `VITE_PEER_PATH`, `VITE_PEER_KEY`) point the game at your own PeerServer instead of PeerJS's free public one. The deploy workflow passes them through from GitHub's Actions variables. See MONETIZATION.md.
- **The parents page** now explains offline play, adding the game to a home screen, and the graphics setting.
- **Tests:** new `shots-polish`:
  - manifest and icons
  - the offline helper running
  - the game opening with no internet
  - the graphics button cycling and being remembered
  - kids' feet on the ground, standing and walking on flat grass (walking over a ledge always reads oddly, in the old build too)
  - pictures of a girl and a boy

  `shots-daily` now uses day 20712, which has the bottle and the crab, boat and marshmallow tasks it plays through. The full suite is now 42 tests.
- **Still to do for selling:**
  - **Things only the user can do:** have the privacy policy reviewed, set up a support email, check the name for trademarks, run a PeerServer and set `VITE_PEER_HOST`, apply to a portal or set up licensing, and try it with real children on real iPads and Chromebooks.
  - **Things I can do next:** let online friends see each other at the newer activities, and tidy the ragged shirt hem (a small notch at the back).

## 2026-12-23: a farmyard with hens and a goat (the user chose "More fun things")

- **A hen house**, on the flat grass behind the church. It's a wooden coop on legs with a red roof, a little door and ramp, a window, and a nest box with three straw nests. Round it: a hay bale, a water trough, a grain bucket, an egg basket on a crate, and a sign. A rooster keeps watch from the roof ridge, turning his head and crowing now and then.
  - **Five hens** (white, brown, black) have feather textures. They walk with the real chicken head-bob, peck, scratch with one foot, look about, and walk round the bale, crate, trough and bucket. If a kid runs right at one, she hurries off flapping and clucking. Nothing ever pecks a kid.
  - **Scatter some grain** from the bucket: grain lands in front of the kid, the hens come running, and they peck it all up.
  - **Find the eggs:** each round three eggs are hidden in random spots out of eight: the nest boxes, the hay bale, just under the front of the coop, by the trough, round the back, and so on. Some eggs are brown, some white, some pale blue-green. Each one goes into the basket. All three gives +10 coins and Psalm 91:4 ("He shall cover thee with his feathers, and under his wings shalt thou trust"). The hens lay a new round about 25 seconds later.
  - **A chick hatches:** after a round, an egg in the nest box wobbles and peeps. "Look in the nest box" and it cracks open; a fluffy yellow chick hops out and follows its mother about. Up to three chicks.
  - (One egg spot was first under the middle of the coop, where a kid couldn't reach it. The test caught it, and it moved to the front edge.)
- **A goat pen**, between the zip line and the splash pad: a post-and-rail fence with a wide way in, a hay rack, a big wooden cable spool, a log and a water bucket. A sign says "POPPY 🐐".
  - **Poppy, a kid goat:** white with brown patches, a fur texture, floppy ears, horn buds, a chin tuft, and gold eyes with a goat's sideways pupils. She wanders, nibbles, watches a kid who comes near, and sometimes does a happy bounce with all four feet off the ground.
  - **Give her hay:** she trots to the hay rack and munches, and the hay goes down. **Brush her:** she stands still, wags her tail and tilts her head while the brush strokes along her back. **Play:** she runs to the spool, leaps on top, does a twisty jump, looks round, and hops down.
  - All three gives +10 coins and Psalm 104:18 ("The high hills are a refuge for the wild goats").
- **New sounds:** a hen's "bok-bok-bagawk", a chick's "peep peep", and a goat's wobbly "maa".
- **Daily challenge:** two new things it can ask for: "Find 3 eggs in the hen yard" and "Feed, brush and play with Poppy the goat".
- **Tests:** new `shots-farm`:
  - grain scattered and pecked up
  - three eggs found from wherever they're hidden
  - a chick hatches
  - hay, brush and play, with Poppy up on the spool

  `shots-daily` uses days picked from the new mix. The debug view now includes which way the kid faces. The full suite is now 41 tests.
- **The user asked "is this game ready to be sold?"** I answered: not yet. It's ready to show and get feedback.
  - **Things only the user can do:** have the privacy policy reviewed, set up a support email, check the name for trademarks, choose how to sell, and watch real children play it on real iPads and Chromebooks.
  - **Things I can do in a "Sell-ready polish" round:** run online play on its own server instead of PeerJS's free one, give the characters child-like bodies, let it be installed from the home screen, add a simple-graphics mode for older devices, let online friends see each other at the newer activities, and fix small visual things.

## 2026-12-22: a potter's hut and beehives with honey (the user chose "More fun things")

- **A potter's hut**, on the open grass east of the playground. It is open-sided, with a terracotta tile roof on wooden posts and a wooden floor. Inside: a potter's wheel with a splash tray and stool, a water bucket and sponge, a bag of clay, a brick kiln with a chimney, and a shelf of pots.
  - At the wheel, a kid makes a real pot step by step, and the clay changes shape smoothly between steps on a spinning wheel, with throwing rings round it:
    1. Put a wobbly lump of wet clay on the wheel; centring it stops the wobble.
    2. Open the middle.
    3. Pull up the walls, then pull them up higher.
    4. Shape it.
    5. Glaze it, and it turns shiny.
    6. Fire it in the kiln: the door glows orange and smoke rises from the chimney.
  - The pot comes out and goes on the shelf for everyone to see.
  - Each pot is a different shape (a bowl, a vase, then a mug with a handle) and a different glaze color.
  - The first pot gives +10 coins and Jeremiah 18:6 ("As the clay is in the potter's hand, so are ye in mine hand").
- **Beehives**, on the grass east of the butterfly meadow: two white wooden hives on stands, a smoker, and a honey stand with a sign.
  - **Bees** fly out to the meadow's flowers in a bumbly, wiggly way, hover at each flower a moment, and fly home. They softly hum when a kid is near. Nothing ever stings.
  - **Being a beekeeper:**
    1. Puff the smoker: smoke drifts to the hive and the bees go calm and slow, with fewer flying.
    2. Lift out a honey frame: the lid tips off and a frame of honeycomb (golden cells, some capped with wax, a drip of honey) rises up.
    3. Pour the honey into a jar: the frame goes back, and a jar on the stand fills with golden honey and gets a lid with a red-checked cloth.
  - The first jar gives +10 coins and Psalm 119:103 ("sweeter than honey to my mouth").
- **Daily challenge:** two new things it can ask for: "Make a pot on the potter's wheel" and "Collect a jar of honey from the beehive".
- **Daily surprise:** now takes turns (a bottle one day, the golden butterfly the next). By chance it could have been the same one up to seven days running.
- **Fixed: the challenge message no longer covers other messages.** "Today's challenge…" popped up a few seconds after arriving, and could cover a message a kid was reading (the daily test caught it covering the bottle's note). It now waits for a quiet moment.
- **Tests:** new `shots-craft`:
  - two pots all the way through, each a different shape and color
  - bees out at the flowers
  - smoke, frame, a jar of honey

  `shots-daily` now uses days picked from the new mix. The full suite is now 40 tests.
- **Noticed, not fixed yet:** from behind and very close, a little skin can show between a kid's top and trousers, at the back of the waist.

## 2026-12-15: daily surprises: a new challenge and a surprise every day, made up by the game itself (the user asked if the game can create fun things on the fly, then chose this)

- **How it works:** every day the game mixes something new from the island's own activities, on this device.
  - It is all made from the date: nothing is downloaded, nothing is sent anywhere, there's no AI or free text, and all the words are written ahead of time.
  - The whole day keeps the same mix, so two children on two devices get the same one and can help each other. Tomorrow brings a new one.
  - Progress is kept on this device for the day.
- **Today's challenge:** three different things to do on Adventure Island, each with its own numbers. The pool:
  - skip a stone 3–6 times in one throw
  - eat 1–3 golden marshmallows
  - catch an orange, blue or yellow butterfly
  - find the crab, starfish or sea snail in the rock pool
  - sail a paper boat to the flag
  - pour lemonade for 1–3 friends
  - play fetch 2–4 times
  - hop all the way up the hopscotch
  - make a crab scuttle sideways
  - score 1–2 goals

  The two rock-pool tasks never come on the same day.
  - Each task done gives a cheer, green sparkles and +5 coins. The message waits a moment so the activity's own message can be read first.
  - All three done gives +25 more coins, fireworks, a **Daily Star** and Psalm 118:24 ("This is the day which the LORD hath made"). Daily Stars add up over time on this device.
- **The 📅 pill** in the top bar (next to the castle's) shows 0/3 to 3/3 and turns gold when done. Tapping it opens a card with the three tasks (ticked off, with counts like 1 / 2), today's surprise and the Daily Stars.
  - A message about the day's challenge appears once a day, a few seconds after arriving on the island.
- **Today's surprise:** one special thing each day.
  - **A golden butterfly** visiting the butterfly meadow. It's shiny and a little bigger. Catch it gently and it sparkles in your hands, then flutters off to visit another garden: +15 coins.
  - **A message in a bottle** washed up on one of five beaches. It's a green glass bottle with a cork and a rolled note, rocking in the wet sand at the water's edge.
    - Open it for a kind note "from a friend across the sea" (six notes, written ahead of time, no names) with a KJV verse: +15 coins.
    - The game finds the water's edge itself, so the bottle is always on dry sand right by the sea.
- **Tests:** new `shots-daily`. It picks two set days with `?day=N` (a test-only switch), then:
  - checks the pill and the card
  - checks every beach has a bottle spot
  - opens the bottle
  - finishes a challenge (a crab, a boat, two golden marshmallows)
  - checks it's kept on coming back the same day and is new the next day
  - catches a golden butterfly on another day

  The full suite is now 39 tests.

## 2026-12-14 (later): a butterfly meadow, paper boats on the duck pond, and fireflies at dusk (the user chose "More fun things")

- **A butterfly meadow** on the open grass west of the maze, running up the foot of Lookout Hill. Seventy wildflowers in six colors, each on its own patch of ground so none sink into the slope.
  - **Six butterflies:** two orange (monarch-like, with black veins and white dots), two blue and two yellow. They flutter from flower to flower, bobbing and wandering like real ones, and rest a few seconds with their wings slowly opening and closing.
  - **Catching:** a resting butterfly can be caught gently into a glass jar on a tree stump, one of each color. A second of a color you already have won't go in, and it flutters off ("Look for a different color!").
  - **Letting go:** with all three colors in the jar, open it and let them go. They spiral up out of the jar and back to the flowers. The first time gives +10 coins and 2 Corinthians 5:17 ("he is a new creature… all things are become new").
  - **Life cycle:** a milkweed plant has a striped caterpillar inching along a leaf and a green chrysalis with gold dots hanging under it. A sign says "egg → caterpillar → chrysalis → 🦋".
- **Paper boats on the duck pond:**
  - E at the little table by the pond folds a paper boat, which goes on the water. E near the boat blows it away from you (it turns to face where it's going, bobs, rocks and bumps off the stone edge), across to a red flag on a cork float.
  - Paper gets soggy: over a minute it greys and then slowly sinks ("Glub… fold another one").
  - The first boat to reach the flag gives +10 coins and Matthew 8:27 ("even the winds and the sea obey him").
  - Blowing the boat wins over climbing on a donkey grazing by the pond, so E does what the button says.
- **Fireflies** blink over the butterfly meadow, the duck pond and the campfire on golden evenings (the island's dusk). They drift low over the grass, glowing on and then off for a while. There are none in the daytime.
- **The user asked whether the game can create fun things on the fly.**
  - **Answer:** not yet; every activity is built by hand.
  - **A child-safe way to do it:** the game mixes its own pieces into new surprises (a new challenge each day, random events), all on the device. No AI chat and nothing sent over the internet, so the safety rules hold. Offered as a next step.
- **Tests:** new `shots-meadow`:
  - catch one of each color
  - a duplicate color won't go in (when the butterflies give the chance)
  - let them go
  - fold a boat and blow it to the flag
  - fireflies at dusk but not by day

  The full suite is now 38 tests.

## 2026-12-14: a rock pool with crabs, a campfire for toasting marshmallows, and more real-looking people (the user asked for "More fun things" and "make characters and things look more real")

- **A rock pool**, further down the east beach by the water. A ring of lumpy, real-looking rocks, wet and green with weed where the water touches them, round a shallow pool. Light dances on its sandy, pebbly bottom and seaweed sways in it.
  - **Three flat rocks** in the pool can be lifted ("Peek under the rock"). Under them are a little crab waving its claws, a starfish and a sea snail with a swirly shell. They are in a different order every visit.
  - Finding all three gives +10 coins and Genesis 1:21 ("every living creature that moveth, which the waters brought forth").
  - **Crabs on the sand** round the pool scuttle about sideways, like real crabs. If a kid runs at one, it dashes off sideways (tick-tick), digs into the sand to hide, and comes out again once the kid has gone.
- **A campfire**, on the beach a little north of the pool. It has a stone ring, crossed logs charred at the ends, glowing coals, and flickering flames that cast a warm, wavering light on the sand. Sparks and smoke rise from it and logs pop now and then. Three log benches you can sit on, a tin of marshmallows and a bucket of toasting sticks.
  - **Toast a marshmallow:** the kid holds it out on a stick over the flames. It puffs up and goes from white to golden ("Golden brown! Eat it now!"), then to brown. Left too long it **catches fire**, and the kid must blow it out, and then it's black and crunchy.
  - Eating three golden ones gives +10 coins and Psalm 34:8 ("O taste and see that the LORD is good").
  - Pets keep out of the fire.
- **People look more real:**
  - **Clothes hang like cloth.** Clothes used to be the body's own shape pushed out a little, so every muscle showed through, like paint. Now they are smoothed so they drape over the body, and the zig-zag hems and cuffs are straightened. Straightening only ever lengthens a hem, so nothing underneath shows.
  - Clothes now have a fine woven texture (you can see the threads up close) and a soft velvety sheen at the edges, like real cotton.
  - Trousers and shorts now have a leather belt with a little brass buckle.
  - **Skin** has a soft, warm glow at the edges (like light through real skin), not a plastic shine.
  - **Hair** keeps its strands. The hairstyles' own strand pictures used to be thrown away to change the color. Now they are turned grey and tinted, so hair has strands and shine in any color.
  - Villagers' clothes and skin get the same cloth and skin.
- **Tests:** new `shots-shore`:
  - lift all three rocks
  - a crab runs and digs in
  - a marshmallow left too long catches fire, is blown out and is burnt
  - three golden ones
  - a close-up of a kid

  The full suite is now 37 tests.

## 2026-12-13: skipping stones and a lemonade stand on the east beach

- **Skipping stones.** A pile of flat pebbles by the water on the wide east beach, with a SKIP A STONE sign.
  - E skips a stone out to sea. It hops across the water, each hop shorter than the last with a little wobble, like a real stone. Each touch makes a plip, a splash and a spreading ring of ripples, and at the end it sinks with a plop.
  - It stops early if the next hop would land on sand.
  - Children get better with practice: the first throws skip 2–4 times, and by the fourth they reach 5 or more.
  - The first 5-skip throw gives +10 coins and Micah 7:19 ("Thou wilt cast all their sins into the depths of the sea"), a good fit for a stone sinking.
  - The ripples are drawn after the sea, so the water doesn't hide them.
- **A lemonade stand**, a little way up the same beach: a yellow-and-white striped counter and awning, a glass jug, a bowl of lemons, cups and a squeezer. The sign says "free for friends!".
  - From behind the counter, E squeezes a lemon (a third of a jug each), and the jug visibly fills.
  - **Thirsty children** (Pip, Rosie and Tobi, made-up names) walk up the beach one at a time while a kid is near. Each waits at the counter, takes a pink cup with a straw ("Thank you! Yummy!"), and wanders off toward the village sipping it.
  - Three served gives +10 coins and Matthew 10:42 (a cup of cold water to one of these little ones).
  - The children leave inland: their first way out went through the shallows.
  - They are only made when a kid first comes near, so they get the proper human models, and they don't walk about when nobody's there.
- **Tests:** new `shots-beach` (skip until 5, squeeze, serve three). The full suite is now 36 tests.

## 2026-12-09: fetch with your pet, a hopscotch, and footprints in the sand (the user asked for "more fun and make things more real")

- **Fetch, by the start beach (east of the hopscotch).** A little red kennel named BISCUIT, a water bowl, a basket of sticks and a FETCH! sign.
  - By the basket, E throws a stick about 7 m the way the kid faces. If they face the kennel, it goes the other way. It is pulled in until it lands on dry, open ground: not in the sea, not in a wall, and not under a parked helicopter or car.
  - The kid's own pet runs after it, picks it up in its mouth (woof!), trots back and **drops it at the kid's feet**. The kid can pick that stick up and throw it again anywhere, like a real game of fetch.
  - Kids with no pet play with **Biscuit**, the kennel puppy, who goes home to sit at his door afterwards.
  - Three fetches gives +10 coins and Proverbs 12:10 ("A righteous man regardeth the life of his beast").
  - Throwing the dropped stick wins over climbing into a ride parked nearby, so E does what the button says.
- **Hopscotch, on paving stones by the start.** Chalk squares 1 to 10 (4–5 and 7–8 side by side). Each square in order chimes a note higher and lights up. Skipping ahead doesn't count, and walking off for a moment starts again from 1.
  - Reaching 10 makes the squares sparkle. The first time gives +10 coins and Psalm 18:29 ("By my God have I leaped over a wall").
  - The paving sits on the highest sand under it, so it never sinks where the beach slopes.
- **More real: footprints.** Walking on sand leaves shoe prints, left then right, and dogs leave little paw prints. They fade away after about 14 seconds, like sand smoothing over. All the prints are one mesh, so they cost one draw.
- **Moved:** the helicopter's parking spot moved 1.5 m east and 1 m south, so it isn't on top of the kennel.
- **Tests:** new `shots-fetch` (3 fetches, the dropped stick, Biscuit going home, footprints, hopscotch in order, skip and restart). The full suite is now 35 tests.

## 2026-12-07 (later still): you can walk into Sunny Castle again; sound checked (the user asked)

- **Fixed: the castle gate was blocked.** The user reported they couldn't get into the castle.
  - The low wall along the top of the front wall (the parapet that stops kids falling off the walkway) was stored as a solid block from the ground up to 5.9 m. It ran right across the open gate, so kids walking in stopped dead in the gateway.
  - It had been like this since the castle was first built. The castle tests had always put kids straight into the courtyard, so none of them walked in through the gate.
  - **The fix:** solid blocks can now have an underside. The parapets only block kids up on the walkway, and anyone below walks on under (through the gate). The camera's "don't look through walls" check knows about it too.
  - The gate is open in every season, and the parapet over the gate still stops a kid walking off the top of the wall.
  - Sunny Castle is the game's only castle. Bethlehem's town gate was checked and was already fine.
  - **New test, shots-castle-gate:**
    - walks a kid in from the meadow through the gate into the courtyard (normal days and Christmas)
    - checks the walkway over the gate still holds them in
- **Sound checked (the user asked):** the new check-sound test taps to start, then listens to what actually reaches the speakers. It passes in Chrome and in WebKit (the Safari engine iPads use), and it checks that:
  - sound switches on with the first tap and isn't muted to begin with
  - the island's music loads and plays
  - jumping, kicking the ball and the skittles, the carousel's music box and the paint pad all make sounds
  - mute makes it silent, and unmute brings sound back and is remembered
  - **Not checked:** a real iPad's speaker, or the iPad's silent switch (on iPhones and iPads that switch can silence web sound).

## 2026-12-07 (later): an art corner and an apple orchard (the user chose "More fun things")

- **Art corner:** on the open grass east of the playground on Adventure Island. It has a wooden easel with a big canvas, a little table with paint pots, a jar of brushes and a palette, and an "ART CORNER" sign.
  - E ("Paint a picture") opens a painting pad, and the game waits while the kid paints.
    - A big white canvas to draw on with a finger or the mouse.
    - Ten colours as big round blobs, plus a rainbow brush that changes colour as you paint.
    - Three brush sizes, and a sponge to start again.
  - "✔ Done" (or Escape) hangs the picture on the easel in the world.
    - The first picture gives +10 coins and Genesis 1:31, "God saw all that he had made, and it was very good."
    - Nearby villagers cheer.
  - **Child safety:**
    - The picture is kept on this device only (browser storage), so it's still on the easel next visit.
    - Nothing is uploaded, and there's no saving or sharing from the pad.
    - Online friends don't see each other's pictures, which also means nobody can paint something unkind for others to see.
  - **Moved once:** its first spot was right by Shepherd Sam and his lamb pen, where E would have offered painting instead of his quest.
- **Apple orchard:** three apple trees in Pine Island's north meadow, each with five shiny red apples peeping out of the leaves, plus a wooden cart with red wheels and an "APPLES 🍎 fill the cart!" sign.
  - E at a tree ("Shake the apple tree"): the leaves shake and three apples drop and bounce onto the grass.
  - Walking over the apples picks them up. At the cart, E tips them in, and they pile up in it.
  - Six in the cart gives +10 coins and Galatians 5:22, "The fruit of the Spirit is love, joy, peace, patience, kindness, goodness…" (the first time).
  - The trees grow a new apple every 15 seconds, so there's always more to shake.
  - **Placed clear of the old well** that the Pebble quest cranks, and of the Christmas snow. The first layout put a tree right on the well. A pushable crate moved out of the way too.
- **Not done:**
  - Online friends don't see each other's apples or pictures.
  - Not tried on a real iPad (the painting pad is laid out for small screens too, but that's only checked in a desktop browser).
- **Tests:** shots-art checks that:
  - the pad opens and pauses the game, dragging paints (a real picture drawn with the mouse), and Done returns to play with +10 coins and keeps the picture
  - shaking two trees drops three apples each, walking over picks all six up, and the cart takes them for +10 coins
  - Pictures: 99-art-*.png.

## 2026-12-07: a football goal and a skittles alley (the user chose "More fun things")

- **Where:** on the open meadow just north of where kids start on Adventure Island, between the mansion, the balloon and the playground, so they're found straight away.
- **Football goal:** a white goal with a net, a painted goal box and a penalty spot, with a red beach ball waiting on the spot.
  - Run into the ball, or stand by it and press E ("Kick the ball"), and it rolls toward the net. When it goes in, the net billows, confetti flies and nearby villagers cheer.
  - The first goal gives +10 coins and 1 Corinthians 9:24, "Run in such a way as to get the prize". After that it just counts the goals.
  - The ball rolls itself back to the spot after each goal.
- **Skittles alley:** a wooden lane with blue bumpers, a padded backstop and six red-striped skittles in a triangle, with a blue ball at the far end behind a white line and arrows.
  - Kick or run into the ball and it rolls down the lane. Skittles it hits fall over, and falling skittles knock over the ones they land on, with a new wooden "clatter" sound made in code.
  - All six down gives +10 coins and Joshua 1:9, "Be strong and courageous… the Lord your God will be with you" (the first time). Fewer says how many fell.
  - A few seconds after the last one falls they stand back up and the ball comes back.
  - Walking into the skittles knocks them over too (kids will), but then there's no prize.
- **Aiming help for little ones:** if a kid kicks roughly toward the goal or the skittles (within about 40°), the ball goes straight at them at a good speed. Small children's aim on a touch screen is rough, and missing every time isn't fun. Kicks pointing elsewhere go where they're kicked.
- **The other beach balls are unchanged.** They don't offer "Kick the ball", so E still means the bike or scooter next to them.
- **Tidying:** no trees on the pitch or the lane (a pine grew inside the goal box), and a cupcake on the lane's edge moved 1.4 m.
- **Not done:**
  - Online friends each have their own balls and skittles (balls were never shared online).
  - Not tried on a real iPad.
- **Tests:** shots-sports checks that:
  - E kicks the ball into the goal (+10 coins), it comes back, and running into it is aimed too
  - a rolled ball knocks all six skittles over (+10 coins), and they stand back up with the ball back
  - walking through them gives no prize, and ordinary beach balls don't offer a kick
  - Pictures: 99-sport-*.png.

## 2026-12-01 (later): a carousel, and a snowman to build at Christmas (the user chose "More fun things")

- **Carousel:** on Pine Island's south meadow, by the rocket, where the grass meets the beach.
  - It has six painted horses in different colours, each with a saddle, mane, tail and prancing legs. They sit on brass poles under a red-and-white striped canopy, with a scalloped gold edge, 24 light bulbs, coloured mirror panels on the middle column and a flag on top.
  - From the step, E (or the 🎠 button) puts the kid on the nearest free horse. It gathers speed gently and the horses rise and fall as it turns. The bulbs twinkle and a music box plays "Twinkle, Twinkle, Little Star", a French folk tune that's long out of copyright and fits the game's name.
  - Going round twice gives +10 coins and Philippians 2:15, "…you shine like stars in the world" (the verse the game is named after). This happens once per visit to the island.
  - A push of the stick hops the kid off the edge, like the roundabout and seesaw. With nobody on, it slows to a stop.
  - **Ride camera:** the usual camera sat above the canopy and couldn't see the kid. While riding, the camera now watches from just outside, under the canopy's edge.
  - Two friends can ride different horses.
- **Snowy corner (Christmas only, 1 December to 6 January):** a round patch of snow in Pine Island's north meadow, with soft drifts, three snow-capped little pines and snowflakes falling just over it (like a snow globe). A sign says "SNOW DAY ❄ build a snowman".
  - E four times: roll a big snowball, a middle one, then his head (each pops into place with a squash). Then give him a top hat, a red scarf, coal eyes and buttons, a carrot nose and twig arms.
  - The finished snowman waves, villagers cheer, and it gives +10 coins and Isaiah 1:18, "Though your sins are like scarlet, they shall be as white as snow."
  - Outside Christmas the corner simply isn't there. `?season=christmas` shows it any time.
- **Tidying up:**
  - Grass tufts, rocks and flowers no longer poke up inside the maze paths, the splash pad, the snow, the carousel or the bandstand. This fixes the maze-path grass noted last time.
  - A slime's patrol on Pine Island crossed the carousel's edge, so its path moved a little north.
  - A pushable crate sat half inside the snow patch, so it moved east.
- **Not done:**
  - Online friends don't see each other on the carousel or each other's snowman.
  - Not tried on a real iPad.
- **Tests:** shots-carousel checks that:
  - the kid can climb on, stays on their horse as it turns, and bobs up and down
  - twice round gives +10 coins, the stick hops them off outside the floor, and it slows down after
  - the snowman builds in four steps in order, gives +10 coins, isn't offered again and is solid
  - there's no snow with `?season=none`
  - Pictures: 99-fair-*.png.

## 2026-12-01: a treehouse and a bandstand on Pine Island (the user chose "More fun things")

- **Where:** both are in Pine Island's meadow, the big woodsy island to the north-west, joined by a causeway. The main island is now full, and its west meadow holds the bushes for the "find Snowy" quest.
- **Treehouse:** a big old oak with a hut 3 m up.
  - The hut has half walls with window gaps, a leafy roof and a yellow flag. Nine easy steps with rope hand rails climb up the south side.
  - From the hut, a rope bridge with plank steps and sagging hand ropes crosses 4 m to a lookout in a second oak. It dips 0.28 m in the middle, and the planks sway a touch (only in looks: the planks you stand on stay put).
  - The lookout has a brass telescope and a gap in its rail for a shiny fireman's pole. E grabs the pole and the kid slides down, faster and faster, landing on a green mat.
  - The first climb into the hut says what to try next.
  - **The leaves are high up on purpose** (from about 5.5 m), so the camera behind a kid on the decks isn't stuck inside them.
  - There's no getting off the pole halfway, like the slide and zip line.
- **Bandstand:** a white gazebo with a red roof, bunting and an open front. Inside are a rainbow xylophone, two red drums and a rack of five golden hand-bells.
  - E plays a little tune on each: the bars dip and glow, the bells swing and the drum skins bounce, while the kid's hand taps along.
    - Xylophone: the opening of "Jesus Loves Me" (William Bradbury, 1862).
    - Hand-bells: the falling first line of "Joy to the World" (arranged by Lowell Mason, 1839), which fits December.
    - Drums: a marching beat.
    - Both tunes are long out of copyright.
  - The first tune makes nearby villagers dance. Playing all three makes "a band": +10 coins, confetti and Psalm 150:3-4.
  - New sounds made in code: a wooden xylophone tap, a bright hand-bell and a soft drum thump.
  - Standing by two instruments at once plays the nearest one.
- **Things moved:**
  - The zip line moved another 2 m south, so two of Snowy's quest bushes are no longer under its steps or right by its tower. The duck pond moved over a little to match.
  - The bandstand was first planned for the main island. One spot had the parked jet's wing over its floor, and the next had a quest bush by the xylophone, hence Pine Island.
- **A December bug fixed:** Christmas dressing switched on today (1 December), and the castle's Christmas tree is right by its bell. Standing at the bell, E offered "Light the tree" instead of ringing it.
  - The tree's E spot moved to the far side of the tree from the bell.
  - Wherever both are in reach, E now picks whichever is nearer.
  - The dragon test's bell check caught it.
- **Not done:**
  - Online friends don't see each other on the pole or hear each other's tunes.
  - Not tried on a real iPad.
- **Tests:** shots-treehouse checks that:
  - the steps climb evenly, the hut and lookout hold a kid, and the bridge dips in the middle
  - E at the pole slides the kid down to its foot
  - each instrument is offered by name, its tune starts, and all three gives +10 coins
  - Pictures: 99-tree-*.png.

## 2026-11-25 (later): a hedge maze and a duck pond (the user chose "More fun things" again)

- **Hedge maze:** a leafy hedge maze stands in the open middle of Adventure Island, south of the village church.
  - It's 5×5 with wide gravel paths, one way in, and flower pots and a "MAZE · find the bell 🔔" sign at the way in.
  - The winding path to the middle crosses 19 squares of the maze. Reaching the middle rings a golden bell under a white arch, with confetti, +15 coins and Proverbs 3:5-6 ("he will make your paths straight"). It rings once per visit to the island.
  - **The hedges are low (1.1 m) on purpose:** a small child can just peep over and the camera can see in, so nobody gets lost or scared. An invisible fence above them stops kids hopping over to cheat.
  - **Same maze every time:** it's built from a fixed seed, chosen so the path properly winds (the first try gave a straight run to the middle).
  - **Why 5×5, not 7×7:** that's what fits between Lookout Hill and the church house. Wide paths also suit little ones and the camera.
- **Duck pond:** a round pond with a stone edge, lily pads with pink flowers, and reeds and bulrushes, east of the zip line's landing.
  - Mother Duck (white, with a green head) leads two yellow ducklings round in a line.
  - At the edge, E ("Feed the ducks") throws crumbs onto the water. All three paddle over quacking and dabble for the crumbs, then go back to their circle.
  - The first feed shows Matthew 6:26, "Look at the birds of the air… your heavenly Father feeds them".
  - There's a new "quack" sound, made in code.
  - **No wall round the pond:** the stone edge is low and kids can paddle in the shallow water. Nobody gets stuck, and it's what kids do.
- **Things moved to make room:**
  - The zip line moved 2 m south to clear the maze's way in.
  - The pond moved off the donkeys' grazing patch, after a donkey walked into the middle of it.
  - Chief Blaze now stands just outside the maze instead of in it.
  - The church bicycle moved to the maze's corner by the zip line. Its first new spot was on the church's photo-spot footprints, where E offered the bike instead of the photo; the tests caught that.
  - One test sometimes failed by chance when a horse wandered next to the cow it pats. It now picks a cow with no horse close by.
  - A check confirmed no stars, food, quest spots or rides are left inside the maze or pond.
- **Not done:**
  - Villagers and animals don't know about the hedges, so one could still wander through.
  - A few grass tufts grow on the maze paths.
  - Not tried on a real iPad.
- **Tests:** shots-maze checks that:
  - every step of the way to the bell is open, the path winds through at least 7 squares, and hedges block the straight line
  - the bell doesn't ring early, and reaching the middle gives +15 coins
  - at the pond, E feeds the ducks and all three paddle within 1 m of the crumbs
  - Pictures: 99-maze-*.png.
- **Debug:** `__gameDebug().solidAt(x, z)` reports any wall or building at a spot, for placing new things.

## 2026-11-25: a zip line and a splash pad on Adventure Island (the user chose "More fun things")

- **Zip line:** a wooden lookout tower with a red roof and a blue flag stands by Lookout Hill.
  - 14 easy steps climb up the back, with hand rails; no jumping needed.
  - On the deck, E (or the 🧗 button) grabs the T-handle. The kid hangs below the trolley, hand on the handle, and whizzes about 26 m east across the meadow at up to 8 m/s, slowing gently near the end.
  - They let go at the red bumper and drop onto a soft green mat. The trolley then rolls itself back up the cable, so it's ready in about 4 s.
  - The first ride says Isaiah 40:31, "They will soar on wings like eagles".
- **Splash pad:** a round blue pad on the open meadow between the balloon and the zip line.
  - Eight jets in a ring take turns shooting up, chasing round, and a big middle fountain pulses every few seconds. Drops spray off the top of each.
  - Running into a jet splashes the kid, with a splash sound and a burst of droplets. The first splash says Isaiah 12:3.
  - A big red mushroom button at the edge (E, with a pat) sends every jet up high together for 4 seconds, with John 4:14.
- **Decided:**
  - **No getting off halfway down the zip line:** like the slides, it always finishes the ride, so nobody drops from 4 m.
  - **One rider at a time:** the next kid waits for the trolley to come back.
  - **The splash pad isn't real water:** kids don't get "wet" or slowed down. It's just the fun of running through the jets.
  - **Placement:** the splash pad was first by the playground, but it was squeezed against a house, so it moved to the open meadow.
- **Not done:**
  - Online friends don't see each other on the zip line yet.
  - A few meadow plants poke through the splash pad's edge.
  - Not tried on a real iPad.
- **Tests:** shots-zipline checks that:
  - the steps climb evenly to the deck, a kid can stand there, and E grabs the handle
  - the ride only moves forward, and the kid hangs clear of the ground all the way and lands on the mat
  - the trolley stays down, then rolls back and is ready again
  - standing in the middle fountain splashes the kid, the jets shoot water, and the button sends all nine up high
  - Pictures: 99-zip-*.png.

## 2026-11-24: the playground can be played on, and bubbles (the user chose "More fun things")

- **Why the playground:** Adventure Island's playground, near where the game starts, used to be scenery: its swings, roundabout and seesaw moved by themselves. Real kids go straight for a playground, so every piece can now be played on.
- **Swings:** E (or the 😄 button) sits on a swing, which goes higher and higher like the castle's rope swing. Pushing the stick or a move key hops off. Empty swings now only stir in the breeze instead of swinging by themselves, which looked spooky.
- **Slide:** climb the steps, and E on the top deck whooshes down the chute onto the soft mat, landing on your feet.
- **Roundabout:** E holds the nearest handle. It speeds up gently to a calm top speed and the kid's hand grips the handle. After three turns it says Psalm 136:1. A push hops off over the edge, with a small stagger outward. When empty it slows to a stop instead of spinning by itself.
- **Seesaw:** a teddy bear with a red bow now sits on the far end, so one child can seesaw alone. Each bump at the bottom goes "boing" with a puff of dust, and after a few it says Proverbs 17:17, "A friend loves at all times". When empty it rests on the kid's end, ready to climb on.
- **Bubbles:** a pink tub of bubble mixture with a wand sits on the playground bench. E blows a stream of ten rainbow bubbles, which wobble, drift up on the breeze and pop when a kid runs or jumps into them, for +2 points each. Popping ten says Philippians 4:4 ("Rejoice in the Lord always"). Bubbles nobody catches pop by themselves after 9–14 s.
- **Decided:**
  - No castle stickers here: the 20-sticker book belongs to Sunny Castle. The castle's sparkle guide still points only at the castle's own swing and slide.
  - A playground tip shows at most once every 20 s, so a kid going round and round isn't nagged.
  - Speeds stay gentle: the roundabout tops out at about a quarter turn a second.
  - Two local kids can use the two swings at once. The seesaw takes one kid, with Teddy on the other end.
- **Not done:** online friends don't see each other on the playground rides or see each other's bubbles yet, and none of it has been tried on a real iPad.
- **Tests:** shots-playground checks that the playground has all its pieces, and that:
  - the swing swings the kid more than 1 m and they can hop off
  - the slide takes them from the deck to the bottom, landing on their feet
  - the roundabout spins up, a lap is counted, the kid stays on the disc and steps off the edge
  - the seesaw lifts the kid more than 0.6 m and counts bumps
  - the tub blows at least 8 bubbles, and walking into one pops it
  - Pictures: 99-play-*.png.

## 2026-11-23 (night): the game is now called "Shine Like Stars" (the user asked for "a catchy Christian name for the app")

- **The name:** "Shine Like Stars", from Philippians 2:15 (God's children "shine like stars in the world"). It fits the game itself: children already collect stars, and they're the ones meant to shine. It's short, easy for a 5-year-old to say, and it reads as Christian to parents without being preachy.
  - **Checked:** a web search found no kids' app with this exact name. The nearest are "SHINE - Journey of Light" and "Shining Stars", which have different names and are different kinds of app.
- **Where it shows:**
  - the browser tab: "Shine Like Stars · A Bible Adventure for Kids"
  - the title screen, with a small line under it: ✨ "Shine like stars in the world" · Philippians 2:15
  - photo postcards, certificates, the parents page, the privacy page, README and MONETIZATION
- **Added:** a description for search results and the name used when saved to a phone's home screen.
- **Kept:** the web address (…/sunny-star-adventure/), so every link already shared still works. "Sunny Castle" and other place names inside the game stay too.

## 2026-11-23 (night): kite flying on the beach (more fun things for kids)

- **What's there:** a kite stall on the east beach of Adventure Island, with a striped awning and four diamond kites with bow tails hanging along the front.
- **Flying:**
  - E takes a kite. It flies on a string from the kid's raised right hand, out on the sea breeze over the island.
  - Running makes it climb higher (from about 3.8 m to about 6.7 m above the kid), and it swoops gently from side to side.
  - A jump makes it do a loop-the-loop. The kid's head looks up at it.
  - E at the stall gives it back.
- **Decided:**
  - **Wind:** the breeze blows inland from the sea, so the kite flies out in front of a kid on the beach, where the camera can see it. If it flew behind the kid, it would be behind the camera and kids would never see their kite.
  - **Height:** it stays below about 40° up. Real kites go higher, but then it would leave the top of the screen.
  - **Going back by itself:** the kite returns to the stall if the kid gets in a car, boat or ride, or wanders more than 75 m away, so nobody is stuck holding a string that trails through the sky.
  - **Online friends:** they don't see each other's kites yet.
  - **Verse:** John 3:8, "The wind blows wherever it pleases".
- **Tests:** shots-kites checks that:
  - the stall offers a kite and E takes one
  - it flies above the kid even when they stand still, and running makes it climb
  - jumping keeps it flying
  - E gives it back
  - Pictures: 99-kites-*.png.

## 2026-11-23 (night): a hot-air balloon ride on Adventure Island (the user asked for "more fun things for kids")

- **What's there:** a striped hot-air balloon waits on the meadow just north of where the game starts.
  - Twelve rainbow panels with a band of stars round the middle, a woven wicker basket, ropes, and a burner with a flickering flame.
  - Sandbags sit on a launch mat. While waiting it sways at its ropes and puffs the burner now and then.
- **The ride:** E (or the 🎈 button) climbs into the basket, and the burner roars.
  - It rises slowly to about 20–28 m and drifts in a big quiet loop over the whole island: the farm, the lighthouse, the woods and the castle.
  - It turns slowly as real balloons do, the burner bursts now and then, and it sinks gently back onto its field.
  - The kid climbs out beside it. E on the way up means "let's go down": it floats home faster.
  - Landing says: "What a view! 'The heavens declare the glory of God.' (Psalm 19:1)".
- **Decided:**
  - The kid stands in the basket (not seated) so they can look over the side.
  - It's slow (about 4 m/s) on purpose. It's the calm ride, next to the fast dragon.
  - No sticker for it, because the 20-sticker book belongs to Sunny Castle.
  - Mayor Maple now mentions it.
- **Sound:** a new "burner" sound, a soft roar of gas and flame, made in code like the others.
- **Tests:** shots-balloon checks that:
  - it waits on its field and E climbs in
  - it rises over 18 m with the kid staying in the basket
  - E brings it down onto the field, and the kid climbs out beside it
  - you can go up again
  - Pictures: 99-balloon-*.png.

## 2026-11-23 (night): eating and patting look real (the user chose "More real movement")

- **Eating:** when a kid eats a snack or the warm bread, the right hand comes up just under the chin for two bites, then goes back down. The head stops looking around while they eat.
  - **Decided:** the gesture plays while the kid keeps running, so eating a snack never stops play.
- **Patting:** "Pat the cow / sheep / puppy", "Pat the peacock" and building the sandcastle now reach out and give three soft pats, a hand's height up and down, instead of a single reach.
  - **Decided:** the hand never goes lower than knee height, so patting a small animal looks like a crouching pat rather than an arm stretched through the ground.
- **Grown-ups:** the grown-up body (used by the villagers) can now do the landing knee bend and the reach, eat and pat gestures too, using its own bones. Players are always kids today, so this is ready for when villagers jump or use things, rather than something you'll see straight away.
- **Tests:** the movement test now also checks that eating brings the hand up to the mouth and that E next to a cow pats it. It takes pictures of both (99-moves-eating.png, 99-moves-patting.png).

## 2026-11-23 (later): kids move more like real children (the user asked: "make everything they do more real")

- **Landing:** knees bend to soak it up. A small hop barely dips; a big jump or drop crouches right down, tips forward a little, then stands back up in about a third of a second.
  - **Decided:** the crouch is only in the legs and body. Steering isn't slowed, because a pause after every landing would frustrate young players.
- **Sand:** a soft puff of sand rises round the feet on landing, bigger after a big drop.
- **Running on sand:** each step kicks up a little puff, drifting back from the way the kid runs, one foot then the other. None on grass, floors or stone; wading still splashes.
  - **Decided:** the puffs are ordinary see-through dust, not the glowing sparkles used for magic and coins, so they read as real sand.
- **Using things:** pressing E (a photo spot, the oven, a scroll, the fireworks…) makes the kid reach out with their right hand toward it, hold a moment, then bring the arm back. Their head turns to look at it too.
- Grown-up player characters use a simpler body and don't do these yet.
- New test `shots-real-moves`: checks that landing bends the knees and stands back up, that sand puffs out on a landing and when running on sand, that there are none on grass, and that the hand reaches out to use something.

## 2026-11-23: fixes from a code review of the realism work

- **The lighthouse star was hidden inside the new red dome.** It now floats on the gallery, beside the lantern room.
- **Kids could stand inside the lantern room.** The lantern is now solid. A kid landing near it is nudged out onto the gallery, and the very top of the dome is a little perch.
- **The cargo helicopter flew through the dome.** The Sky cargo drop over the lighthouse is now above the dome.
- **The lighthouse is round, but its collision was square.** It now uses a smaller box inside the round wall, so there's no invisible wall at the corners. The stone footing is tighter.
- **The lighthouse door and windows floated off the curved wall.** They're now bent onto the curve and sit flush.
- **The lighthouse beam only checked the time when the island loaded.** It now checks every couple of seconds, so it comes on at 5:30 pm even mid-game.
- **Front windows flickered against the door frame on narrow houses.** They're now sized to fit between the door frame and the corner, and sit just above the flower box.
- **Animals:** smoothing now keeps sharp features (eyes, hooves, ear rims) crisp and only rounds gentle curves.
- **Palm trees:** they share one set of pieces, and level changes no longer throw those away and rebuild them (less stutter on iPads).
- **Tidy-up:** removed an unused window material.
- **Tests:** the nature picture test now checks that the lighthouse star is reachable, and that a kid on top lands on the gallery or the dome, never inside the lantern.

## 2026-11-20 (later): a real lighthouse

- The lighthouse was a square grey brick block. It's now a real one:
  - a round tower that narrows as it rises, painted in red and white bands, on a stone footing
  - a blue arched door and small arched windows climbing round it
  - a railed iron gallery at the top, where kids still land after the spring
  - a glass lantern room with a glowing lamp, a red dome and a ball on top
- **Decided:** the lamp turns all the time, but its sweeping beam only shows in the golden evening, as with a real lighthouse. It fades out softly along its length.
- The tower's size, the spring to the top and Keeper Kai's quest are unchanged.
- The lighthouse postcard now aims higher, so the lantern is in the picture.

## 2026-11-20: real windows, a proper village church, real harvest dressing (realism, round 2)

**Windows that look like glass**
- Every house pane now shows the sky reflected (bright at the top, darker room behind) with two soft glints, instead of flat blue.
- The pale-yellow cards stuck either side of each front door were replaced by real framed windows with glass and glazing bars, sized to fit the wall.
- Flower boxes now hold a bushy row of small rounded leaves with flowers peeping out, instead of three faceted green blobs.

**The village church (and Sunshine Chapel) look like real churches**
- Tall round-topped stained-glass windows in stone surrounds, on the front and both sides. Each window has jewel-coloured panes, lead lines and a gold cross, and glows softly.
- A stained-glass rose window over the door.
- A stone arch over the doorway, with a carved wooden half-circle above the door.
- The steeple has arched belfry openings with louvres on all four sides, a moulded band, a taller eight-sided slate spire, and a gold cross on top.
- **Decided:** church windows are drawn in code (no image files), so the game stays small and works offline.

**Harvest dressing**
- The wheat sheaves were yellow cones that looked like giant crayons. Each is now about 46 real stalks pinched in at the string, splaying out at the feet and at the ears of wheat.
- Pumpkins have eight deep ribs, like real pumpkins.

**Nature**
- Palm trees were three straight cylinders with cone "leaves". Each is now a gently curving trunk of ringed bark, with a crown of eight long feathery fronds that arch and droop, and coconuts. The pieces are built once and shared, so palms cost no more to draw.
- Animals (horses, donkeys, cows, dogs, deer and the rest) were faceted "low-poly". Their coats are now smoothed when they load, so they look rounded and soft, and they still walk and gallop the same.
- Mushrooms were knee-high and grey. They're now a believable size.
- Bible-time robes and Bethlehem's rounded buildings use smooth shading now, so cloth folds look soft rather than cut from card.
- Grass is a touch less neon: a little more olive and less saturated, still bright and cheerful.
- **Kept stylised on purpose:** the rainbow, coins, stars and rings, because they're the game's playful landmarks.

## 2026-11-19 (evening): sightseeing, scooters, and a more real look (the user asked for these)

**Sightseeing photo spots 📸**
- There are six sights, each with painted footprints and a "📸 Photo spot" sign:
  - Sunny Castle
  - the Village Church
  - the view from Lookout Hill
  - the Lighthouse (by boat)
  - Sunset Island's pink tower (by boat)
  - the Rocket on Pine Island
- Stand on the footprints and press E. The kid turns round, the camera steps back so the sight rises up behind them, and a 3-2-1 countdown takes a postcard captioned with the sight's name.
- Each new sight gets a stamp in the passport (+5 coins). All six pays +25, with Psalm 24:1.
- The sign, ring and footprints hide during the photo so the picture is clean.
- The grown-ups' progress page lists the sights photographed.

**Kick scooters 🛴**
- Four colourful scooters are parked around Adventure Island: by the start, by the castle gate, at Coconut Cove and in the village.
- The kid stands on the deck (not seated), the scooter leans into turns, Space hops, and the 📣 button rings a bell instead of a horn.
- It's gentler than the car: a top speed of 8 m/s, against 13 for the car.
- **Decided:** scooters are single-rider, and you have to stand close (1.6 m) to hop on, so you don't board one by accident.

**Bicycles 🚲**
- Three bikes with spoked wheels, turning pedals and a wicker basket: by the start, by the church, and at the Pine Island cabin.
- The kid sits on the saddle with their hands on the bars. The bike leans into turns, and 📣 rings a bell.
- Top speed is 10 m/s, between the scooter (8) and the car (13). One rider only.

**A more real look**
- **Ground:** code-drawn grass and sand textures on every island, with blades, patches and grains, repeating about every 3.5 m, plus soil on the island sides. Grass colour is a touch softer and less neon.
- **Name tags:** villagers' name tags now show only when you're within about 10 m (they fade in), are hidden behind walls like real objects, and are a little smaller. Before, every name floated over everything, through walls, from any distance.
- **Castle:** all castle materials now use smooth shading instead of faceted low-poly.
- **Clouds:** soft, smooth fair-weather clouds with flat bottoms and piled-up tops, bigger and higher. Each cloud is one piece instead of 3 to 5 faceted balls.
- **Sea:** smooth, glossy water that catches the sky (before, it was faceted triangles), with white surf gently lapping round every sandy beach.
- **Scooter riders:** they hold the handlebar grips, leaning slightly forward, and the scooter is sized to the kids' height.
- **Postcards:** they no longer pick "Jesus wept" as their verse.
- **Creatures and toys:** smooth shading instead of facets for Sparky, pets, buddies, birds, hedgehogs, slimes, balls, pickups, chests, food, vehicles and ships.
- **Sparky:** rounder, with more detail in his body and head, and rounded joints so his tail bends smoothly.
- **Left faceted on purpose:** the world's rocks and terrain pieces. Low-detail rocks smooth-shaded look like lumpy potatoes, not stone.
- **Kept stylised on purpose:** collectables (coins, stars, sky rings). They are game pieces kids need to spot.

## Ideas to improve the whole game (ranked, 2026-11-19)

Most useful first. ✅ = done, 🔨 = being built now.

1. ✅ **Messages fit on screen.** Long messages, including every Bible verse, used to run off both sides of the screen and vanish after 2 seconds. They now wrap onto a few lines and stay up long enough to read, up to 8 seconds.
2. ✅ **Read to me 🗣️.** A button under the camera reads every message aloud, for kids who can't read yet.
   - It uses only the voice built into the device, so no text leaves it.
   - Off by default. The device remembers the choice.
3. ✅ **Castle sticker book.** There are 20 stickers, one for each castle activity.
   - A 🏰 counter in the top bar opens the book. Each sticker shows its name even before it's earned, so the book doubles as a to-do list.
   - A new sticker pops up in gold at the bottom of the screen.
   - Getting all 20 makes you a "Royal Explorer" and pays +50 coins.
   - Stickers are kept on the device only.
4. ✅ **"What can I do here?" sparkle.** Gold sparkles float over the nearest activity, within about 20 m, that this kid has no sticker for yet. Once the sticker is earned, the sparkles move on to the next thing.
5. ✅ **Smoother on iPads.** Measured with `scripts/perf-castle.mjs`. In the castle courtyard, draw calls went from about 1,650 to about 1,230 (−25%); at the gate, from about 1,690 to about 1,320.
   - **Castle:** still parts joined in a second pass, peacock feathers as painted cards, one-piece petals, and no shadows from tiny parts.
   - **Village houses:** each house's walls, roof and furniture are joined by colour. The dollhouse shell still hides as a whole when you walk in.
   - **Quest footprint trails:** a whole trail is one piece instead of up to 130.
   - **Left alone on purpose:** trees and plants are already instanced. Coins and stars move and get collected, so instancing them is riskier and they stay as they are.
6. ✅ **More puppet shows.** The theatre now takes turns between four shows:
   - **Noah's Ark** (Genesis 9:13)
   - **Jonah and the Big Fish** (Jonah 2:10)
   - **Daniel and the Lions** (Daniel 6:22), the gentle version, where an angel makes the lions fall asleep
   - **David the Shepherd Boy** (Psalm 23:1): his sheep, his harp, a lost lamb found, and a crown "one day"

   David's story is told through the shepherd side, not Goliath, to keep it gentle. Each Bible world already has its own David and Goliath job.
7. ✅ **A daily surprise.** The first play of each new day gives +10 coins and a "verse for today", which rotates through the verse library.
   - Days in a row earn +4 more each day, up to +30.
   - It's kept on the device only (no account), so it's safe and private.
   - The coins arrive at once, and the message comes a moment later so the controls tip doesn't hide it.
8. ✅ **Seasonal events.** The castle dresses up by the calendar, with no download or update needed. `?season=` in the address can force one.
   - **Harvest** (15 September to 30 November): pumpkins and wheat sheaves along the gate path, and a thanksgiving table. "Give thanks" shows Psalm 107:1 (+5 coins once per visit).
   - **Christmas** (1 December to 6 January): a tree by the well with presents, and fairy lights all round the battlements. "Light the tree" makes it glow, with Luke 2:11.
   - **Easter** (Palm Sunday to a week after Easter Sunday, worked out for each year): five painted eggs hidden round the castle (+5 each, +20 for all), with John 11:25.
   - It's harvest time right now, so players see the harvest dressing today.
9. ✅ **Grown-ups' progress page.** It's at the top of the parents' screen, behind the grown-up sum, under "📈 Progress on this device". It shows:
   - verses typed from memory, and which ones
   - worlds visited
   - castle stickers
   - Bible scrolls found
   - helper jobs done
   - days in a row
   - coins saved

   It's built only from what the device already remembers, and nothing is sent anywhere. It helps parents and teachers see the value, which matters for selling the game.
12. ✅ **Royal Explorer certificate.** Collecting all 20 castle stickers opens a printable certificate in the photo album: a crown, the 20 stickers, the date, and Matthew 25:21. The sticker book also gets a "🏆 Show my certificate" button.
   - **No name on it:** it has a blank line to write the child's name on once printed, so the game never asks for or stores a name.
   - **Saving is for grown-ups:** saving or printing goes through the same grown-up question as photos.
   - **Why:** it's something parents can print and show off, which helps word of mouth.
10. ✅ (gentle version) **Day and night.** Between 5:30 and 9 pm on the player's own clock, Adventure Island turns to a golden evening: a pink and lavender sky, a warm low sun, and rosy fog. `?time=dusk|day` can force it.
    - **No real darkness**, on purpose: small children must still see where they're going, and night-time already has its own world (Starlight Peak).
13. ✅ **Read to me covers villagers too.** What villagers say in their speech bubbles is read aloud, and long lines, such as a scroll's verse, stay up long enough to read (up to 10 seconds).
14. ✅ **Guard Gus knows the season.** He mentions the harvest table, the Christmas tree or the Easter eggs, depending on the time of year.
11. **Real-iPad test.** Still not done; it needs a real device.

**Why these first:**
- **Messages and Read to me** fix things that affected every player everywhere in the game. The cut-off verses were a real bug.
- **The sticker book and the sparkle** turn twenty separate castle toys into one adventure with a goal, which is what makes kids keep playing and parents see the value.

## 2026-11-19 — Sunny Castle, round 8: fishing jetty and sandcastle

**Added**
- **Fishing jetty.** A wooden jetty off the beach on the castle's south side.
  - Cast the line, watch the red bobber, then reel in when it bites.
  - There are five kinds of fish. Each one jumps up wriggling, then goes back in the sea, because we always let them go.
  - The first catch shows "I will make you fishers of people" (Matthew 4:19). Catching all five kinds pays +20 coins.
  - Too slow to reel in? "The fish got away! Cast again."
- **Sandcastle.** Built in four steps on the beach: a mound, a tower, four turrets, then a flag and shells.
  - Then a wave runs up the sand and washes it flat, with the wise and foolish builders (Matthew 7:24-27).
  - +10 coins the first time. Build it again as often as you like.

**Decisions**
- **Fish always go back.** That keeps it gentle; it's catching and admiring, not keeping.
- **The wave is the lesson.** The sandcastle washes away on purpose, because that's the parable. The castle melts softly rather than crashing, and building again is instant.

## 2026-11-19 — Sunny Castle, round 7: flower garden and rope swing

**Added**
- **Flower garden.** A raised bed of six sleepy buds outside the gate, to the right of the path.
  - Press E by a bud and a blue watering can flies over and sprinkles it. The bud grows tall and opens into a big flower: pink, yellow, purple, red, white or orange.
  - When all six bloom, three butterflies come, with +15 coins and "Consider the lilies of the field, how they grow" (Matthew 6:28).
- **Rope swing.** A wooden A-frame swing beside the helter-skelter.
  - Sit on it and it swings higher and higher, out over the meadow.
  - The first go shows "This is the day the Lord has made" (Psalm 118:24).
  - Push the stick, or press E / the hop-out button, to get off.

**Decisions**
- **One flower at a time.** The watering can waters one flower at a time, so kids see each one open. The garden pays once.
- **The swing pumps itself.** Small children can't time a pump, so it builds up on its own to a gentle top height of about 50°.
- **Placement.** The garden is in clear space by the gate, and the swing in the gap between the slide and the corner tower.

## 2026-11-19 — Sunny Castle, round 6: bread oven and puppet theatre

**Added**
- **Bread oven.** A brick dome oven with a fire and a smoking chimney, in the back-right corner of the courtyard. It sits between the keep stairs and the banquet table.
  - Press E to bake. After 4 seconds a bell rings and a golden loaf appears.
  - Eating the loaf gives +1 heart and "I am the bread of life" (John 6:35).
- **Puppet theatre.** A red booth with curtains, beside the throne, that plays Noah's Ark in about 17 seconds:
  - the ark sails in
  - the animals come two by two: giraffes, elephants and lions
  - the dove brings a leaf
  - a rainbow rises (Genesis 9:13)
  - Each scene shows a message. Watching the first show to the end pays +10 coins.

**Decisions**
- **Bread gives a heart, not coins.** It's food, like the apples, and it fits "bread of life".
- **One loaf at a time.** You have to eat it before baking another, which stops kids from spamming the oven.
- **Noah's Ark for the first show.** It's the best-known Bible story for small children, with animals and a rainbow and nothing frightening.
- **Only the first show pays.** Kids can rewatch as often as they like, but there's no coin farming.
- **Placement.** Both are tucked into empty corners of the courtyard. The golden key hidden behind the keep can still be reached.

## 2026-11-19 — Sunny Castle, round 5: bouncy castle and catapult

**Added**
- **Bouncy castle.** On the meadow behind the castle. Each bounce goes a bit higher, up to about 2.3 m.
  - The first bounce shows Acts 3:8.
  - Ten bounces in a row pays +5 coins, once per visit.
- **Pom-pom catapult.** Also behind the castle. It flings soft balls at a target raft drifting on the sea.
  - Each bullseye pays +5 coins; the first one shows Philippians 3:14.
  - A miss gives a tip to fling when the raft reaches the end of its trip.

**Decisions**
- **Soft pom-poms at a target.** Nothing is thrown at people or animals, to keep it gentle.
- **The raft moves.** That makes hitting it a timing skill rather than luck.
- **Fixed the bug the test found.** One press used to throw two balls.

## Earlier castle rounds (same week)
- **Round 4:** golden-key treasure hunt (5 keys, chest pays 60 coins, Matthew 6:21), and peacocks that fan their tails (Genesis 1:31).
- **Round 3:** armour-of-God helmet stand (Ephesians 6:11), and singing stones that play "Jesus Loves Me" (Psalm 96:1).
- **Round 2:** helter-skelter slide into the hay, and fireworks over the gate (Psalm 19:1).
- **Round 1:** throne and crown, royal banquet, knight's ring course on horseback (Joshua 1:9).

## Standing rules followed every round
- **Child safety:** no accounts, no free-text chat, no real names, and nothing uploaded. Grown-up features sit behind the maths gate.
- **Testing:** every new feature gets a picture test in `scripts/`. All playtests and picture tests are run before each deploy.
- **Not yet done:** nothing has been tried on a real iPad yet.
