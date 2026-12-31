/**
 * build-leaders.mjs — makes public/leaders.html, the Leader's Guide: ten ready-to-use sessions for a Sunday
 * school, a church holiday club, a class or a family. Run it after changing the words below:
 *   node scripts/build-leaders.mjs
 * It also makes the paper version, public/leaders-guide.pdf (SITE=https://… for another address).
 * Each session's link sets its memory verse (?class=, src/game/lesson.ts) and opens the right place (?go=,
 * src/game/sessions.ts). Verse numbers come from src/game/verses.ts, so they can't be typed wrongly here.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const LIB = [...readFileSync(ROOT + "src/game/verses.ts", "utf8").matchAll(/v\(\d+, "([^"]+)", "([^"]+)"\)/g)].map((m) => ({ ref: m[1], text: m[2] }));
const GO = [...readFileSync(ROOT + "src/game/sessions.ts", "utf8").matchAll(/^ {2}(\w+): \{ icon:/gm)].map((m) => m[1]);

const S = [
  {
    go: "creation", icon: "🐾", title: "God made everything", read: "Genesis 1:20–25 and 1:31", verse: "Genesis 1:1",
    idea: "God made every creature, and he is pleased with what he made. We can learn from them if we look quietly.",
    bring: "Paper and crayons. Something from outdoors to pass round: a leaf, a feather, a shell.",
    gather: "Pass the leaf or feather round. What is the smallest thing you can see on it? Which animal would you most like to meet, and why?",
    play: ["Open the link and press Start. You are on Adventure Island.", "Walk up to an animal and stand quite still. It gets curious, comes over, and teaches you its secret.", "Do something kind for it: feed it, pat it, or go for a ride.", "Tap 🐾 at the top to see your Creation Book. Aim for three creatures each."],
    talk: ["Why did the animal come closer only when you stood still?", "What did a creature teach you that you didn't know?", "God looked at everything he had made. What did he think of it? What does he think of you?"],
    do: "Go outside, or to a window, for five minutes without talking. Then draw one creature you saw or heard, and write one thing it does.",
    pray: "Thank you, God, for every creature, and for making me. Help me to look carefully at what you have made. Amen.",
  },
  {
    go: "sheep", icon: "🐑", title: "The lost sheep", read: "Luke 15:3–7", verse: "John 10:11",
    idea: "Jesus is the good shepherd. He looks for each one who is lost, and he is glad when they are found.",
    bring: "A soft toy sheep, or a sheep cut out of card.",
    gather: "Have you ever been lost, or lost something you loved? How did it feel when you were found, or found it?",
    play: ["Open the link, press Start, and choose who is playing.", "Touch a lamb and it follows you. Lead it home to your own fold, two at a time.", "If there is time: on Adventure Island, find Shepherd Sam near the start. Some of his lambs are missing."],
    talk: ["The shepherd had ninety-nine safe sheep. Why did he go after just one?", "How did the lambs know which way to go?", "Who do you know who might feel left out? What could you do this week?"],
    do: "Hide the sheep in the room while one child waits outside. The others call out \"warmer\" and \"colder\" until it is found, and then everybody cheers. Take turns.",
    pray: "Lord Jesus, thank you for being my good shepherd. Thank you for looking for me. Help me to look out for others. Amen.",
  },
  {
    go: "lamp", icon: "🪔", title: "Shine together", read: "Matthew 5:14–16", verse: "Matthew 5:16",
    idea: "We shine for Jesus by the good things we do, and we shine best together.",
    bring: "A torch, or a battery candle. (No real flames.)",
    gather: "Turn the lights down for a moment and switch on the torch. What can you see now that you couldn't before? Where would you put a lamp so that everybody could use it?",
    play: ["Open the link, press Start, and choose who is playing.", "You are all one team, with one lamp. The flame sinks if you hold it too long, so run to a friend and pass it on.", "Light all eight lamp posts. Everybody wins together, so play it again and try to be quicker as a team."],
    talk: ["What happened when somebody kept the lamp to themselves?", "Jesus said people should see our good works and praise whom?", "Name one kind thing somebody here did this week."],
    do: "Sit in a circle and pass the torch round. Whoever holds it says one way to be a light at home or at school, then passes it on.",
    pray: "Father, help us to shine for you by being kind, honest and helpful, so that people see how good you are. Amen.",
  },
  {
    go: "ark", icon: "🌈", title: "Noah: God keeps his promises", read: "Genesis 6:13–22 and 9:8–16", verse: "Psalm 136:1",
    idea: "Noah trusted God and did what he said. God kept Noah safe, and he always keeps his promises.",
    bring: "Seven colours of paper strips or wool.",
    gather: "What is a promise? Has anybody ever kept a promise to you? How did it feel to wait for it?",
    play: ["Open the link and press Start. Find Noah beside the ark and talk to him: the animals need your help.", "Then talk to his son Shem. Three doves have flown off: Olive, Pearl and Sky. Follow the white feathers.", "Listen to what the people in each place say. They are telling the story."],
    talk: ["It wasn't raining when Noah began to build. Why did he do it?", "What did the dove bring back, and what did it tell Noah?", "What does the rainbow remind us of?"],
    do: "Make a rainbow together from the paper or wool. On each colour, write or draw something you can thank God for.",
    pray: "Thank you, God, that you never break a promise. Help me to trust you, even when I have to wait. Amen.",
  },
  {
    go: "jonah", icon: "🐋", title: "Jonah: a second chance", read: "Jonah 1–3 (or read chapter 3 and tell the rest)", verse: "1 John 1:9",
    idea: "Jonah ran away, and God gave him a second chance. God forgives us when we say sorry.",
    bring: "A blue blanket or sheet for the sea.",
    gather: "Have you ever been asked to do something, and done the opposite? What happened next?",
    play: ["Open the link and press Start. Talk to Jonah by the dock.", "Take the boat and follow the beam: past the big fish, to Nineveh, and tell the people what God says.", "Back in Joppa, Sailor Sam has lost three crates of cargo in the storm. Help him find them."],
    talk: ["Why do you think Jonah ran away?", "What did God do when the people of Nineveh said sorry?", "Is there anybody you need to say sorry to?"],
    do: "Act the story with the blanket as the sea: one child is Jonah, some shake the waves, and the rest are Nineveh. Swap parts and do it again.",
    pray: "Dear God, I am sorry for the times I go my own way. Thank you for forgiving me and giving me another chance. Amen.",
  },
  {
    go: "david", icon: "🪨", title: "David: God is with you", read: "1 Samuel 17:32–50", verse: "Psalm 56:3",
    idea: "David was small, but he trusted a very big God. We can trust God when we are afraid.",
    bring: "Five smooth stones, and pens that write on stone.",
    gather: "What makes you feel small or afraid? (Leaders go first.)",
    play: ["Open the link and press Start. Find David in the valley.", "Pick up five smooth stones from the brook, then go and stand before Goliath. (The giant simply falls over: nothing frightening is shown.)", "Then find Jesse. Three of David's sheep have wandered off."],
    talk: ["What was everybody else looking at? What was David thinking about?", "How had God helped David before, when he looked after the sheep?", "What can you say to God the next time you are afraid?"],
    do: "Write one word from the memory verse on each stone, or draw a picture of it. Keep one in your pocket this week.",
    pray: "Lord God, when I am afraid, help me to trust in you. Thank you that you are always with me. Amen.",
  },
  {
    go: "sports", icon: "🏅", title: "Run with patience", read: "Hebrews 12:1–2", verse: "Philippians 4:13",
    idea: "Following Jesus is like a long race. We keep going, we look to him, and we cheer for each other.",
    bring: "Space to move. Spoons, and small balls or potatoes.",
    gather: "What have you kept trying at, even though it was hard?",
    play: ["Open the link, press Start, and choose who is playing. Two at a time works well: one device, a side each.", "Sports Day is three surprise games. Everybody who is waiting is a cheering crowd.", "Swap players after each Sports Day, so that all have a turn."],
    talk: ["How did it feel when people cheered for you?", "What makes you want to give up? What helps you to keep going?", "Who is the one we should look to in this race?"],
    do: "Run your own egg and spoon race with the spoons and balls. Nobody is out: when it falls, pick it up and carry on, and the others cheer.",
    pray: "Lord Jesus, help me to keep going when it is hard, and to cheer for others. Amen.",
  },
  {
    go: "trail", icon: "🌟", title: "A lamp to my feet", read: "Psalm 119:105 and Proverbs 3:5–6", verse: "Psalm 119:105",
    idea: "God's word shows us the way, one step at a time.",
    bring: "A blindfold (or closed eyes), and some chairs.",
    gather: "How do you find your way in the dark? Do you need to see the whole way, or only the next step?",
    play: ["Open the link, press Start, and choose who is playing.", "Throw the die and hop up the hill to the great star. Little lamps light up along the way.", "Watch for the pink kindness tiles: you and whoever is farthest behind go on together. (A whole game takes about ten minutes.)"],
    talk: ["What did the kindness tiles do? How is that like the way God wants us to treat each other?", "The psalm says God's word is a lamp. What does it show us?", "When do you hear or read God's word?"],
    do: "Set out the chairs as an obstacle path. One child closes their eyes, and a partner guides them through with words only. Then swap.",
    pray: "Thank you, God, for your word. Help me to listen to it and to take the next step with you. Amen.",
  },
  {
    go: "kindness", icon: "💛", title: "Kind one to another", read: "Luke 10:30–37", verse: "Ephesians 4:32a",
    idea: "A good neighbour stops, sees who needs help, and does something about it.",
    bring: "Paper hearts, and pens.",
    gather: "Who has been kind to you this week? What did they do?",
    play: ["Open the link and press Start. You are on Adventure Island, and somebody there may need a friend.", "Look for a villager with a little rain cloud over them, and cheer them up.", "Tap 📅 at the top. Beside today's three challenges is today's kindness. Can you do it?"],
    talk: ["Two people walked past the hurt man. Why might they not have stopped?", "How did you know that somebody on the island was sad? How can you tell in real life?", "What is one kind thing you could do before bedtime?"],
    do: "Write or draw a kind message on a paper heart for somebody who isn't here today. Deliver it this week.",
    pray: "Father, open my eyes to see who needs a friend, and help me to be one. Amen.",
  },
  {
    go: "christmas", icon: "⭐", title: "Unto you is born a Saviour", read: "Luke 2:1–20 and Matthew 2:1–11", verse: "Luke 2:11",
    idea: "God gave us the greatest gift of all: his Son, Jesus.",
    bring: "Three small boxes to be the gifts, and a star.",
    gather: "What is the best present you have ever given to somebody else?",
    play: ["Open the link and press Start. It is night in Bethlehem: follow the star to the stable.", "The Wise Men need help. Their gold, frankincense and myrrh were lost on the way.", "Find out what each person has to say about the baby."],
    talk: ["Who heard the news first? Why do you think God chose shepherds?", "What did each of the three gifts look like?", "What could you give to Jesus?"],
    do: "Hide the three boxes and the star. Whoever finds the star leads the group to each gift. Finish round the crib or a picture of it, and sing a carol together.",
    pray: "Thank you, God, for Jesus. Help me to keep him at the middle of Christmas, and of every day. Amen.",
  },
];

const enc = (i) => Buffer.from(JSON.stringify({ p: [i], o: [] })).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const cards = S.map((s, n) => {
  const i = LIB.findIndex((v) => v.ref === s.verse);
  if (i < 0) throw new Error(`no such verse in the library: ${s.verse}`);
  if (!GO.includes(s.go)) throw new Error(`no such place: ${s.go}`);
  const v = LIB[i], link = `./?go=${s.go}&class=${enc(i)}`;
  return `  <section class="session" id="s${n + 1}">
    <p class="kicker">Session ${n + 1}</p>
    <h2>${s.icon} ${esc(s.title)}</h2>
    <p class="idea">${esc(s.idea)}</p>
    <dl>
      <dt>Read</dt><dd>${esc(s.read)}</dd>
      <dt>Learn</dt><dd class="verse">“${esc(v.text)}” (${esc(v.ref.replace(/a$/, ""))})</dd>
      <dt>Bring</dt><dd>${esc(s.bring)}</dd>
    </dl>
    <p class="go"><a class="btn" href="${link.replace(/&/g, "&amp;")}">▶ Open session ${n + 1}</a> <span class="addr" data-link="${link.replace(/&/g, "&amp;")}"></span></p>
    <h3>1 · Gather <small>5 minutes</small></h3>
    <p>${esc(s.gather)}</p>
    <h3>2 · Read together <small>5 minutes</small></h3>
    <p>Read ${esc(s.read)} from your own Bible. Then say the memory verse together twice.</p>
    <h3>3 · Play <small>15 minutes</small></h3>
    <ol>${s.play.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
    <h3>4 · Talk <small>5 minutes</small></h3>
    <ul>${s.talk.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
    <h3>5 · Do <small>10 minutes, no screens</small></h3>
    <p>${esc(s.do)}</p>
    <h3>6 · Pray <small>2 minutes</small></h3>
    <p class="pray">${esc(s.pray)}</p>
  </section>`;
}).join("\n");

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Leader's Guide · Shine Like Stars</title>
  <meta name="description" content="Ten ready-to-use Bible sessions for Sunday schools, holiday clubs, homeschools and families, each with a memory verse and a place to play in Shine Like Stars." />
  <!-- made by scripts/build-leaders.mjs: change the words there, not here -->
  <style>
    :root { --ink: #3d3560; --soft: #6b6390; --accent: #c2410c; --bg: #fff8ef; --card: #ffffff; --line: #eadff7; }
    @media (prefers-color-scheme: dark) { :root { --ink: #f2eefc; --soft: #c4bce0; --accent: #ffb37a; --bg: #1d1a2b; --card: #2a2640; --line: #3c3657; } }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.55 system-ui, "Segoe UI", sans-serif; }
    main { max-width: 760px; margin: 0 auto; padding: 32px 16px 64px; }
    h1 { font-size: 32px; margin: 0 0 4px; }
    h2 { font-size: 25px; margin: 0 0 4px; }
    h3 { font-size: 17.5px; margin: 16px 0 3px; }
    h3 small { font-weight: 600; font-size: 13.5px; color: var(--soft); margin-left: 6px; }
    p { margin: 4px 0; } ol, ul { margin: 4px 0; padding-left: 24px; } li { margin: 3px 0; }
    .sub { color: var(--soft); margin: 0 0 18px; }
    .card, .session { background: var(--card); border: 2px solid var(--line); border-radius: 18px; padding: 18px 22px; margin: 16px 0; }
    .kicker { font-size: 13.5px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: var(--accent); margin: 0; }
    .idea { font-size: 18.5px; font-weight: 700; }
    dl { display: grid; grid-template-columns: 66px 1fr; gap: 3px 10px; margin: 10px 0; }
    dt { font-weight: 800; color: var(--soft); } dd { margin: 0; }
    .verse { font-weight: 700; } .pray { font-style: italic; }
    a { color: var(--accent); font-weight: 700; }
    .btn { display: inline-block; text-decoration: none; font-weight: 800; font-size: 17px; padding: 9px 20px; border-radius: 999px; color: #5a3500; background: linear-gradient(180deg, #ffd93d, #ffb347); border: 3px solid #fff; box-shadow: 0 3px 0 rgba(0, 0, 0, 0.16); cursor: pointer; font-family: inherit; }
    .addr { display: none; }
    .toc { columns: 2; padding-left: 22px; } @media (max-width: 520px) { .toc { columns: 1; } }
    @media print {
      :root { --ink: #000; --soft: #444; --accent: #000; --bg: #fff; --card: #fff; --line: #bbb; }
      body { font-size: 11.6pt; line-height: 1.42; } main { max-width: none; padding: 0; }
      .noprint, .btn { display: none; }
      .card, .session { border: none; padding: 0; margin: 0; border-radius: 0; }
      .session { break-before: page; } h3 { break-after: avoid; } p, li { orphans: 3; widows: 3; }
      .addr { display: inline; font-size: 9.5pt; word-break: break-all; }
    }
  </style>
</head>
<body>
<main>
  <h1>Leader's Guide</h1>
  <p class="sub">Ten ready-to-use sessions for Sunday schools, holiday clubs, homeschools and families, for ages 4 to 11. Each takes about forty minutes: fifteen of them playing, the rest talking, moving and praying together.</p>
  <p class="noprint"><button class="btn" type="button" id="print">🖨️ Print the guide</button> &nbsp; <a href="leaders-guide.pdf">or open it as a PDF</a></p>

  <div class="card">
    <h2>Before you begin</h2>
    <ul>
      <li><strong>One screen or many.</strong> The game runs in a web browser on a tablet, a phone or a computer. With one screen, two children play at a time while the others cheer and help; swap every few minutes. On a big screen, game controllers or a keyboard work well.</li>
      <li><strong>The link does the setting up.</strong> Each session's button opens the right place and sets its memory verse. Children press ▶ Start. They can say the verse from memory in the game: tap 📖 at the top.</li>
      <li><strong>No internet in the hall?</strong> Open the session's link once beforehand on the same device, press Start and look round. After that it works without the internet. (Playing together on separate devices does need it.)</li>
      <li><strong>A room for the whole class.</strong> On the title screen, "📖 Pick the verses" makes a room with a code, where you can see which verse each child has typed from memory. Children appear under made-up nicknames, never their own names.</li>
      <li><strong>Mixed ages.</strong> Choose 👥 2 Players and let the youngest be the Helper Star, who flies, can't fall, and makes clouds for the bigger child to stand on.</li>
      <li><strong>Safe by design.</strong> No accounts, no typed chat and nothing to buy. Read more on the <a href="parents.html">page for parents</a>.</li>
      <li><strong>Your Bible, your words.</strong> The verses here are from the King James Version, as in the game. Use the translation your church prefers for reading aloud, and change anything to suit your children.</li>
    </ul>
    <p>You may print and copy these pages for your own church, school or family.</p>
  </div>

  <div class="card noprint">
    <h2>The ten sessions</h2>
    <ol class="toc">
${S.map((s, n) => `      <li><a href="#s${n + 1}">${s.icon} ${esc(s.title)}</a></li>`).join("\n")}
    </ol>
  </div>

${cards}

  <p class="sub">© 2026 Nikkyzam Consulting Services · Questions or help: support@nikkyzam.com</p>
  <p class="noprint"><a href="parents.html">← The page for parents</a> · <a href="./">Play the game</a></p>
</main>
<script>
  document.getElementById("print").addEventListener("click", () => window.print());
  // (on paper there is nothing to tap: the whole address is printed instead)
  document.querySelectorAll(".addr").forEach((e) => { e.textContent = new URL(e.dataset.link, location.href).href; });
</script>
</body>
</html>
`;
writeFileSync(ROOT + "public/leaders.html", html);
console.log(`public/leaders.html: ${S.length} sessions`);

// the same guide on paper: public/leaders-guide.pdf, with the live address of each session printed in full
const { chromium } = await import("playwright");
const LIVE = process.env.SITE ?? "https://nikkyzam.github.io/sunny-star-adventure/";
const browser = await chromium.launch();
const page = await browser.newPage();
await page.route("**/*", (r) => (r.request().url() === `${LIVE}leaders.html` ? r.fulfill({ contentType: "text/html", body: html }) : r.abort()));
await page.goto(`${LIVE}leaders.html`);
await page.pdf({ path: ROOT + "public/leaders-guide.pdf", format: "A4", margin: { top: "16mm", bottom: "14mm", left: "17mm", right: "17mm" }, printBackground: false });
await browser.close();
console.log("public/leaders-guide.pdf");
