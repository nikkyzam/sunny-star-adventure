/**
 * Home.tsx — the page that hosts the game canvas + HUD/overlay DOM.
 *
 * React only owns the DOM shell (canvas + HUD overlay); everything inside the
 * render loop lives under src/game/ and never re-renders React. Start the game
 * in an effect and tear it down in the cleanup so React StrictMode's
 * mount → unmount → mount cycle does not leak a second renderer or loop.
 *
 * HUD elements are addressed by id from src/game/hud.ts — keep ids in sync.
 */

import { useEffect, useRef } from 'react'
import { startGame, stopGame } from '@/game/boot'
import { fontsReady } from '@/game/font'
import { initInstall } from '@/game/install'

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let on = true, started = false
    // (the lettering first: signs in the world are painted once, when it is built)
    void fontsReady().then(() => { if (on) { started = true; startGame(canvas) } })
    const stopInstall = initInstall()
    return () => { on = false; stopInstall(); if (started) stopGame() }
  }, [])

  return (
    <div id="game-root">
      <canvas id="game-canvas" ref={canvasRef} />

      <div id="ui-overlay">
        {/* top status bar (during play) */}
        <div id="hud-top">
          <span id="hud-hearts" className="hud-pill hearts">♥♥♥</span>
          <span id="hud-stars" className="hud-pill stars">★ 0/0</span>
          <span id="hud-coins" className="hud-pill coins">◉ 0</span>
          <span id="hud-buddies" className="hud-pill buddies" style={{ display: 'none' }} />
          <span id="hud-magnet" className="hud-pill magnet" style={{ display: 'none' }} />
          <span id="hud-job" className="hud-pill job" style={{ display: 'none' }} />
          <span id="hud-level" className="hud-pill level">1</span>
          <span id="hud-time" className="hud-pill">0:00</span>
          <span id="hud-score" className="hud-pill score">0</span>
          <span id="hud-room" className="hud-pill room" style={{ display: 'none' }} />
          <button id="hud-castle" className="hud-pill castle" aria-label="Castle sticker book" style={{ display: 'none' }}>🏰 0/20</button>
          <button id="hud-daily" className="hud-pill daily" aria-label="Today's challenge" style={{ display: 'none' }}>📅 0/3</button>
          <button id="hud-creation" className="hud-pill creation" aria-label="My Creation Book" style={{ display: 'none' }}>🐾 1</button>
          <button id="hud-mail" className="hud-pill mail" aria-label="My letters" style={{ display: 'none' }}>📬</button>
          <button id="hud-shine" className="hud-pill shine" aria-label="My Shine Level and gifts">✨ 1</button>
        </div>
        {/* the story (src/game/story.ts): what to do now, and an arrow pointing the way */}
        <button id="hud-story" className="hud-story" aria-label="The story so far" style={{ display: 'none' }} />
        <div id="story-arrow" className="story-arrow" aria-hidden="true" style={{ display: 'none' }}>
          <svg viewBox="0 0 24 24" width="34" height="34"><path d="M3.5 12h14M12 5.5l6.5 6.5-6.5 6.5" fill="none" stroke="#7a4600" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
        {/* Shine Levels (src/game/shine.ts): a celebration card, and the book of gifts and the Treasure Shop */}
        <button id="shine-pop" className="shine-pop" aria-label="Wear your new gift" />
        {/* the Soapbox Derby (src/game/derby.ts): lap and place, for one child or for two */}
        <div id="race-hud" className="race-hud" />
        <div id="seek-count" className="seek-count" aria-live="polite"><div id="seek-big" className="seek-big" /><div id="seek-small" className="seek-small" /></div>
        <div id="shine-book" className="sticker-book shine-book" style={{ display: 'none' }}>
          <div className="sticker-card shine-card">
            <button id="shine-close" className="sticker-close" aria-label="Close">✖</button>
            <h2 id="shine-title">✨ My Shine</h2>
            <div className="shine-bar"><div id="shine-fill" className="shine-fill" /><span id="shine-bar-text" /></div>
            <p id="shine-sub" className="sticker-sub" />
            <h3 className="shine-h">🌟 My adventures</h3>
            <div id="shine-stats" className="shine-stats" />
            <h3 className="shine-h">❤️ My friends</h3>
            <div id="shine-friends" className="shine-stats" />
            <div id="shine-friend-card" className="shine-friend-card" style={{ display: 'none' }} />
            <h3 className="shine-h">🎁 Shine gifts</h3>
            <div id="shine-gifts" className="sticker-grid shine-grid" />
            <h3 className="shine-h">🛍️ Treasure Shop <span id="shine-coins" /></h3>
            <div id="shine-shop" className="sticker-grid shine-grid" />
            <p id="shine-verse" className="shine-verse" />
          </div>
        </div>
        {/* the castle sticker book (src/game/stickers.ts): a sticker for each thing to do at Sunny Castle */}
        <div id="sticker-pop" className="sticker-pop" />
        <div id="sticker-book" className="sticker-book" style={{ display: 'none' }}>
          <div className="sticker-card">
            <button id="sticker-close" className="sticker-close" aria-label="Close">✖</button>
            <h2 id="sticker-title">🏰 Sunny Castle Sticker Book</h2>
            <p id="sticker-count" className="sticker-sub" />
            <div id="sticker-grid" className="sticker-grid" />
          </div>
        </div>

        <button id="btn-mute" className="round-btn" aria-label="Mute">🔊</button>
        {/* photo mode: a selfie postcard (saving it is behind the grown-up question) */}
        <button id="btn-photo" className="round-btn photo-btn" aria-label="Take a photo" style={{ display: 'none' }}>📸</button>
        {/* read to me: messages read aloud by the device's own voice, for kids still learning to read */}
        <button id="btn-read" className="round-btn read-btn" aria-label="Read to me" style={{ display: 'none' }}>🗣️</button>
        {/* touch thumb-stick: drawn where the left thumb lands (src/game/input.ts moves it) */}
        <div id="stick-base" className="stick-base"><div id="stick-knob" className="stick-knob" /></div>
        <button id="btn-jump" className="jump-btn" aria-label="Jump">⬆ JUMP</button>
        {/* two children on one touch screen: player 2's stick and jump button, on the right */}
        <div id="stick2-base" className="stick-base p2"><div id="stick2-knob" className="stick-knob" /></div>
        <button id="btn-jump2" className="jump-btn p2" aria-label="Player 2: jump">⬆ JUMP</button>
        {/* car controls: shown next to the car / while riding (touch-friendly E and H) */}
        <button id="btn-car" className="car-btn" style={{ display: 'none' }} />
        <button id="btn-honk" className="car-btn honk" aria-label="Honk" style={{ display: 'none' }}>📣</button>
        {/* villagers: shown when one is close (touch-friendly F) */}
        <button id="btn-talk" className="car-btn talk" style={{ display: 'none' }}>💬 Talk</button>
        {/* the verse book: shown while a grown-up's verses are on (a class, or this device) */}
        <button id="btn-book" className="book-btn" style={{ display: 'none' }} />
        <div id="dialog" className="dialog">
          <span id="dialog-name" className="dialog-name" />
          <span id="dialog-text" />
        </div>

        {/* preset stickers (no free-text chat): keys 1–6 or tap */}
        <div id="sticker-bar" className="sticker-bar" style={{ display: 'none' }} />

        {/* only on an Xbox, while its browser keeps the controller to itself (tv.ts) */}
        <div id="xbox-help" className="xbox-help">🎮 To play with the controller: <b>hold the Menu button ☰</b>, then choose <b>Use game controls</b>.</div>
        <div id="toast" />
        <div id="hurt-flash" />

        {/* title screen */}
        <div id="ov-title" className="overlay hero">
          <div className="title-side">
          <div id="title-logo" className="title-logo">
            <h1 className="logo" data-text="Shine Like Stars"><span>Shine Like Stars</span></h1>
            <p className="title-verse">"Ye shine as lights in the world" · Philippians 2:15</p>
          </div>
          <div className="panel title-panel">
            <div className="title-a">
              <p id="title-story" className="title-story" style={{ display: 'none' }} />
              {/* who is playing: the name, and the way to the wardrobe and the Shine book */}
              <div className="kid-card">
                <div className="name-row">
                  <span id="kid-name" className="kid-name" />
                  <button className="mini-btn" data-action="reroll" aria-label="Pick a new name">🎲</button>
                  <button id="btn-kids" className="mini-btn" data-action="kids" aria-label="Who is playing?">👥</button>
                </div>
                <div className="kid-row">
                  <button className="mini-btn wide" data-action="dress">🎨 Dress up &amp; pet</button>
                  <button id="title-shine" className="mini-btn wide shine-btn">✨ Shine Level 1</button>
                </div>
                <p id="title-garden" className="title-garden" style={{ display: 'none' }} />
              </div>
              <div className="btn-col">
                <button className="big-btn primary" data-action="play">▶ Play</button>
                <button id="btn-continue" className="big-btn" data-action="continue" style={{ display: 'none' }}>▶ Continue</button>
              </div>
            </div>
            <div className="title-b">
              {/* more ways to play */}
              <div className="tiles">
                <button className="tile christmas" data-action="christmas"><b>⭐</b><span>Christmas in Bethlehem</span></button>
                <button className="tile friends" data-action="online"><b>🌐</b><span>Play with friends</span></button>
                <button className="tile sports" data-action="sports"><b>🎉</b><span>Party games</span></button>
                <button className="tile two" data-action="play2"><b>👥</b><span>2 Players</span></button>
                <a id="btn-baby" className="tile baby" href="#/baby"><b>👶</b><span>Baby Play</span></a>
              </div>
              <p id="title-best" className="best" />
              <div className="settings-row">
                <button id="btn-easy" className="mini-btn wide" data-action="easy" />
                <button id="btn-gfx" className="mini-btn wide" data-action="gfx" />
              </div>
              {/* for grown-ups (the first two open behind a sum) */}
              <div className="grownups">
                <span className="grownups-h">For grown-ups</span>
                <button id="btn-teach" className="link-btn" data-action="teach">📖 Pick the verses</button>
                <button id="btn-progress" className="link-btn" data-action="progress">📊 Progress</button>
                <a className="parents-link link-btn" href="parents.html" target="_blank" rel="noopener">👪 Parents · Privacy</a>
                <details className="how-to">
                  <summary className="link-btn">❓ How to play</summary>
                  <div className="controls-help">
                    <span>📱 Tablet: left thumb moves, tap JUMP, drag the right side to look</span>
                    <span>👥 Two on one tablet: player 1 has the left side, player 2 the right; drag near the top to look</span>
                    <span>🕹️ Keyboard: WASD + Space (jump ×2, hold = glide)</span>
                    <span>🎮 Game controller: stick moves · bottom button jumps · left button uses things · top button talks · a second controller is player 2</span>
                    <span>👥 Player 2 on a keyboard: Arrows + Enter</span>
                    <span>🖱️ Drag: camera · E: ride / use things (Space hop, H honk) · F: talk · C: photo</span>
                    <span>🧭 Say a Bible verse at a travel gate to open the way to new places</span>
                    <span>T: teleport to friend · 1–6: stickers · 7: dance 💃 · Esc: pause · M: mute</span>
                  </div>
                </details>
                {/* a home-screen icon (install.ts): shown when the browser can do it, or on an iPad or iPhone */}
                <button id="btn-install" className="link-btn" style={{ display: 'none' }}>📲 Put it on this device</button>
              </div>
            <p id="install-help" className="install-help" style={{ display: 'none' }}>On an iPad or iPhone: tap the <b>Share</b> button (the square with an arrow), then <b>Add to Home Screen</b>. The star will be on the home screen, and the game will open full screen.</p>
            </div>
          </div>
          </div>
        </div>

        {/* a page of the story: a chapter's beginning, a lamp going home, the end */}
        <div id="ov-story" className="overlay" style={{ display: 'none' }}>
          <div className="panel story-panel">
            <div id="story-art" className="story-art" />
            <p id="story-kicker" className="story-kicker" />
            <h2 id="story-title" className="story-title" />
            <div id="story-lines" className="story-lines" />
            <p id="story-verse" className="story-verse" />
            <div id="story-lamps" className="story-lamps" />
            <button id="story-ok" className="big-btn primary" data-action="story-ok">▶ Let's go!</button>
          </div>
        </div>

        {/* dress-up: the kid stands above this panel while you choose */}
        <div id="ov-dress" className="overlay clear" style={{ display: 'none' }}>
          <div className="panel dress-panel">
            <h2 className="dress-title">🎨 My look</h2>
            <div className="choice-row"><span>Body</span><div id="bodies" className="outfits" /></div>
            <div className="choice-row"><span>Clothes</span><div id="clothes" className="outfits" /></div>
            <div className="choice-row"><span>Color</span><div id="outfits" className="outfits" /></div>
            <div className="choice-row"><span>Skin</span><div id="skins" className="outfits" /></div>
            <div className="choice-row"><span>Hair</span><div id="hairstyles" className="outfits" /></div>
            <div className="choice-row"><span>Hair color</span><div id="haircolors" className="outfits" /></div>
            <div className="choice-row"><span>Glasses</span><div id="glasses" className="outfits" /></div>
            <div className="choice-row"><span>Hat</span><div id="hats" className="outfits" /></div>
            <div className="choice-row"><span>Pet</span><div id="pets" className="outfits" /></div>
            <div className="choice-row"><span>Trail</span><div id="trails" className="outfits" /></div>
            <p id="dress-tip" className="dress-tip" />
            <button className="big-btn primary" data-action="back">✔ Done</button>
          </div>
        </div>

        {/* online: make or join a room */}
        <div id="ov-online" className="overlay" style={{ display: 'none' }}>
          <div className="panel">
            <h2>Play with friends 🌐</h2>
            <div className="btn-col">
              <button className="big-btn primary" data-action="host">🏠 Make a room</button>
              <p className="tagline">…or type your friend's room code:</p>
              <input id="join-code" className="code-input" maxLength={8} placeholder="FROG42"
                autoComplete="off" autoCapitalize="characters" spellCheck={false} />
              <button className="big-btn primary2" data-action="join">🚪 Join room</button>
            </div>
            <p id="online-status" className="stat-line" />
            <div className="btn-col">
              <button className="big-btn" data-action="back">⬅ Back</button>
            </div>
          </div>
        </div>

        {/* who is playing: up to four kids share a device, each with their own nickname and progress */}
        <div id="ov-kids" className="overlay" style={{ display: 'none' }}>
          <div className="panel kids-panel">
            <h2>Who's playing? 👥</h2>
            <p className="tagline">Each kid has their own name, look, pet and adventures on this device.</p>
            <div id="kids-list" className="kids-list" />
            <div className="btn-col">
              <button id="btn-kid-add" className="big-btn primary2" data-action="kid-add">➕ A new kid</button>
              <button className="big-btn" data-action="back">⬅ Back</button>
            </div>
          </div>
        </div>

        {/* two children on one device: who is playing with you? (for Sports Day, or for the whole game) */}
        <div id="ov-two" className="overlay" style={{ display: 'none' }}>
          <div className="panel kids-panel">
            <h2 id="two-title">Who's playing? 👥</h2>
            <p id="two-sub" className="tagline" />
            <div id="two-list" className="kids-list" />
            <div className="btn-col">
              <button className="big-btn" data-action="back">⬅ Back</button>
            </div>
          </div>
        </div>

        {/* Sports Day's games (src/game/sportsday.ts): three as they come, or a favourite */}
        <div id="ov-games" className="overlay" style={{ display: 'none' }}>
          <div className="panel games-panel">
            <h2>🎉 Party games</h2>
            <div className="games-top">
              <button className="big-btn primary" data-action="games-mix">🏅 Sports Day<small>three surprise games</small></button>
              <button className="big-btn trail" data-action="games-trail">🌟 The Star Trail<small>the giant board game</small></button>
              <button className="big-btn derby" data-action="games-derby">🏁 Soapbox Derby<small>a cart race, three laps</small></button>
            </div>
            <p className="tagline">…or pick just one:</p>
            <div id="games-list" className="games-list" />
            <button className="big-btn" data-action="games-close">⬅ Not now</button>
          </div>
        </div>

        {/* the grown-ups' page: how each kid on this device is doing (behind the sum) */}
        <div id="ov-progress" className="overlay" style={{ display: 'none' }}>
          <div className="panel progress-panel">
            <h2>How the kids are doing 📊</h2>
            <p className="tagline">The game uses made-up nicknames, never real names. Ask your child which one is theirs, or look for their pet and hat.</p>
            <div id="progress-list" className="progress-list" />
            <div id="backup-box" className="backup-box" />
            <p id="progress-note" className="teach-note" />
            <div className="btn-col">
              <button className="big-btn" data-action="back">⬅ Back</button>
            </div>
          </div>
        </div>

        {/* grown-up check before the teacher screen */}
        <div id="ov-gate" className="overlay" style={{ display: 'none' }}>
          <div className="panel">
            <h2>Grown-ups only 👩‍🏫</h2>
            <p className="tagline">This part is for teachers and parents. Please answer:</p>
            <p className="gate-q">What is <span id="gate-question" />?</p>
            <div className="btn-col">
              <input id="gate-answer" className="code-input" inputMode="numeric" maxLength={3} autoComplete="off" aria-label="Answer" />
              <button className="big-btn primary" data-action="gate-ok">✔ OK</button>
              <button className="big-btn" data-action="back">⬅ Back</button>
            </div>
            <p id="gate-status" className="stat-line" />
          </div>
        </div>

        {/* teacher / parent screen: pick this week's verses, then start a class or use them here */}
        <div id="ov-teach" className="overlay" style={{ display: 'none' }}>
          <div className="panel teach-panel">
            <details className="teach-progress" id="teach-progress-box">
              <summary>📈 Progress on this device</summary>
              <ul id="teach-progress" className="teach-progress-list" />
              <p className="teach-note">This is the kid who is playing now. For every kid on this device, and for backups, see "📊 Progress" on the title screen.</p>
            </details>
            <h2>Verses to memorize 📖</h2>
            <p className="tagline"><a className="parents-link" href="leaders.html" target="_blank" rel="noopener">📘 Leader's Guide: ten ready-to-use sessions, each with its verse</a></p>
            <p className="tagline">Pick up to 8 verses. Kids learn them in the verse book and type them from memory to earn coins.</p>
            <h3 className="teach-h">Your verses <span id="teach-count" /></h3>
            <div id="teach-picked" className="teach-picked" />
            <h3 className="teach-h">Add from the library (King James Version)</h3>
            <div id="teach-topics" className="teach-topics" />
            <div id="teach-library" className="teach-library" />
            <details className="teach-own">
              <summary>✍️ Add your own verse (stays on this device)</summary>
              <input id="own-ref" className="teach-input" maxLength={40} placeholder="Reference, like Psalm 23:4" autoComplete="off" />
              <textarea id="own-text" className="teach-input" rows={3} maxLength={320} placeholder="Type the verse, in any translation" autoComplete="off" />
              <button className="mini-btn wide" data-action="own-add">➕ Add this verse</button>
              <p className="teach-note">Verses you type are never sent through the game. To give them to a class, share the class link below: kids who open it get all your verses.</p>
            </details>
            <p id="teach-status" className="stat-line" />
            <div className="btn-col">
              <button className="big-btn primary" data-action="class-start">🏫 Start a class (room code)</button>
              <button id="btn-family" className="big-btn primary2" data-action="family">🏠 Use on this device</button>
              <button className="big-btn" data-action="class-link">🔗 Copy the class link</button>
              <input id="class-link" className="teach-input" readOnly style={{ display: 'none' }} aria-label="Class link" />
              <button className="big-btn" data-action="back">⬅ Back</button>
            </div>
          </div>
        </div>

        {/* the verse book: this week's verses, and (for the teacher) who has memorized what */}
        <div id="ov-book" className="overlay" style={{ display: 'none' }}>
          <div className="panel teach-panel">
            <h2>Verse book 📖</h2>
            <p id="book-note" className="tagline" />
            <div id="book-list" className="book-list" />
            <div id="book-class" style={{ display: 'none' }}>
              <h3 className="teach-h">Your class <span id="book-code" /></h3>
              <div id="book-board" className="book-board" />
            </div>
            <div className="btn-col">
              <button className="big-btn primary" data-action="book-close">▶ Back to the game</button>
            </div>
          </div>
        </div>

        {/* the travel gate: every place, and which ones a verse has opened */}
        <div id="ov-travel" className="overlay" style={{ display: 'none' }}>
          <div className="panel teach-panel">
            <h2>Where to? 🧭</h2>
            <p className="tagline">Say a Bible verse from memory to open the way to a new place. Once it's open, it stays open.</p>
            <div id="travel-list" className="book-list" />
            <div className="btn-col">
              <button className="big-btn primary" data-action="travel-close">▶ Stay here</button>
            </div>
          </div>
        </div>

        {/* pause */}
        <div id="ov-pause" className="overlay" style={{ display: 'none' }}>
          <div className="panel">
            <h2>Paused</h2>
            <div className="btn-col">
              <button className="big-btn primary" data-action="resume">▶ Resume</button>
              <button className="big-btn" data-action="retry">↻ Restart level</button>
              <button className="big-btn" data-action="title">🏠 Title</button>
            </div>
          </div>
        </div>

        {/* level clear */}
        <div id="ov-clear" className="overlay" style={{ display: 'none' }}>
          <div className="panel">
            <h2 className="rainbow-text">Level Clear! 🎉</h2>
            <p className="stat-line"><span id="clear-stars" /> · <span id="clear-time" /></p>
            <p className="stat-line bonus" id="clear-bonus" />
            <p className="stat-line total">Score <span id="clear-total" /></p>
            <div className="btn-col">
              <button className="big-btn primary" data-action="next">Next level ➜</button>
              <button className="big-btn" data-action="title">🏠 Title</button>
            </div>
          </div>
        </div>

        {/* memory verse: read it, then type it from memory to open the next level */}
        <div id="ov-verse" className="overlay" style={{ display: 'none' }}>
          <div className="panel verse-panel">
            <h2>Memory verse 📖</h2>
            <p id="verse-ref" className="verse-ref" />
            <p id="verse-text" className="verse-text" />
            <div id="verse-learn" className="btn-col">
              <p className="tagline">Read it a few times. When you know it by heart, type it from memory!</p>
              <button className="big-btn primary" data-action="verse-ready">✍️ I know it!</button>
              <button className="big-btn" data-action="verse-tiles">🧩 Put the words in order</button>
            </div>
            <div id="verse-type" className="btn-col" style={{ display: 'none' }}>
              <textarea id="verse-input" className="verse-input" rows={3} placeholder="Type the verse here…"
                autoComplete="off" autoCapitalize="sentences" spellCheck={false} />
              <p id="verse-feedback" className="verse-feedback" />
              <button className="big-btn primary" data-action="verse-check">✔ Check</button>
              <button className="big-btn" data-action="verse-peek">👀 Peek at the verse</button>
            </div>
            <div id="verse-tiles" className="btn-col" style={{ display: 'none' }}>
              <p id="verse-said" className="verse-said" aria-live="polite" />
              <p className="tagline">Which word comes next?</p>
              <div id="verse-words" className="verse-words" />
              <button className="big-btn" data-action="verse-peek">👀 Peek at the verse</button>
            </div>
            <button id="verse-back" className="mini-btn wide" data-action="book" style={{ display: 'none' }}>⬅ Back to the verse book</button>
          </div>
        </div>

        {/* game over */}
        <div id="ov-gameover" className="overlay" style={{ display: 'none' }}>
          <div className="panel">
            <h2>Oh no! Out of hearts 💔</h2>
            <p className="stat-line total">Score <span id="go-score" /></p>
            <p className="stat-line">Best <span id="go-best" /></p>
            <div className="btn-col">
              <button className="big-btn primary" data-action="retry">↻ Try again</button>
              <button className="big-btn" data-action="title">🏠 Title</button>
            </div>
          </div>
        </div>

        {/* win */}
        <div id="ov-win" className="overlay" style={{ display: 'none' }}>
          <div className="panel">
            <h2 className="rainbow-text">You did it! 🌈⭐</h2>
            <p className="tagline">Sunny saved the sky islands and collected every star!</p>
            <p className="stat-line total">Final score <span id="win-score" /></p>
            <p className="stat-line">Best <span id="win-best" /></p>
            <div className="btn-col">
              <button className="big-btn primary" data-action="again">▶ Play again</button>
              <button className="big-btn" data-action="title">🏠 Title</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
