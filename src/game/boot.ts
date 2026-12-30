/**
 * boot.ts — Shine Like Stars: orchestrates scene, world, players, systems and game flow.
 *
 * Contract with the React shell (src/pages/Home.tsx):
 *   startGame(canvas)  mounts renderer + loop onto an existing <canvas>
 *   stopGame()         tears everything down (loop, renderer, listeners, probe)
 * Calling startGame twice is safe: the previous session is stopped first, so React
 * StrictMode's double mount in dev never leaves two renderers alive.
 *
 * Self-check contract (scripts/verify-game.mjs): window.__gameProbe() returns P1 coordinates;
 * window.__GAME_READY__ flips true on the first rendered frame; Space starts a 1-player game
 * from the title; W moves forward (-Z) and D right (+X) at the default camera yaw.
 *
 * Modes: 1-player (WASD/arrows + Space), two on one device (keys: P1 WASD+Space, P2 arrows+Enter;
 * on a touch screen each half has its own stick and jump button),
 * or online with friends via a room code (net.ts): each kid runs their own world; positions,
 * stickers, star pickups and level changes are shared. Online and easy mode never show game over.
 */

import * as THREE from "three";
import { GameLoop } from "./engine";
import { Input } from "./input";
import { Pads } from "./gamepad";
import { AudioSystem, type SongId } from "./audio";
import { GameStateMachine } from "./state";
import { World, LEVELS } from "./world";
import { Player, type Gesture } from "./player";
import { Stars } from "./stars";
import { Slimes } from "./slimes";
import { Birds } from "./birds";
import { Hedgehogs } from "./hedgehogs";
import { Pickups } from "./pickups";
import { Chests } from "./chests";
import { Buddies, BUDDY_NAMES } from "./buddies";
import { Car, makeRocket, type RideKind } from "./car";
import { Rings } from "./rings";
import { Foods } from "./food";
import { Kites } from "./kites";
import { Bubbles } from "./bubbles";
import { Fleet } from "./ships";
import { verseFor, grade, LIBRARY, type Verse } from "./verses";
import { loadPlan, savePlan, planVerses, safePicks, cleanOwn, loadMemorized, saveMemorized, makeGate, ownHash, encodePlan, planFromLink, MAX_PICKS, MAX_OWN, CLASS_MAX_KIDS, VERSE_PAY } from "./lesson";
import { showGate, gateAnswer, setGateStatus, drawTeach, ownInput, clearOwnInput, setTeachStatus, setTeachButton, showClassLink, drawBook, drawTravel, type BoardRow } from "./lessonui";
import { loadHumanKit, gaitInfo, gaitTrace } from "./humans";
import { kidSlots, kidReport, addKid, switchKid, removeKid, timeText } from "./kids";
import { MAX_KIDS as DEVICE_KIDS } from "./storage";
import { cloud, backupText, restoreText, showCode, cleanCode } from "./cloud";
import { TITLE_LAMPS, TitleStage } from "./titlestage";
import { blackBox, guardBack, mendPaint, onXbox } from "./tv";
import { startTiles } from "./versetiles";
import { StarTrail, type Tile } from "./startrail";
import { Derby } from "./derby";
import { HelperStar } from "./helperstar";
import { sessionFromLink, type Go } from "./sessions";
import { CreationBook, CREATURES, type CreatureId, type Found } from "./creation";
import { SportsDay, GAMES, GAME_NAME, GAME_ICON, type Game } from "./sportsday";
import { Herds, loadCarKit, RIDE_EMOJI } from "./critters";
import { PhotoMode } from "./photo";
import { PaintPad } from "./paint";
import { Quests, type QuestEvent } from "./quests";
import { Story, type StoryCard, type StoryNow } from "./story";
import { LostBoat } from "./lostboat";
import { Beacon, BEACON_BOATS } from "./beacon";
import { Storm, STORM_GUST, STORM_LEN } from "./storm";
import { Rain, Rainbow, Puddles } from "./weather";
import { Parade, lineOver, straight, PARADE_MAX } from "./parade";
import type { Npc } from "./npcs";
import { SKY } from "./storydata";
import { QUESTS } from "./questdata";
import { Spots } from "./interact";
import { loadPeopleKit } from "./people";
import { loadEnvKit } from "./env";
import { Props } from "./props";
import { Particles } from "./particles";
import { Dust } from "./dust";
import { Hud, type HudAction } from "./hud";
import { storage, highScore } from "./storage";
import { StickerBook, CASTLE_STICKERS, type StickerId } from "./stickers";
import { royalCertificate } from "./certificate";
import { isDusk } from "./seasons";
import {
  OUTFITS, HATS, SKINS, PETS, HAIR_COLORS, HAIR_STYLES, GLASSES, CLOTHES, BODIES, loadProfile, saveProfile, rerollName, nameText,
  lookOf, safeLook, safeName, safeHat, safePet, safeTrail, type Look,
} from "./profile";
import { Pet, type PetTrick } from "./pets";
import { Shine, TRAILS, GIFTS, LIGHT_VERSES, type Gift, type GiftKind, type LevelUp } from "./shine";
import { ShineUi, type ShineView, type ShineFriend } from "./shineui";
import { Trail } from "./trails";
import { PLANTS, GARDEN_VERSES, STAGE_NAMES, gardenNews, gardenClock, soon } from "./garden";
import { CITY_TREATS, Pigeons, clockWords, type Treat } from "./cityfun";
import { FetchStick } from "./petfun";
import { Footprints } from "./footprints";
import { LemonadeQueue } from "./customers";
import { Toaster } from "./shorefun";
import { Fireflies } from "./meadowfun";
import { buildBottle, type Bottle } from "./shorefun";
import { BOTTLE_BEACHES, BOTTLE_NOTES, Daily, today as dayNumber, type DailyEvent, type Kindness } from "./surprises";
import { Npcs, HOP_TIME } from "./npcs";
import { Jobs, JOBS, type Villager } from "./jobs";
import { Traffic } from "./traffic";
import { Scrolls } from "./scrolls";
import { ads } from "./ads";
import { STICKERS, Bubble, makeTextSprite, disposeSprite } from "./social";
import { Net, MAX_KIDS, type NetMsg } from "./net";
import { Batcher } from "./batcher";

declare global {
  interface Window {
    /** Player-coordinate probe — scripts/verify-game.mjs asserts direction mapping through it. */
    __gameProbe?: () => { x: number; y: number; z: number };
    /** Readiness signal — the self-check waits for it before screenshotting/asserting. */
    __GAME_READY__?: boolean;
    /** The welcome screen in index.html: take it away, or say this device can't draw 3D. */
    __splashDone?: () => void;
    __splashSorry?: () => void;
    /** Perf probe — draw calls / triangles of the last rendered frame. */
    __perf?: () => { calls: number; triangles: number; batch: { batches: number; batched: number; released: number; watching: boolean; ms: number }; programs: number };
    __play?: (action: string) => void;
    /** Filming hook (scripts/film-christmas.mjs): moves the camera for one rendered frame only. */
    __filmCam?: (camera: THREE.PerspectiveCamera, scene: THREE.Scene, kid: THREE.Vector3) => void;
    /** Test hook — positions/state for the automated playtests. */
    __gameDebug?: () => {
      state: string;
      px: number; py: number; pz: number;
      /** Which way kid 1 faces. */
      facing: number;
      /** How long kid 1 has stood still, whether they're turning round to wave, and how many waves. */
      idle: { t: number; turning: boolean; count: number };
      gfx: { pref: string; tier: string; simple: boolean; ratio: number; shadow: number };
      p2x: number; p2y: number; p2z: number;
      /** Which way the camera looks (radians). */
      camYaw: number;
      players: number;
      canJump: boolean;
      stars: { x: number; y: number; z: number }[];
      portal: { x: number; y: number; z: number };
      portalUnlocked: boolean;
      hearts: number;
      coins: number;
      buddies: string[];
      chestsOpened: number;
      car: { x: number; y: number; z: number; occupied: boolean } | null;
      boat: { x: number; y: number; z: number; occupied: boolean } | null;
      heli: { x: number; y: number; z: number; occupied: boolean } | null;
      rings: number;
      food: number;
      verse: { ref: string; text: string };
      song: string | null;
      bank: number;
      owned: string[];
      jobTarget: { name: string; x: number; z: number } | null;
      job: { id: string; label: string; reporting: boolean; left: { x: number; y: number; z: number; npc?: string; ride?: string; hold?: number }[] } | null;
      jobsDone: number;
      traffic: { x: number; z: number; v: number }[];
      lesson: { refs: string[]; done: string[]; room: boolean; host: boolean; on: boolean; link: boolean };
      board: BoardRow[];
      scrolls: { x: number; y: number; z: number; ref: string }[];
      scrollsFound: number;
      places: string[];
      station: { x: number; z: number } | null;
      /** Test hook: open every place without typing verses. */
      unlockPlaces: () => void;
      setBank: (n: number) => void;
      shipsSunk: number;
      shipsAfloat: number;
      placeBoat: (x: number, z: number, heading: number) => void;
      big: number;
      npcsMet: number;
      inside: boolean;
      pet: { x: number; y: number; z: number } | null;
      onGround: boolean;
      slimes: { x: number; z: number }[];
      remotes: number;
      levelIdx: number;
      toasts: string[];
      soundOff: boolean;
      friends: { act: string; car: boolean; seated: boolean; cheered: boolean; tag: number }[];
      reward: (n: number) => void;
      props: { cones: number; boxes: number };
      carSpeed: number;
      carVy: number;
      /** Test hooks: move the helicopter / the kid. */
      placeHeli: (x: number, y: number, z: number, heading: number) => void;
      /** Test hook: a villager walks or runs on the spot (speed m/s), or rides the nearest animal. */
      npcPose: (name: string, speed: number, ride?: boolean) => { x: number; y: number; z: number } | null;
      /** Filming: how far a camera at `from` can see toward `to` before scenery is in the way (Infinity if clear). */
      viewClear: (from: number[], to: number[]) => number;
      /** Sparky: where he is and what he's doing (null if this level has no dragon). */
      dragon: () => { state: string; x: number; y: number; z: number; perch: number[]; bells: number[][] } | null;
      /** The castle's fun: thrones, the ring course, and what the kid wears and does. */
      castleFun: () => { thrones: { seat: number[]; facing: number }[]; rings: number[][]; passed: number; hat: number; seated: boolean; big: number; facing: number; horse: number[] | null; slides: { board: number[]; end: number[]; len: number }[]; sliding: number | null; fireworks: number[][]; armour: number[][]; stones: number[][]; songAt: number; keys: number[][]; found: number; chest: number[] | null; opened: boolean; peacocks: number[][]; bouncy: { min: number[]; max: number[] }[]; catapults: { pos: number[]; raft: number[]; aim: number[] }[]; catHits: number; bounces: number; oven: { pos: number[]; baking: boolean; ready: boolean } | null; buds: number[][]; bloomed: number; swing: { pivot: number[]; rope: number } | null; swinging: boolean; fishing: { pos: number[]; state: string; kinds: number } | null; sandcastle: { pos: number[]; stage: number; washing: boolean } | null; guide: string | null; season: { kind: string; spot: number[] | null; eggs: number[][]; found: number; lit: boolean } | null; theatre: { pos: number[]; scene: number; story: number } | null };
      /** Onto the highest ground at (x, z), or the floor just below y when given (inside a house). */
      warp: (x: number, z: number, y?: number) => void;
      /** Test hook: park the car somewhere else. */
      placeCar: (x: number, z: number, heading: number) => void;
      sports: (arg?: number | string) => Record<string, unknown> | null;
      trail: (cmd?: string, a?: number, b?: string) => Record<string, unknown> | null;
      derby: (k?: number, s?: number, d?: number) => Record<string, unknown> | null;
      creation: () => Record<string, unknown>;
      helper: () => Record<string, unknown> | null;
      session: () => string | null;
      groundAt: (x: number, z: number) => number | null;
      solidAt: (x: number, z: number) => number | null;
    };
  }
}

const CAM_DIST = 8.2;
const KILL_Y = -12;
const UNLOCKED_KEY = "unlockedLevel";
const BUDDY_EMOJI: Record<string, string> = { bunny: "🐰", birdie: "🐦", turtle: "🐢" };
const P2_JUMP = "Enter";
/** Which recorded song each world plays (anything not listed picks one by its look). */
const SONG_FOR: Record<string, SongId> = {
  "Sunny Meadow": "meadow", "Candy Canyon": "candy", "Rainbow Peak": "jungle", "Castle in the Clouds": "meadow",
  "Toy City": "city", "Frosty Mountain": "snow", "Bubbly Beach": "beach", "Jungle Vines": "jungle",
  "Starlight Peak": "night", "Adventure Island": "island", "Moon Base": "space", "Sunshine City": "city", "Noah's Ark": "meadow", "Jonah and the Big Fish": "beach", "David and Goliath": "meadow", "Paradise Resort": "beach", "Bethlehem": "night",
};
const NET_SEND_EVERY = 4; // fixed steps between state packets (60 Hz / 4 = 15 Hz)
const REMOTE_TIMEOUT = 6; // seconds without a packet before a friend's kid is removed
const BALLOON_FLOAT = 3.5; // seconds a balloon carries a kid upward
const DANCE_KEY = "Digit7";

/** A friend's kid, driven by their network packets. */
interface Remote {
  p: Player;
  /** Their made-up name, as shown on their tag. */
  name: string;
  tag: THREE.Sprite;
  bubble: Bubble;
  seen: number;
  level: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  g: boolean; gl: boolean; r: boolean; f: number; fl: boolean; bg: boolean;
  /** Shown under a friend who is driving / sailing (their ride lives in their own game). */
  car: Car | null;
  /** Which ride they are in ("" when walking). */
  rk: RideKind | "";
  /** What they're sitting on or riding that isn't a car (an index into ACTS, 0 for nothing). */
  a: number;
  /** Sitting (a throne, a horse, a swing) or riding standing up (a zip line, a pole). */
  st: boolean; sr: boolean;
  /** The activity their name tag shows right now. */
  shownA: number;
  /** When they last cheered (so a quick run of rewards is one cheer). */
  yayAt: number;
  pet: Pet;
  trail: Trail;
}

/**
 * What a friend is doing, sent as a number and shown as an icon on their name tag. Their horse,
 * swing or carousel lives in their own game, so without this they'd look like they're floating.
 */
const ACTS = ["", "🐴", "🫏", "🦙", "🐉", "🎈", "👑", "🛝", "🌳", "🎠", "🧸", "🧗", "🚒", "🎠", "🎡", "🚂"] as const;

/** Untrusted number from the network: finite and inside the play space, else 0. */
function num(v: unknown, lim = 500): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0;
}

let session: { dispose: () => void } | null = null;

export function startGame(canvas: HTMLCanvasElement): void {
  stopGame();

  // ── Renderer / scene / camera ────────────────────────────────────────────
  let made: THREE.WebGLRenderer;
  try {
    made = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    mendPaint(made.getContext()); // (before anything is painted: tv.ts)
    document.body.classList.toggle("tv", onXbox);
  } catch (err) {
    // no 3D on this device or browser: the welcome screen says so kindly (index.html), and the
    // title screen's buttons, which would do nothing, are hidden
    console.warn("3D graphics unavailable", err);
    const ui = document.getElementById("ui-overlay");
    if (ui) ui.style.display = "none";
    window.__splashSorry?.();
    return;
  }
  const renderer = made;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // film-style color: bright skies and sunlit walls roll off softly instead of clipping to white
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  // textures seen at a slant (the ground, walls, signs) stay sharp into the distance
  THREE.Texture.DEFAULT_ANISOTROPY = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const pmrem = new THREE.PMREMGenerator(renderer);
  // without a real graphics chip (software rendering), sky lighting costs too much: use plain lights
  const softwareGl = (() => {
    const gl = renderer.getContext();
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return /swiftshader|llvmpipe|software/i.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "");
  })();
  let skyEnv: THREE.WebGLRenderTarget | null = null;

  /** Light every surface with the level's own sky (and reflect it in glass, paint and water). */
  function makeSkyLight(top: number, horizon: number, ground: number): void {
    if (softwareGl) return;
    const geo = new THREE.SphereGeometry(10, 24, 12);
    const pos = geo.getAttribute("position");
    const colors = new Float32Array(pos.count * 3);
    const cTop = new THREE.Color(top), cHor = new THREE.Color(horizon), cGround = new THREE.Color(ground), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i) / 10;
      if (h >= 0) c.copy(cHor).lerp(cTop, Math.pow(h, 0.6));
      else c.copy(cHor).lerp(cGround, Math.min(1, -h * 4));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
    const sky = new THREE.Scene();
    sky.add(new THREE.Mesh(geo, mat));
    skyEnv?.dispose();
    skyEnv = pmrem.fromScene(sky, 0.02);
    scene.environment = skyEnv.texture;
    geo.dispose();
    mat.dispose();
  }

  const scene = new THREE.Scene();
  /** Daylight: strong enough that yellow is yellow and sand is cream (it used to be dimmer, and they came out mustard and khaki). */
  const DAY = { sun: 2.45, hemi: 0.62, env: 0.74 };
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 800); // (far enough for the whole sky from any corner of a world, and from up on the Star Trail)

  const hemi = new THREE.HemisphereLight(0xffffff, 0x88aa66, softwareGl ? 0.85 : 0.45); // (the sky light does the rest)
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff5dd, 1.7);
  sun.position.set(18, 30, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45;
  sun.shadow.camera.bottom = -55;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 130;
  sun.shadow.bias = -0.002;
  sun.target.position.set(0, 0, -22);
  scene.add(sun);
  scene.add(sun.target);

  // ── Systems ──────────────────────────────────────────────────────────────
  const world = new World();
  // the world's still things drawn in a few big batches (a big help on tablets); ?batch=0 to compare
  const batcher = new Batcher();
  batcher.enabled = new URLSearchParams(location.search).get("batch") !== "0";
  scene.add(batcher.group);
  let batchedFor = -1;
  const stars = new Stars();
  const slimes = new Slimes();
  const birds = new Birds();
  const hedgehogs = new Hedgehogs();
  const pickups = new Pickups();
  const chests = new Chests();
  const buddies = new Buddies();
  const car = new Car();
  const boat = new Car("boat");
  const heli = new Car("heli");
  const jet = new Car("jet");
  const spareCars = [new Car("car", 0x2f80ed), new Car("car", 0xffd93d)]; // more cars parked around the bigger worlds
  const scooters = [new Car("scooter", 0xff6bb5), new Car("scooter", 0x2fc4c4), new Car("scooter", 0x8e5be8), new Car("scooter", 0xffa62b)]; // kick scooters parked round the island
  const bikes = [new Car("bike", 0x2f80ed), new Car("bike", 0xff4757), new Car("bike", 0x3fbf6b)]; // bicycles with baskets
  const rides = [car, boat, heli, jet, ...spareCars, ...scooters, ...bikes];
  const RIDE_ICON: Record<RideKind, string> = { car: "🚗", boat: "⛵", heli: "🚁", jet: "✈️", scooter: "🛴", bike: "🚲" };
  const rocket = makeRocket();
  rocket.visible = false;
  const rocketBase = new THREE.Vector3();
  let launchT = -1; // seconds since blast-off began (-1 = on the pad)
  const rings = new Rings();
  const foods = new Foods();
  const soap = new Bubbles();
  let bubbleCheer = false;
  const kites = new Kites();
  const KITE_HAND = new THREE.Vector3();
  const fleet = new Fleet();
  const props = new Props();
  const npcs = new Npcs();
  const traffic = new Traffic();
  const herds = new Herds((x, z) => world.groundAt(x, z, 40)?.y ?? 0);
  /** Pigeons on the city square (cityfun.ts). */
  const pigeons = new Pigeons();
  const scrolls = new Scrolls();
  const scrollsFound = new Set<string>(storage.get<string[]>("scrolls", []));
  const pet = new Pet();
  /** The sparkle trail behind the kid (a Shine Level gift: shine.ts). */
  const trail = new Trail();
  /** Biscuit, the kennel puppy who plays fetch with kids who have no pet of their own. */
  const biscuit = new Pet();
  /** Shoe prints and paw prints in the sand. */
  const prints = new Footprints();
  const pawGap = new Map<Pet, { x: number; z: number; left: boolean }>();
  biscuit.setKind(1);
  const particles = new Particles();
  const dust = new Dust();
  /** Per kid: metres walked since the last footstep puff, and which foot is next. */
  const stepGap = new Map<Player, { d: number; left: boolean }>();
  const jobs = new Jobs(particles);
  const hud = new Hud();
  const audio = new AudioSystem();
  // photo mode: 📸 swings the camera round to face the kid, counts down, then frames a postcard
  const photo = new PhotoMode({
    opened: () => {
      if (!sm.is("playing")) return;
      sm.transition("paused");
      ads.gameplayStop();
      hud.setPlayingUi(false);
    },
    closed: () => resumePlay(),
    sfx: (id) => audio.sfx(id),
  });
  /** The art corner's painting pad: the game waits while a kid paints. */
  let paintedFirst = false;
  const paint = new PaintPad({
    opened: () => {
      if (!sm.is("playing")) return;
      sm.transition("paused");
      ads.gameplayStop();
      hud.setPlayingUi(false);
    },
    closed: (pic) => {
      resumePlay();
      if (!pic) return;
      const e = world.easels[0];
      if (e) {
        audio.sfx("checkpoint");
        particles.burst(e.canvasAt.x, e.canvasAt.y + 0.3, e.canvasAt.z + 0.2, 0xff6bb5, 20, 2.5, 0.8, 5);
        cheerNear(e.spot, 12);
      }
      if (!paintedFirst) {
        paintedFirst = true;
        earn(10);
        hud.setCoins(bank);
        hud.showToast("🎨 What a lovely picture! +10 coins \"And God saw every thing that he had made, and, behold, it was very good.\" (Genesis 1:31)");
      } else hud.showToast("🎨 Your new picture is up on the easel!");
    },
    sfx: (id) => audio.sfx(id),
  });
  paint.onChange = () => { for (const e of world.easels) e.show(paint.canvas); };
  /** A selfie in progress: seconds since 📸 was pressed; `snap` = grab the next rendered frame. */
  let selfie: { t: number; snap: boolean } | null = null;
  /** A sightseeing photo in progress: the sight to frame behind the kid. */
  let sightsee: { name: string; at: THREE.Vector3; look: THREE.Vector3 } | null = null;
  /** Sights photographed on this device (the sightseeing passport). */
  const sights = new Set<string>(storage.get<string[]>("sights", []));
  const SELFIE_BEAT = 0.6; // seconds per countdown number
  const input = new Input(canvas);
  const sm = new GameStateMachine();

  const players: Player[] = [];
  const bubbles: Bubble[] = [];
  const blobs: THREE.Mesh[] = [];
  const blobGeo = new THREE.CircleGeometry(0.5, 20);
  // a soft patch of shade right under the feet, fading out (it was a flat disc with a hard edge)
  const blobTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.45, "rgba(255,255,255,0.6)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x1a2430, map: blobTex, transparent: true, opacity: 0.42, depthWrite: false });

  const quests = new Quests(
    (x, z, y) => world.groundAt(x, z, y)?.y ?? 0,
    (id) => storage.get<string[]>(`quest.${id}`, id === "lambs" ? storage.get<string[]>("lambs", []) : []),
    (id, home) => storage.set(`quest.${id}`, home),
  );
  // the story that runs through everything (story.ts); test links that jump into a level leave it
  // off unless they ask for it with &story=1
  const story = new Story();
  {
    const q = new URLSearchParams(location.search);
    // on for everyone; test links that jump straight to a place (?level=) leave it off unless they ask (story=1), and story=0 turns it off
    story.enabled = q.get("story") === "1" || (!q.has("level") && q.get("story") !== "0");
  }
  scene.add(story.group);
  // Skipper Sue's fishing boat, lost outside the harbour until the Lighthouse shines (lostboat.ts)
  const lostBoat = new LostBoat();
  scene.add(lostBoat.group);
  // "Shine the Light": work the lighthouse's great lamp and guide lost boats home through the fog (beacon.ts)
  const beacon = new Beacon();
  scene.add(beacon.group);
  /** When the round that just finished hands back to ordinary play (-1: not yet). */
  let beaconEndAt = -1;
  // "The Night of the Big Storm": a brand-new story on the island begins with the storm itself (storm.ts)
  const storm = new Storm();
  scene.add(storm.group);
  /** Start the storm once the kid is playing; has the gust taken the lamps yet. */
  let stormPending = false, stormGusted = false;
  /** The real sky, kept while a mood (the beacon's fog, the storm) is showing, to put back afterwards. */
  const moodSave = { on: false, bg: null as THREE.Scene["background"], fog: new THREE.Color(), near: 0, far: 0, sun: 0, hemi: 0, env: 0 };
  /** The mood's sky colour (one Color, reused), and a grey to mix into it. */
  const moodSky = new THREE.Color(), moodGrey = new THREE.Color();

  // gentle rain showers on the outdoor worlds, and the rainbow after (weather.ts)
  const showerRain = new Rain({ drops: 900, fall: 16, wind: 2.4, opacity: 0.5, box: [12, 9, 12], streak: 0.055, width: 0.03, color: 0x8193ad });
  showerRain.mesh.visible = false;
  scene.add(showerRain.mesh);
  /** The camera's right, flat on the ground (the rain's strips turn to face the camera). */
  const camRight = new THREE.Vector3();
  const rainbow = new Rainbow();
  scene.add(rainbow.group);
  const puddles = new Puddles();
  scene.add(puddles.group);
  /** When the puddles start drying up (-1: not yet), and how fast (fullness a second). */
  let puddleDryAt = -1, puddleDry = 1 / 20;
  /** The last little splash under each kid's feet (so running through splashes in time with the steps). */
  const splashAt = new Map<Player, number>();
  /** Clouds gathering before a shower (how grey, 0..0.25), and how grey it was when the rain began. */
  let cloudK = 0, rainK0 = 0;
  // villagers who answer the kid's stickers: follow, run to help, dance along, make friends
  const parade = new Parade<Npc>();
  /** Hide and seek with the villagers following: counting with eyes shut, then looking for them. */
  let seek: { phase: "count" | "seek"; t: number; hiders: { n: Npc; spot: THREE.Vector3; found: boolean; seen: number }[]; hint: number; placed: boolean; sniffAt: number } | null = null;
  /** The kid's pet sniffing out someone still hiding (a hint): where, and until when. */
  let sniff: { x: number; z: number; until: number; found: boolean } | null = null;
  /** Villagers who have already said what they've heard about the kid this visit, and a kind word. */
  const newsSaid = new Set<string>();
  const praiseSaid = new Set<string>();
  /** The kid's game nickname ("Bouncy Bunny": made up from word lists, never a real name). */
  const kidName = () => nameText(profile.name);
  const PET_NAMES = ["", "puppy", "kitten", "duckling", "baby dragon", "husky puppy", "little lamb", "fox", "bunny", "fawn", "dove", "pony", "turtle", "penguin", "alpaca"];
  const HAT_NAMES = ["cap", "crown", "bunny ears", "wizard hat", "flower crown", "knight's helmet", "sun hat", "big bow", "star crown", "cowboy hat", "sunflower hat", "sailor hat", "top hat"];
  /** Copy me! (follow the leader): a friend who's following does a move, and the kid copies it. */
  type CopyMove = "wave" | "star" | "yay" | "dance" | "jump";
  const COPY_MOVES: { m: CopyMove; say: string; btn: number }[] = [
    { m: "wave", say: "👋 Wave!", btn: 0 },
    { m: "star", say: "⭐ Star!", btn: 1 },
    { m: "yay", say: "🎉 Yay!", btn: 4 },
    { m: "dance", say: "💃 Dance!", btn: 6 },
    { m: "jump", say: "⬆️ Jump!", btn: -1 },
  ];
  const COPY_ROUNDS = 6;
  let copy: {
    leaders: Npc[]; round: number; move: CopyMove | null; phase: "intro" | "show" | "wait" | "cheer";
    t: number; got: number; miss: number; again: boolean; last: CopyMove | null; note: string;
  } | null = null;
  /** Catch me! (tag): the friends run off, and the kid chases them and touches each one. */
  let tag: {
    t: number; centre: THREE.Vector3;
    runners: { n: Npc; caught: boolean; chased: number; puff: boolean; re: number; call: number }[];
  } | null = null;
  const TAG_LEN = 75, TAG_RANGE = 22, TAG_GRACE = 1.2, FLEE = 4.8, FLEE_TIRED = 3.7;
  /** The friends' game played last (the game button offers the next one round: 🙈 → 🙌 → 😆). */
  let lastGame: "seek" | "copy" | "tag" | null = null;
  const SEEK_COUNT = 5, SEEK_LEN = 150, SEEK_V = new THREE.Vector3(), SEEK_EYE = new THREE.Vector3();
  const npcBubbles = new Map<Npc, { b: Bubble; g: THREE.Object3D }>();
  /** Little things to do in a moment (villagers answering one after another, not all at once). */
  const queued: { at: number; fn: () => void }[] = [];
  /** What's been explained this visit, when a heart was last given, and how long the kid has been on a ride. */
  const paradeTold = new Set<string>();
  let heartGiftAt = -99, rideWait = 0;
  /** Friends who have said hello this visit (a friend waves the first time the kid comes near), and when we last looked. */
  const greeted = new Set<string>();
  let greetT = 0;
  /** Village life: when someone far off next does something small (a snack, a wave, a chat with a neighbour). */
  let lifeT = 3;
  const CHAT = ["😄 Hello!", "🌸 Lovely day!", "🐟 Big fish today!", "🎵 La la la!", "🍎 Yum!", "☀️ So sunny!", "😂 Ha ha!", "🐶 Cute dog!", "🙏 God is good!", "🎈 Fun!"];
  /** Villagers out visiting a neighbour: who they're visiting (that neighbour stays put for them). */
  const visiting = new Map<Npc, Npc>();
  /**
   * Whose birthday it is today on this level (balloons, and a 🎂 on their name tag); whether they'll
   * tell the kid next time they come near (again after the kid has been away), and the balloons.
   */
  let birthday: Npc | null = null, birthdayArmed = true, birthdayThanked = false, balloons: THREE.Group | null = null;
  let balloonKit: { geo: THREE.SphereGeometry; mats: THREE.MeshStandardMaterial[]; string: THREE.LineBasicMaterial } | null = null;
  /** The kid's pet off to say hello to a villager (and get a pat), and who's had a hello this visit. */
  let petVisit: { n: Npc; t: number; patT: number } | null = null;
  const petHello = new Set<string>(), petPatted = new Set<string>();
  /** The kid standing still: how long, when the next little moment comes, and where they're glancing. */
  let idleT = 0, idleNext = 12, idleCount = 0, idleTurn: number | null = null;
  const idleGlance: { at: THREE.Vector3 | null; until: number } = { at: null, until: 0 };
  const IDLE_V = new THREE.Vector3();
  /** Best friends running over to say hello (a few words when they get there). */
  const bestRun = new Set<Npc>();
  /** When each villager last set off on a visit (nobody pops round twice in a minute or so). */
  const visitedAt = new Map<string, number>();
  let forceVisit = false, visitsOff = false; // (visitsOff: a test switch)
  const PARADE_V = new THREE.Vector3();
  const paradeFrustum = new THREE.Frustum();
  const paradeM = new THREE.Matrix4();
  /** Showers so far this visit, and what each villager last said about the weather (once each, each time). */
  let showerNo = 0;
  const weatherSaid = new Map<string, string>();
  /** When (in `elapsed`) the next shower is due (-1: none here), and how long this one has rained (-1: dry). */
  let showerAt = -1, showerT = -1;
  /** The sky clearing after a shower (s left), when the rainbow comes out (-1: not coming), and when it goes. */
  let clearT = 0, rainbowAt = -1, rainbowEnd = -1;
  /** Villagers putting their umbrellas up (or down), a moment apart. */
  const umbrellaAt = new Map<Player, { at: number; up: boolean }>();
  /** The camera glancing up at a rainbow as it comes out (s into the glance; -1: not), and where it looks. */
  let glanceT = -1;
  const glanceAt = new THREE.Vector3();
  /** What Skipper Sue last called out (state, lamps), so she says it once a visit and again when there's news. */
  let skipperSaid = "", boatToastAt = -1;
  /** Story pages waiting to show (after the moment that brought them has played out). */
  const storyQueue: { card: StoryCard; seen?: string }[] = [];
  let storyQueueAt = 0, storyOpen = false, storyOpenAt = 0, finaleBursts = 0, finaleBurstAt = 0;
  const arrowV = new THREE.Vector3();

  /** Has every lost thing in this quest come home? (saved, so it holds across visits) */
  function questDone(id: string): boolean {
    const def = QUESTS.find((q) => q.id === id);
    if (!def) return false;
    const home = storage.get<string[]>(`quest.${id}`, id === "lambs" ? storage.get<string[]>("lambs", []) : []);
    return def.finds.every((f) => home.includes(f.name));
  }
  const spots = new Spots();
  scene.add(jobs.group, traffic.group, scrolls.group, herds.group, quests.group, pigeons.group);
  scene.add(...spareCars.map((c) => c.group));
  scene.add(...scooters.map((c) => c.group));
  scene.add(...bikes.map((c) => c.group));
  scene.add(stars.group, slimes.group, birds.group, hedgehogs.group, pickups.group, chests.group, buddies.group, car.group, boat.group, heli.group, jet.group, rocket, rings.group, foods.group, kites.group, soap.group, fleet.group, props.group, npcs.group, pet.group, biscuit.group, prints.mesh, particles.points, dust.group, trail.points);

  // ── Run state ────────────────────────────────────────────────────────────
  let levelIdx = 0;
  let score = 0;
  let coinCount = 0;
  // the piggy bank: every coin ever earned, saved in this browser, spent on things like the mansion
  let bank = Math.max(0, Math.floor(storage.get<number>("bank", 0)) || 0);
  // Shine Levels: every coin earned also fills the Shine bar, and each level brings a gift
  const shine = new Shine(bank);
  const shineUi = new ShineUi(() => shineView(), (g) => wearGift(g), (g) => buyGift(g), (t) => hud.readAloud(t));
  shineUi.set(shine.progress());
  const owned = new Set<string>(storage.get<string[]>("owned", []));
  let jobsDone = Math.max(0, Math.floor(storage.get<number>("jobsDone", 0)) || 0);
  let quitArmed = -100; // when the kid last asked their boss about an unfinished job
  let rideHintAt = -100;

  let yaySent = -100;
  function earn(n: number): void {
    coinCount += n;
    bank += n;
    storage.set("bank", bank);
    const ups = shine.add(n);
    if (ups.length) shineUp(ups);
    shineUi.set(shine.progress());
    // a big reward means something was finished: friends nearby see a cheer
    if (n >= 10 && net && elapsed - yaySent > 4) {
      yaySent = elapsed;
      net.send({ t: "yay", L: levelIdx });
    }
  }
  let levelStartScore = 0;
  let hearts = 3;
  let maxHearts = 3;
  let timer = 0;
  let lastShownSecond = -1;
  let lastMagnetSecond = -1;
  let magnetTimer = 0;
  let camYaw = 0;
  let camPitch = 0.42;
  let titleOrbit = 0;
  let shake = 0;
  let elapsed = 0;
  let pendingJump = false;
  let pendingJump2 = false;
  let portalHintCooldown = 0;
  let leashTimer = 0;
  let disposed = false;
  const profile = loadProfile();
  // gifts and treats only once they're really theirs
  if (!shine.has("hat", profile.hat)) profile.hat = 0;
  if (!shine.has("pet", profile.pet)) profile.pet = 1;
  if (!shine.has("trail", profile.trail)) profile.trail = 0;
  trail.setKind(profile.trail);
  let net: Net | null = null;
  let connecting = false;
  let onlineMenuOpen = false;
  let dressOpen = false;
  // verses picked by a grown-up (lesson.ts): this device's plan, or the class room we're in
  const plan = loadPlan();
  const memorized = loadMemorized();
  const doneNow = new Set<string>(); // verse refs typed from memory since the page opened
  let roomPicks: number[] | null = null;
  /** The class's typed-in verses: the teacher's own, or (for a kid) the ones from the class link. */
  let roomOwn: Verse[] = [];
  let classHost = false;
  /** Verses from a class link this page was opened with (?class=…). */
  const linkPlan = planFromLink(location.search);
  /** A leader's link asked for this (sessions.ts): the title screen's big button starts it, the first time. */
  let askedFor = sessionFromLink(location.search);
  hud.setSession(askedFor);
  let teachOpen = false;
  let gateFor: "teach" | "progress" = "teach";
  /** Seconds this kid has played (all time, on this device): for the grown-ups' page. */
  let playSecs = Math.max(0, Number(storage.get<number>("playSecs", 0)) || 0);
  let playSaveT = 0;
  let cloudT = 120;
  // (and when the game is put away: one last copy)
  const cloudAway = () => { if (document.visibilityState === "hidden" && cloud.on) { storage.set("playSecs", Math.round(playSecs)); void cloud.push(false, true).catch(() => {}); } };
  document.addEventListener("visibilitychange", cloudAway);
  let bookOpen = false;
  // travel: places a verse has opened (saved), and the gate's menu
  const HUB = "Adventure Island";
  const places = new Set<string>([HUB, ...storage.get<string[]>("places", [])]);
  let travelOpen = false;
  let gamesOpen = false; // (Sports Day's list of games)
  let stationArmed = false;
  let gate: { question: string; answer: number } | null = null;
  /** Teacher's scoreboard: who is in the class and which class verses they've typed from memory. */
  const board = new Map<string, { name: string; done: Set<number>; here: boolean }>();
  let humansPending = false;
  let sendTick = 0;
  const remotes = new Map<string, Remote>();
  const respawn = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  const camDesired = new THREE.Vector3();
  const scratch = new THREE.Vector3();

  hud.setMuted(audio.muted);
  hud.setBest(highScore.get());
  hud.setKidName(nameText(profile.name));
  hud.setEasy(profile.easy);

  // ── Graphics: Ultra HD, best, or simple for older tablets and school laptops ─────────────────
  // Ultra HD draws more dots than the screen has and blends them down (up to 3840 × 2160 in all), so
  // edges are smooth and small things are sharp, with finer shadows. Best draws the screen's own dots.
  // Simple draws fewer, with cheaper shadows.
  // On "auto" the game watches how smoothly it runs in the first moments of play. If it struggles it
  // quietly goes to simple; if it runs easily on an ordinary screen it tries Ultra HD, and keeps it
  // only if it still runs smoothly (remembered for this device). Screens that pack two dots or more
  // into one (tablets, phones, newer laptops) are sharp already, so auto leaves their battery alone.
  // ?gfx=simple|best|uhd tries one without saving it; ?gfxstep=1 lets auto step up in a test.
  type Tier = "simple" | "best" | "uhd";
  const gfxQuery = new URLSearchParams(location.search);
  const gfxParam = gfxQuery.get("gfx");
  let gfxPref: "auto" | Tier = gfxParam === "simple" || gfxParam === "best" || gfxParam === "uhd" ? gfxParam : profile.graphics;
  let gfxTier: Tier = "best";
  const UHD_DOTS = 3840 * 2160;
  // (a console's browser has far less memory than a computer's, and closes a page that takes too much: it stays light)
  const mayStepUp = !softwareGl && !onXbox && window.devicePixelRatio < 2 && (!navigator.webdriver || gfxQuery.has("gfxstep"));
  const ratioFor = (tier: Tier): number => {
    const dpr = window.devicePixelRatio || 1;
    if (onXbox) return Math.min(dpr, Math.sqrt((tier === "simple" ? 1280 * 720 : 1920 * 1080) / Math.max(1, window.innerWidth * window.innerHeight)));
    if (tier === "simple") return Math.min(dpr, 1);
    const own = Math.min(dpr, 2);
    if (tier === "best") return own;
    const most = Math.sqrt(UHD_DOTS / Math.max(1, window.innerWidth * window.innerHeight));
    return Math.max(own, Math.min(3, Math.max(2, dpr * 1.5), most));
  };
  const fitCanvas = () => {
    renderer.setPixelRatio(ratioFor(gfxTier));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  const applyGraphics = (tier: Tier) => {
    gfxTier = tier;
    fitCanvas();
    const size = tier === "simple" ? 1024 : tier === "best" ? 2048 : Math.min(4096, renderer.capabilities.maxTextureSize);
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    const type = tier === "simple" ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    if (renderer.shadowMap.type !== type) {
      renderer.shadowMap.type = type;
      scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) for (const mm of Array.isArray(m) ? m : [m]) mm.needsUpdate = true; });
    }
    hud.setGraphics(gfxPref, gfxTier);
  };
  /** Where to begin: what was chosen, or on auto the best this device has shown it can do. */
  const firstTier = (): Tier => gfxPref !== "auto" ? gfxPref : softwareGl || onXbox ? "simple" : mayStepUp && storage.get<string>("gfxTop", "") === "uhd" ? "uhd" : "best";
  applyGraphics(firstTier());
  // the smoothness check: frame times over 8 seconds of play (4 when trying Ultra HD)
  // (the first 2 seconds of play are still loading, so only the seconds after them count)
  // (`before`: how it ran at Best, to judge what Ultra HD costs)
  const gfxWatch = { warm: 0, t: 0, frames: 0, last: 0, done: false, before: 0 };
  const watchGraphics = () => {
    if (gfxWatch.done || gfxPref !== "auto" || gfxTier === "simple" || !sm.is("playing") || document.hidden) { gfxWatch.last = 0; return; }
    const now = performance.now();
    const dt = gfxWatch.last ? now - gfxWatch.last : 0;
    gfxWatch.last = now;
    if (!dt || dt > 500) return;
    if (gfxWatch.warm < 2000) { gfxWatch.warm += dt; return; }
    gfxWatch.t += dt;
    gfxWatch.frames++;
    if (gfxWatch.t <= (gfxTier === "uhd" ? 4000 : 8000)) return;
    const fps = gfxWatch.frames / (gfxWatch.t / 1000);
    const again = () => Object.assign(gfxWatch, { warm: 1000, t: 0, frames: 0, last: 0, done: false });
    if (gfxTier === "uhd") {
      // kept if it is still smooth and costs little: a busy world can be a touch under full speed either way
      const ok = fps >= 42 && fps >= gfxWatch.before * 0.87;
      storage.set("gfxTop", ok ? "uhd" : "best");
      if (ok) gfxWatch.done = true;
      else { applyGraphics("best"); again(); }
    } else if (fps < 32) { gfxWatch.done = true; applyGraphics("simple"); }
    else if (fps >= 45 && mayStepUp && storage.get<string>("gfxTop", "") !== "best") { applyGraphics("uhd"); again(); gfxWatch.before = fps; }
    else gfxWatch.done = true;
  };
  setTeachButton(plan, linkPlan ? linkPlan.picks.length + linkPlan.own.length : 0);
  hud.buildOutfits(OUTFITS.map((o) => o.jacket), profile.outfit, (i) => {
    profile.outfit = i;
    saveProfile(profile);
    hud.setChoice("outfits", i);
    previewKid();
    audio.sfx("ui");
  });
  /** A gift that isn't theirs yet, tapped on the dress-up screen: say how to get it. */
  const lockedTip = (kind: GiftKind, i: number): boolean => {
    if (shine.has(kind, i)) { hud.dressTip(""); return false; }
    const g = shine.gift(kind, i);
    audio.sfx("ui");
    if (g?.price) {
      hud.dressTip(`🛍️ ${g.icon} ${g.name} is in the Treasure Shop for ◉ ${g.price}.`);
      shineUi.open();
    } else hud.dressTip(`🔒 ${g?.icon ?? ""} ${g?.name ?? "This one"} is a gift at ✨ Shine Level ${g?.level ?? "?"}. Earn coins to get there!`);
    return true;
  };
  const markLocks = () => {
    hud.setLocks("hats", (i) => shine.badge("hat", i));
    hud.setLocks("pets", (i) => shine.badge("pet", i));
    hud.setLocks("trails", (i) => shine.badge("trail", i));
  };
  hud.buildHats(HATS, profile.hat, (i) => {
    if (lockedTip("hat", i)) return;
    profile.hat = i;
    saveProfile(profile);
    hud.setChoice("hats", i);
    previewKid();
    audio.sfx("ui");
  });
  hud.buildSkins(SKINS, profile.skin, (i) => {
    profile.skin = i;
    saveProfile(profile);
    hud.setChoice("skins", i);
    previewKid();
    audio.sfx("ui");
  });
  // the rest of the wardrobe: each row saves its choice and rebuilds the preview kid
  const wardrobe = (box: string, key: "body" | "hair" | "hairColor" | "glasses" | "clothes") => (i: number) => {
    profile[key] = i;
    saveProfile(profile);
    hud.setChoice(box, i);
    previewKid();
    audio.sfx("ui");
  };
  hud.buildLabels("bodies", BODIES, profile.body, wardrobe("bodies", "body"));
  hud.buildLabels("clothes", CLOTHES, profile.clothes, wardrobe("clothes", "clothes"));
  hud.buildLabels("hairstyles", HAIR_STYLES, profile.hair, wardrobe("hairstyles", "hair"), true);
  hud.buildColors("haircolors", HAIR_COLORS, profile.hairColor, wardrobe("haircolors", "hairColor"));
  hud.buildLabels("glasses", GLASSES, profile.glasses, wardrobe("glasses", "glasses"));
  hud.buildPets(PETS, profile.pet, (i) => {
    if (lockedTip("pet", i)) return;
    profile.pet = i;
    saveProfile(profile);
    hud.setChoice("pets", i);
    fetchStick.drop();
    pet.setKind(i);
    pet.snapTo(players[0].pos.x, players[0].pos.y, players[0].pos.z);
    pet.cheer();
    audio.sfx(i === 0 ? "ui" : "pet");
  });
  hud.buildLabels("trails", TRAILS, profile.trail, (i) => {
    if (lockedTip("trail", i)) return;
    profile.trail = i;
    saveProfile(profile);
    hud.setChoice("trails", i);
    trail.setKind(i);
    const k = players[0];
    if (k) trail.burst(k.pos.x, k.pos.y, k.pos.z);
    audio.sfx("ui");
  });
  markLocks();

  /** What the Shine book shows. */
  function shineView(): ShineView {
    const p = shine.progress();
    const wearing = (g: Gift) => (g.kind === "hat" ? profile.hat : g.kind === "pet" ? profile.pet : profile.trail) === g.index;
    return {
      ...p, coins: bank,
      gifts: GIFTS.map((g) => ({ gift: g, has: shine.has(g.kind, g.index), wearing: wearing(g) })),
      verse: LIGHT_VERSES[Math.max(0, p.level - 2) % LIGHT_VERSES.length],
      stats: adventureStats(),
      friends: (() => {
        const best = storage.get<string[]>("bestFriends", []);
        const all = storage.get<string[]>("friends", []);
        const known = new Set(favKnown()), plays = storage.get<Record<string, number>>("friendPlays", {}), mem = friendMemory(), homes = friendHomes(), now = Date.now();
        const card = (name: string, b: boolean): ShineFriend => ({
          name, best: b,
          fav: known.has(name) ? favouriteOf(name) : null,
          games: plays[name] ?? 0,
          last: mem[name] ? GAME_NAMES[mem[name].game] ?? null : null,
          letters: letters.filter((l) => l.from === name && l.at <= now).length,
          home: homes[name] ?? null,
          birthday: sm.is("playing") && birthday?.def.name === name,
        });
        return [...best.map((name) => card(name, true)), ...all.filter((n) => !best.includes(n)).map((name) => card(name, false))];
      })(),
    };
  }

  /** The kid's adventures so far, for the Shine book: lamps, friends, rainbows, splashes and more. */
  function adventureStats(): ShineView["stats"] {
    const n = (key: string) => Math.max(0, Math.floor(storage.get<number>(key, 0)) || 0);
    const friends = storage.get<string[]>("friends", []).length;
    const daily = storage.get<{ stars?: number }>("dailyChallenge", {}).stars ?? 0;
    return [
      { icon: "🪔", n: story.lit, of: 9, label: "lamps home" },
      { icon: "❤️", n: friends, label: friends === 1 ? "friend" : "friends" },
      { icon: "💖", n: storage.get<string[]>("bestFriends", []).length, label: storage.get<string[]>("bestFriends", []).length === 1 ? "best friend" : "best friends" },
      { icon: "🌈", n: n("rainbows"), label: n("rainbows") === 1 ? "rainbow" : "rainbows" },
      { icon: "💦", n: n("splashes"), label: "big splashes" },
      { icon: "🙈", n: n("hideSeek"), label: "hide and seek" },
      { icon: "🙌", n: n("copyGames"), label: "Copy me" },
      { icon: "😆", n: n("tagGames"), label: "Catch me" },
      { icon: "🎂", n: n("birthdays"), label: "birthdays" },
      { icon: "🐾", n: tricksKnown(), of: TRICKS.length, label: "pet tricks" },
      { icon: "📬", n: letters.filter((l) => l.at <= Date.now()).length, label: "letters" },
      { icon: "💌", n: letters.filter((l) => l.reply).length, label: "letters answered" },
      { icon: "😊", n: favKnown().length, label: "favourite things" },
      { icon: "🤗", n: storage.get<number>("cheeredUp", 0), label: "cheered up" },
      { icon: "🏅", n: storage.get<number>("sportsDays", 0), label: storage.get<number>("sportsDays", 0) === 1 ? "sports day" : "sports days" },
      { icon: "🥇", n: storage.get<number>("sportsGold", 0), label: "gold medals" },
      { icon: "🐾", n: creation.met, label: creation.met === 1 ? "creature met" : "creatures met" },
      { icon: "💛", n: storage.get<{ kinds?: number }>("dailyChallenge", {}).kinds ?? 0, label: "kind days" },
      { icon: "⛵", n: n("beaconTotal"), label: "boats home" },
      { icon: "🧰", n: jobsDone, label: "jobs done" },
      { icon: "⭐", n: daily, label: "Daily Stars" },
      { icon: "🏰", n: CASTLE_STICKERS.filter((x) => book.has(x.id)).length, of: CASTLE_STICKERS.length, label: "castle stickers" },
    ];
  }

  /** Put on a gift (or bring a pet along), from the celebration card or the Shine book. */
  function wearGift(g: Gift): void {
    if (!shine.has(g.kind, g.index)) return;
    const k = players[0];
    if (g.kind === "hat") {
      profile.hat = g.index;
      k?.setHat(g.index);
      hud.setChoice("hats", g.index);
    } else if (g.kind === "pet") {
      profile.pet = g.index;
      fetchStick.drop();
      pet.setKind(g.index);
      if (k) pet.snapTo(k.pos.x, k.pos.y, k.pos.z);
      pet.cheer();
      hud.setChoice("pets", g.index);
    } else {
      profile.trail = g.index;
      trail.setKind(g.index);
      hud.setChoice("trails", g.index);
      if (k) trail.burst(k.pos.x, k.pos.y, k.pos.z);
    }
    saveProfile(profile);
    audio.sfx(g.kind === "pet" ? "pet" : "unlock");
    hud.showToast(g.kind === "pet" ? `${g.icon} Your ${g.name.toLowerCase()} is with you now!` : g.kind === "trail" ? `${g.icon} Your ${g.name.toLowerCase()} is on! Run and see!` : `${g.icon} You're wearing the ${g.name.toLowerCase()}!`);
  }

  /** The Treasure Shop: coins earned by playing buy a treat (never real money). */
  function buyGift(g: Gift): boolean {
    const price = g.price ?? 0;
    if (!price || shine.has(g.kind, g.index) || bank < price) return false;
    bank -= price;
    storage.set("bank", bank);
    hud.setCoins(bank);
    shine.buy(g.kind, g.index);
    markLocks();
    audio.sfx("chest");
    wearGift(g);
    hud.showToast(`🛍️ You bought the ${g.icon} ${g.name}! Thank you for shopping at the Treasure Shop!`);
    return true;
  }

  let shineLater: LevelUp[] | null = null;
  /** A new Shine Level: fireworks, the gift, and a verse about light. */
  function shineUp(ups: LevelUp[]): void {
    const up = ups[ups.length - 1];
    markLocks();
    if (partyOn()) { shineLater = ups; return; } // (not over the winners' mats: when Sports Day is done)
    shineUi.celebrate(up);
    hud.readAloud(`Shine Level ${up.level}! ${up.gift ? `You got the ${up.gift.name}! Tap to wear it.` : ""} ${up.verse}`);
    audio.sfx("fireworks");
    const k = players[0];
    if (k) {
      particles.burst(k.pos.x, k.pos.y + 1.3, k.pos.z, 0xffe066, 34, 3.6, 1.1, 2.5);
      particles.burst(k.pos.x, k.pos.y + 1.3, k.pos.z, 0xffffff, 18, 2.6, 1.0, 2.5);
      trail.burst(k.pos.x, k.pos.y, k.pos.z, 30);
      k.dance();
    }
    pet.cheer();
  }
  // the last button in the sticker bar is the dance move
  hud.buildStickers([...STICKERS.map((st) => st.emoji), "💃"], (i) => (i < STICKERS.length ? sendSticker(i) : danceNow()));

  /** Live preview of a new outfit / skin / hat on the dress-up screen. */
  function previewKid(): void {
    if (!sm.is("title")) return;
    makePlayers(false);
    players[0].respawn(world.spawn.x, world.spawn.y, world.spawn.z);
    players[0].invuln = 0;
    if (stage) players[0].pos.copy(stage.stand);
    players[0].dance();
    stage?.cheer();
  }

  // ── the title screen's own place (titlestage.ts): the kid on a flowery hill, with the Lighthouse across the bay ──
  let stage: TitleStage | null = null, stageOn = false;
  let stageFog: THREE.Fog | THREE.FogExp2 | null = null;
  /** The part of the screen no card covers (where the kid goes), and how far off the camera is: eased, so it glides. */
  const hero = { t: 0, x: 0, y: 0, d: 0, wx: 0, wy: 0, wd: 7, snap: true };
  const HERO_FOV = 34;
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  /** Where the kid can stand in the picture: beside, or above, the card that is open. */
  function heroRoom(): void {
    const W = window.innerWidth, H = window.innerHeight;
    const card = document.querySelector<HTMLElement>(dressOpen ? ".dress-panel" : ".title-panel");
    const r = card?.getBoundingClientRect();
    if (!r || r.width === 0) { hero.wx = W / 2; hero.wy = H * 0.55; hero.wd = 7; return; }
    const logo = dressOpen ? null : document.getElementById("title-logo")?.getBoundingClientRect();
    const top = logo && logo.bottom < r.top + 4 && logo.width > W * 0.5 ? logo.bottom : 0; // (a phone held upright: the name is above, the card below, the kid between)
    const rooms = [
      { x: r.right, y: 0, w: W - r.right, h: H }, { x: 0, y: 0, w: r.left, h: H }, { x: 0, y: top, w: W, h: r.top - top },
    ];
    const size = (o: { w: number; h: number }) => Math.min(o.h * (dressOpen ? 0.78 : 0.6), o.w * (dressOpen ? 1.15 : 0.95));
    const best = rooms.reduce((a, b) => (size(b) > size(a) ? b : a));
    const tall = Math.max(70, size(best)); // how tall the kid is drawn (pixels)
    hero.wx = best.x + best.w * (best.w > W * 0.5 && !dressOpen ? 0.45 : 0.5);
    hero.wy = best.y + best.h * (dressOpen ? 0.52 : 0.6);
    hero.wd = THREE.MathUtils.clamp((1.72 * H) / (2 * Math.tan(THREE.MathUtils.degToRad(HERO_FOV / 2)) * tall), 3.2, 13);
  }
  /** One step of the title screen. False when it isn't there (or has just been left). */
  function titleStep(dt: number): boolean {
    if (!sm.is("title")) {
      // off to play: everything back as the worlds expect it
      stageOn = false;
      world.group.visible = true;
      camera.clearViewOffset();
      camera.fov = 60;
      camera.updateProjectionMatrix();
      if (stage) {
        stage.group.visible = false;
        if (scene.fog === stage.fog) scene.fog = stageFog;
        for (const p of players) if (p.pos.y > stage.stand.y - 8) p.respawn(world.spawn.x, world.spawn.y, world.spawn.z);
      }
      return false;
    }
    if (!stage) stage = new TitleStage(scene, isDusk(), gfxTier !== "simple" && !softwareGl, softwareGl, { geo: blobGeo, mat: blobMat });
    if (!stageOn) { stageOn = true; hero.snap = true; heroWaveT = 1.2; }
    stage.group.visible = true;
    world.group.visible = false;
    if (scene.fog !== stage.fog) {
      // (just arrived, or the level underneath was built again)
      stageFog = scene.fog;
      scene.fog = stage.fog;
      sun.color.setHex(stage.dusk ? 0xffc08a : 0xfff0d2);
      sun.intensity = stage.dusk ? 2.1 : 2.6;
      if (stage.dusk) { hemi.color.setHex(0xffd2b8); hemi.groundColor.setHex(0x7a6a88); }
    }
    stage.setLamps(story.enabled ? story.lit : TITLE_LAMPS, !story.enabled || story.finished);
    stage.update(dt, elapsed, dressOpen);
    const k = players[0], at = stage.stand;
    k.pos.copy(at);
    k.facing = 0;
    k.group.rotation.y = 0;
    k.applyRemote(dt, at.x, at.y, at.z, 0, 0, 0, true, false, false, 0, false);
    if (!dressOpen && (heroWaveT -= dt) <= 0) { heroWaveT = 5 + Math.random() * 4; k.reach(null, "wave"); k.feel("happy", 2.5); }
    if ((hero.t -= dt) <= 0 || hero.snap) { hero.t = 0.2; heroRoom(); }
    const e = hero.snap ? 1 : Math.min(1, dt * 5);
    hero.snap = false;
    hero.x += (hero.wx - hero.x) * e;
    hero.y += (hero.wy - hero.y) * e;
    hero.d += (hero.wd - hero.d) * e;
    const a = calm?.matches ? 0 : dressOpen ? Math.sin(elapsed * 0.6) * 0.45 : Math.sin(elapsed * 0.3) * 0.09;
    camera.position.set(at.x + Math.sin(a) * hero.d, at.y + (dressOpen ? 1.2 : 1.3), at.z + Math.cos(a) * hero.d);
    camera.lookAt(camTarget.set(at.x, at.y + 0.86, at.z));
    // (the picture is slid sideways rather than the camera turned, so nothing leans)
    const W = window.innerWidth, H = window.innerHeight;
    camera.fov = HERO_FOV;
    camera.setViewOffset(W, H, W / 2 - hero.x, H / 2 - hero.y, W, H);
    aimSun(at.x, at.y, at.z);
    return true;
  }

  /** The ride a kid is sitting in, or null. */
  function rideOf(p: Player): Car | null {
    return rides.find((v) => v.group.visible && v.has(p)) ?? null;
  }

  /** The closest ride a walking kid can reach (the boat is boarded from the dock, so it reaches further). */
  function rideInReach(): { ride: Car; kid: Player } | null {
    let best: { ride: Car; kid: Player } | null = null;
    let bestD = Infinity;
    for (const v of rides) {
      if (!v.group.visible) continue;
      const reach = v.kind === "car" ? 2.4 : v.kind === "scooter" || v.kind === "bike" ? 1.6 : 3.6;
      for (const p of players) {
        if (p.riding) continue;
        const d2 = v.pos.distanceToSquared(p.pos);
        if (d2 < reach * reach && d2 < bestD) { bestD = d2; best = { ride: v, kid: p }; }
      }
    }
    return best;
  }

  // ── Animal and Ferris-wheel rides ────────────────────────────────────────
  /** Kids on an animal's back or in a Ferris-wheel gondola (the Car rides keep their own seats). */
  const mounts = new Map<Player, "animal" | "dragon" | "balloon" | "throne" | "slide" | "swing" | "roundabout" | "seesaw" | "zip" | "pole" | "carousel" | "train" | { cab: number; turned: number; down: boolean }>();
  /** Kids wearing the throne's crown: the hat they had before (it comes back when they leave the castle). */
  const crowned = new Map<Player, { hat: number; x: number; z: number }>();
  /** Kids whooshing down a helter-skelter: how far along (metres) and how fast. */
  const swinging = new Map<Player, { sw: World["swings"][number]; t: number; amp: number }>();
  const sliding = new Map<Player, { path: THREE.CatmullRomCurve3; len: number; s: number; v: number; play: boolean }>();
  /** Kids on a playground roundabout (which handle they hold, how long they've been on) or seesaw. */
  const spinning = new Map<Player, { rb: World["roundabouts"][number]; h: number; t: number; laps: number; was: number }>();
  const seesawing = new Map<Player, { ss: World["seesaws"][number]; t: number; ups: number; low: boolean }>();
  let playToast = 0;
  /** Kids whizzing down a zip line: how far along (metres) and how fast. */
  const zipping = new Map<Player, { zl: World["ziplines"][number]; s: number; v: number }>();
  let zipFirst = false, wetAt = 0, wetHits = 0, splashFirst = false;
  let mazeDone = false, duckFeeds = 0, quackAt = 0;
  /** Kids sliding down a treehouse's fireman's pole: how far down (metres) and how fast. */
  const poling = new Map<Player, { th: World["treehouses"][number]; y: number; v: number }>();
  /** The tune being played at a bandstand: which instrument, which note next, and when. */
  let playing: { bs: World["bandstands"][number]; k: number; kid: Player; i: number; next: number } | null = null;
  const played = new Set<number>();
  let bandDone = false, treeTopFirst = false;
  /** Kids on a carousel horse: which carousel and horse, how long on, and how far it's turned since. */
  /** Kids on the train: which seat, which station they got on at. */
  const trainRiding = new Map<Player, { seat: number; from: number; t: number }>();
  let trainDone = false, trainTooted = false;
  let turtlesDone = false, gullTold = false, dolphinsSeen = false;
  /** The garden: picks (for the verses), the first watering, and the welcome back. */
  let gardenPicks = 0, wateredOnce = false, gardenNewsAt = 0, titleGardenT = 0;
  /** City fun: whose turn each shop's line is, flowers in hand, pigeon sounds, the clock's bells. */
  const treatTurn = new Map<string, number>();
  let flowersHeld = false, cooAt = 0, rustleAt = 0, fedOnce = false, chimeHour = -1, chimesLeft = 0, chimeAt = 0;
  const breadVerse = { done: false };

  /** Buy (or get) what a city shop's counter offers. */
  function cityTreat(p: Player, sh: { sign: string; at: THREE.Vector3; look: number }, t: Treat): void {
    if (t.price && bank < t.price) {
      audio.sfx("ui");
      hud.showToast(`${t.icon} That's ◉ ${t.price}. You have ◉ ${bank}. Find coins and do jobs, then come back!`);
      return;
    }
    if (t.price) {
      bank -= t.price;
      storage.set("bank", bank);
      hud.setCoins(bank);
    }
    p.facing = sh.look;
    p.group.rotation.y = p.facing;
    const turn = treatTurn.get(sh.sign) ?? 0;
    treatTurn.set(sh.sign, turn + 1);
    let line = t.lines.length ? t.lines[turn % t.lines.length] : "";
    const eat = () => { p.eat(); audio.sfx("munch"); if (pet.active) pet.cheer(); };
    switch (t.kind) {
      case "speed": eat(); p.speedT = 8; break;
      case "jump": eat(); p.jumpT = 8;
        if (!breadVerse.done) { breadVerse.done = true; line += ` "I am the bread of life." (John 6:35)`; }
        break;
      case "big": eat(); p.bigT = 8; break;
      case "heart": eat(); hearts = Math.min(maxHearts, hearts + 1); hud.setHearts(hearts, maxHearts); break;
      case "float": audio.sfx("whee"); p.startFloat(5); break;
      case "flowers": flowersHeld = true; p.setBouquet(true); audio.sfx("pop"); break;
      case "checkup": hearts = maxHearts; hud.setHearts(hearts, maxHearts); audio.sfx("powerup"); break;
      case "verse": {
        const v = LIBRARY[Math.floor(Math.random() * LIBRARY.length)];
        line = `📖 You open a big Bible at the library and read: "${v.text}" (${v.ref})`;
        hud.readAloud(`${v.text} ${v.ref}`);
        audio.sfx("ui");
        break;
      }
      case "clock": {
        line = `🕰️ The big clock on the Town Hall says ${clockWords(new Date())}. "To every thing there is a season, and a time to every purpose under the heaven." (Ecclesiastes 3:1)`;
        audio.sfx("bell");
        break;
      }
    }
    if (t.price) particles.burst(sh.at.x, sh.at.y + 1.2, sh.at.z, 0xffd93d, 10, 2.5, 0.6, 4);
    hud.showToast(line);
  }
  const TRAIN_SEAT = new THREE.Vector3();
  const carouseling = new Map<Player, { cs: World["carousels"][number]; h: number; t: number; was: number; laps: number }>();
  /** The carousel's music box: which note of "Twinkle, Twinkle" next, and when. */
  let musicBox = { i: 0, next: 0 };
  let carouselFirst = false, carouselStars = false, snowDone = false;
  /** Football and skittles: goals scored, balls waiting to come back, the skittles' state. */
  let goalsScored = 0, strikes = 0, bestRoll = 0;
  /** The orchard: apples a kid is carrying, and whether the cart's been filled. */
  let applesCarried = 0, orchardDone = false, appleToast = 0;
  /** Fetch (one stick at a time) and hopscotch: how far up the squares a kid has hopped. */
  const fetchStick = new FetchStick(scene);
  let fetches = 0, fetchDone = false, hopNext = 0, hopAway = 0, hopDone = false, hopsDone = 0;
  /** Skipping stones (best this visit) and the lemonade stand's thirsty customers. */
  let skipThrows = 0, skipBest = 0, skipDone = false, lemonDone = false, lemonQueue: LemonadeQueue | null = null;
  /** The rock pool (all three found?) and the campfire's marshmallow on a stick (golden ones eaten). */
  let poolDone = false, golden = 0, campDone = false, crabToast = 0;
  const toaster = new Toaster(scene);
  /** Butterflies let go together, paper boats sailed to the flag, and fireflies on golden evenings. */
  let potDone = false, honeyDone = false, eggsDone = false, goatDone = false;
  let flutterDone = false, boatDone = false, fireflies: Fireflies | null = null;
  /** Today's challenge and surprise (Adventure Island only), and the bottle if one's washed up. */
  let daily: Daily | null = null, bottle: Bottle | null = null, dailyToldAt = -1;
  function showDaily(): void {
    hud.setDaily(daily ? { list: daily.card(), surprise: daily.surpriseLine(), stars: daily.stars, kind: daily.kindness ? { icon: daily.kindness.icon, text: daily.kindness.text, done: daily.kindDone } : null } : null);
  }
  /** Where a bottle washes up near (x, z): the dry sand just above the nearest water's edge. */
  function bottleSpot([x, z]: [number, number]): { x: number; y: number; z: number; turn: number } | null {
    const sea = world.def.sea ?? 0;
    let best: { x: number; y: number; z: number; turn: number } | null = null, bd = Infinity;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      for (let d = 0; d < 10; d += 0.2) {
        const g = world.groundAt(x + dx * d, z + dz * d, sea + 3);
        if (g && g.y > sea + 0.02) continue;
        // water: step back onto the sand
        const bx = x + dx * (d - 0.5), bz = z + dz * (d - 0.5);
        const gb = world.groundAt(bx, bz, sea + 3);
        if (gb && gb.y > sea + 0.02 && d < bd) { bd = d; best = { x: bx, y: gb.y, z: bz, turn: -a }; }
        break;
      }
    }
    return best;
  }
  // (tests: where would a bottle wash up on each beach?)
  (window as unknown as { __bottleSpots?: () => unknown }).__bottleSpots = () => BOTTLE_BEACHES.map((b) => bottleSpot(b));
  /** Today's kindness done: +10, and a word of thanks once the kind thing's own message has had its moment. */
  function kindnessDone(): void {
    showDaily();
    earn(10);
    hud.setCoins(bank);
    const tell = (tries: number) => window.setTimeout(() => {
      if (sm.state !== "playing") return;
      if (hud.toastShowing && tries > 0) { tell(tries - 1); return; }
      audio.sfx("checkpoint");
      const p = players[0];
      if (p) particles.burst(p.pos.x, p.pos.y + 1.6, p.pos.z, 0xff9ec7, 16, 2.5, 0.8, 4);
      hud.showToast(`💛 Today's kindness: done! +10 coins "And let us not be weary in well doing." (Galatians 6:9)`);
    }, 2600);
    tell(5);
  }
  /** Can this kindness be done here today? (A pet for tricks; someone whose favourite thing is still a secret.) */
  let heroWaveT = 1.5;
  // ── the Creation Book (creation.ts): creatures to meet, watch and befriend ──
  const creation = new CreationBook();
  const drawCreation = (): void => hud.setCreation(CREATURES.map((c) => ({ id: c.id, icon: c.icon, name: c.name, where: c.where, secret: c.secret, kind: c.kind, steps: c.steps.map((s) => ({ step: s, done: creation.has(c.id, s) })) })));
  /**
   * What the book has to say waits its turn: whatever else is being said (the eggs are hatching! the hens come
   * running!) is read to the end first, and its own messages each get a few seconds.
   */
  const bookSays: string[] = [];
  let bookSaid = "", bookSaidAt = -9;
  function sayBook(): void {
    if (!bookSays.length) return;
    if (hud.toastShowing && (hud.toastLog[hud.toastLog.length - 1] !== bookSaid || elapsed - bookSaidAt < 3.2)) return;
    bookSaid = bookSays.shift()!;
    bookSaidAt = elapsed;
    hud.showToast(bookSaid);
  }
  /** Something new for the book: a coin or two, and a word about it. */
  function creationNews(f: Found | null): void {
    if (!f) return;
    const { c } = f;
    earn(f.all ? 50 : f.whole ? 5 : 2);
    hud.setCoins(bank);
    drawCreation();
    audio.sfx(f.whole ? "win" : f.step === "watch" ? "powerup" : "star");
    const p = players[0];
    particles.burst(p.pos.x, p.pos.y + 1.7, p.pos.z, 0x9be38f, f.whole ? 24 : 12, 3, 0.9, 4);
    if (f.all) { bookSays.push('🐾 The whole Creation Book! +50 coins "And God saw every thing that he had made, and, behold, it was very good." (Genesis 1:31)'); return; }
    const page = f.whole ? ` That's the ${c.name}'s whole page! 🌟` : "";
    if (f.step === "watch") bookSays.push(`${c.icon} ${c.secret}${page}`);
    else if (f.step === "friend") bookSays.push(`${c.icon} You made a friend: the ${c.name}!${page || " It's in your Creation Book 🐾"}`);
    else if (f.first) bookSays.push(`${c.icon} You met the ${c.name}! It's the first page of your Creation Book 🐾. Now stand still and watch it quietly…`);
    else bookSays.push(`${c.icon} You met the ${c.name}!${page || (c.steps.includes("watch") ? " Stand still and watch it quietly to learn its secret." : "")}`);
  }
  const friendOf = (id: CreatureId): void => creationNews(creation.mark(id, "friend"));
  let natureT = 0, peekT = 0;
  let peeked: { id: CreatureId; at: THREE.Vector3 } | null = null;
  /** Which creatures are near a child just now, and how far. */
  function creaturesNear(p: THREE.Vector3): { id: CreatureId; d: number }[] {
    const out: { id: CreatureId; d: number }[] = [];
    const see = (id: CreatureId, x: number, z: number, y = p.y) => { if (Math.abs(y - p.y) < 6) out.push({ id, d: Math.hypot(x - p.x, z - p.z) }); };
    if (herds.count) for (const b of herds.positions()) see(b.kind === "horse_white" ? "horse" : b.kind === "stag" ? "deer" : b.kind === "husky" || b.kind === "shibainu" ? "dog" : b.kind, b.x, b.z);
    for (const o of world.ponds) for (const v of o.ducks()) see("duck", v.x, v.z);
    for (const o of world.henHouses) if (Math.hypot(o.centre.x - p.x, o.centre.z - p.z) < 6) see("hen", o.centre.x + (p.x - o.centre.x) * 0.4, o.centre.z + (p.z - o.centre.z) * 0.4);
    for (const o of world.goatPens) see("goat", o.goat.x, o.goat.z);
    for (const o of world.meadows) for (const f of o.where) see("butterfly", f.at[0], f.at[2]);
    for (const o of world.apiaries) see("bee", o.hive.x, o.hive.z);
    for (const o of world.rockPools) for (const c of o.crabs) if (!c.hidden) see("crab", c.x, c.z);
    for (const v of world.peacocks[0]?.pos ?? []) see("peacock", v.x, v.z, v.y);
    for (const o of world.turtleNests) if (o.stage === "crawling" || o.stage === "hatching") for (const t of o.turtles()) see("turtle", t.at.x, t.at.z);
    for (const o of world.dolphinPods) for (const d of o.dolphins) if (d.at.lengthSq() > 1) out.push({ id: "dolphin", d: Math.hypot(d.at.x - p.x, d.at.z - p.z) });
    if (biscuit.group.visible) see("dog", biscuit.group.position.x, biscuit.group.position.z);
    for (const l of quests.lambsNear()) see("lamb", l.x, l.z);
    if (peeked) see(peeked.id, peeked.at.x, peeked.at.z);
    return out;
  }
  function updateNature(dt: number): void {
    if (peekT > 0 && (peekT -= dt) <= 0) peeked = null;
    if ((natureT += dt) < 0.25) return;
    const step = natureT;
    natureT = 0;
    if (sm.is("playing") && !partyOn()) sayBook();
    const p = players[0];
    const busy = !sm.is("playing") || partyOn() || p.riding || storm.active || beacon.active || !!seek || !!tag || !!copy || !!selfie;
    if (busy) { if (creation.watching) hud.showSeek(null); creation.rest(); return; }
    const was = creation.watching?.c.id;
    const found = creation.look(step, creaturesNear(p.pos), Math.hypot(p.vel.x, p.vel.z) > 0.5 || !p.onGround);
    // a hush while they watch
    if (creation.watching && creation.watching.c.id !== was) hud.showSeek("🤫", `Watching the ${creation.watching.c.name}…`, true, true);
    else if (was && !creation.watching) hud.showSeek(null);
    creationNews(found);
    if (!found && quests.lambHome()) friendOf("lamb");
  }

  // ── Sports Day (sportsday.ts): three party games on the Sports Field ──
  let sports: SportsDay | null = null;
  function makeSports(): void {
    const at = world.def.sportsField;
    if (!at) return;
    const looks = [
      { body: 0, outfit: 2, skin: 3, hair: 6, hairColor: 1, glasses: 0, clothes: 2 },
      { body: 1, outfit: 3, skin: 1, hair: 0, hairColor: 2, glasses: 0, clothes: 2 },
      { body: 0, outfit: 5, skin: 0, hair: 5, hairColor: 3, glasses: 0, clothes: 2 },
    ];
    sports = new SportsDay({
      scene,
      ground: (x, z) => world.groundAt(x, z, 3)?.y ?? 0.3,
      kids: () => players,
      nameOf: (k) => playerName(k),
      makeRival: (i) => { const p = new Player(lookOf(safeLook(looks[i]))); p.setHat(13); return p; },
      say: (text) => hud.showToast(text, true),
      view: (face, front) => { camYaw = face + (front ? 0 : Math.PI); camPitch = front ? 0.25 : 0.42; },
      big: (text, small, little) => hud.showSeek(text, small ?? "", true, little),
      sfx: (id) => audio.sfx(id),
      burst: (x, y, z, color, n = 16) => particles.burst(x, y, z, color, n, 4, 0.9, 5),
      done: (results, games) => {
        // everyone gets a ribbon; the first Sports Day of the day pays best (two children share the
        // coins, so they get the prize of whichever of them did better). One game on its own pays a little.
        const day = new Date().toDateString();
        const whole = games.length > 1;
        const first = whole && storage.get<string>("sportsDay", "") !== day;
        if (whole) storage.set("sportsDay", day);
        // the best medal so far in each game, for the list
        const best = storage.get<Partial<Record<Game, number>>>("sportsBest", {});
        games.forEach((g, i) => { const p = results[0].places[i]; if (p) best[g] = Math.min(best[g] ?? 4, p); });
        storage.set("sportsBest", best);
        dailyNote({ e: "party", games });
        if (games.includes("sheep")) friendOf("lamb");
        const place = Math.min(...results.map((r) => r.place));
        const coins = first ? [20, 15, 12, 10][place - 1] : 3;
        earn(coins);
        hud.setCoins(bank);
        if (whole) storage.set("sportsDays", storage.get<number>("sportsDays", 0) + 1);
        // (the Shine book is player 1's: it counts their own gold medals)
        const gold = results[0].places.filter((p) => p === 1).length + (whole && results[0].place === 1 ? 1 : 0);
        if (gold) storage.set("sportsGold", storage.get<number>("sportsGold", 0) + gold);
        if (pet.active) pet.cheer();
        for (const p of players) p.feel("happy", 6);
        const medal = ["🥇", "🥈", "🥉", "🎗️"][place - 1];
        const nth = ["first", "second", "third", "fourth"];
        const two = results.length > 1;
        const said = !two
          ? (place === 1 ? "you are the champion!" : place === 4 ? "you did your best, and that is what counts!" : `${nth[place - 1]} place. Well played!`)
          : results[0].place === results[1].place ? `${playerName(0)} and ${playerName(1)} came ${nth[place - 1]} together! Well played!`
          : `${playerName(0)} came ${nth[results[0].place - 1]} and ${playerName(1)} came ${nth[results[1].place - 1]}. Well played, both of you!`;
        window.setTimeout(() => {
          if (sm.state !== "playing") return;
          hud.showToast(`${medal} ${whole ? "Sports Day" : GAME_NAME[games[0]]}: ${said} +${coins} coins${first || !whole ? "" : " (the big prize is once a day)"} "So run, that ye may obtain." (1 Corinthians 9:24)`, true);
        }, 3200);
      },
    }, at[0], at[1]);
    // the Star Trail: a board game on a hill in the clouds, high over the field
    starTrail = new StarTrail({
      scene,
      kids: () => players,
      nameOf: (k) => playerName(k),
      athletes: () => sports?.athletes ?? [],
      say: (text) => hud.showToast(text, true),
      big: (text, small, little) => hud.showSeek(text, small ?? "", true, little),
      sfx: (id) => audio.sfx(id),
      burst: (x, y, z, color, n = 16) => particles.burst(x, y, z, color, n, 4, 0.9, 5),
      play: (g, field, then) => {
        sports?.play(g, field, (place) => {
          if (sports) sports.lent = true;
          then(place);
        });
      },
      done: (r) => {
        sports?.home();
        backToSign();
        if (!r) return;
        // the first Star Trail of the day pays best; every star found is two coins
        const day = new Date().toDateString(), first = storage.get<string>("trailDay", "") !== day;
        storage.set("trailDay", day);
        const place = Math.min(...r.places.slice(0, r.stars.length)), stars = r.stars.reduce((a, b) => a + b, 0);
        const coins = (first ? [20, 15, 12, 10][place - 1] : 4) + stars * 2;
        earn(coins);
        hud.setCoins(bank);
        storage.set("trails", storage.get<number>("trails", 0) + 1);
        dailyNote({ e: "trail" });
        for (const p of players) p.feel("happy", 6);
        hud.showToast(`🌟 The Star Trail: +${coins} coins${stars ? ` (${stars} ${stars === 1 ? "star" : "stars"} found)` : ""}! Well played${players.length > 1 ? ", both of you" : ""}!`, true);
      },
    }, at[0], 58, at[1]);
    // the Soapbox Derby: cart races on another hilltop up there (only one of the two is ever out)
    derby = new Derby({
      scene,
      kids: () => players,
      nameOf: (k) => playerName(k),
      athletes: () => sports?.athletes ?? [],
      stick: (k) => (k === 0
        ? { x: THREE.MathUtils.clamp(input.moveX + (players.length > 1 ? 0 : input.move2X), -1, 1), z: THREE.MathUtils.clamp(input.moveZ + (players.length > 1 ? 0 : input.move2Z), -1, 1) }
        : { x: input.move2X, z: input.move2Z }),
      say: (text) => hud.showToast(text, true),
      big: (text, small, little) => hud.showSeek(text, small ?? "", true, little),
      board: (rows) => hud.setRace(rows),
      sfx: (id) => audio.sfx(id),
      burst: (x, y, z, color, n = 16) => particles.burst(x, y, z, color, n, 4, 0.9, 5),
      easy: () => profile.easy,
      done: (r) => {
        sports?.home();
        backToSign();
        if (!r) return;
        const day = new Date().toDateString(), first = storage.get<string>("derbyDay", "") !== day;
        storage.set("derbyDay", day);
        const place = Math.min(...r.places.slice(0, r.stars.length)), stars = r.stars.reduce((a, b) => a + b, 0);
        const coins = (first ? [20, 15, 12, 10][place - 1] : 4) + Math.floor(stars / 3); // (three stars make a coin)
        earn(coins);
        hud.setCoins(bank);
        storage.set("derbies", storage.get<number>("derbies", 0) + 1);
        dailyNote({ e: "derby" });
        // player 1's own best lap, to beat next time
        const was = storage.get<number>("derbyLap", 0), lap = r.laps[0], record = lap > 0 && (!was || lap < was);
        if (record) storage.set("derbyLap", Math.round(lap * 10) / 10);
        for (const p of players) p.feel("happy", 6);
        hud.showToast(`🏁 The Soapbox Derby: +${coins} coins${stars ? ` (${stars} ${stars === 1 ? "star" : "stars"})` : ""}! ${record && was ? `A new best lap: ${lap.toFixed(1)} seconds!` : `Well driven${players.length > 1 ? ", both of you" : ""}!`}`, true);
      },
    }, at[0], 58, at[1]);
  }
  let derby: Derby | null = null;
  function startDerby(): void {
    if (!derby || !sports || derby.active || starTrail?.active || sports.active || !gamesOpen || !sm.is("paused")) return;
    resumePlay();
    sports.lent = true;
    derby.start();
  }
  /** Up on the Star Trail or in the derby: the game itself moves the players. */
  const upThere = (): boolean => !!starTrail?.here || !!derby?.active;
  /** A party game of any kind is on: nothing else should cut in. */
  const partyOn = (): boolean => !!sports?.active || !!starTrail?.active || !!derby?.active;
  let starTrail: StarTrail | null = null;
  /** Back on the ground beside the Sports Field's sign, looking down the field. */
  function backToSign(): void {
    const d = sports?.debug() as { sign: number[] } | undefined;
    if (!d) return;
    players.forEach((p, k) => {
      const x = d.sign[0] + 1.6, z = d.sign[2] + (players.length > 1 ? (k ? 0.8 : -0.8) : 0);
      p.respawn(x, world.groundAt(x, z, 3)?.y ?? 0, z);
      p.invuln = 0;
      p.facing = -Math.PI / 2;
      p.group.rotation.y = -Math.PI / 2;
    });
    camYaw = Math.PI / 2;
    camPitch = 0.42;
    cutTo = true;
  }
  /** The camera goes straight to its place this once, instead of gliding there. */
  let cutTo = false;
  function startBoard(): void {
    if (!starTrail || !sports || starTrail.active || sports.active || !gamesOpen || !sm.is("paused")) return;
    resumePlay();
    sports.lent = true;
    starTrail.start();
  }
  function kindnessCan(id: Kindness["id"]): boolean {
    if (id === "trick") return profile.pet > 0;
    if (id === "fav") { const known = favKnown(); return npcs.items.some((n) => !known.includes(n.def.name)); }
    return true;
  }

  /** Something happened that today's challenge might want. */
  function dailyNote(ev: DailyEvent): void {
    if (!daily || world.def.name !== HUB) return;
    const r = daily.note(ev);
    if (r.kind) kindnessDone();
    if (!r.finished.length) return;
    showDaily();
    const t = r.finished[0];
    earn(5 + (r.all ? 25 : 0));
    hud.setCoins(bank);
    // after the activity's own message has had a moment
    window.setTimeout(() => {
      if (sm.state !== "playing") return;
      const p = players[0];
      if (r.all) {
        audio.sfx("fireworks");
        if (p) particles.burst(p.pos.x, p.pos.y + 1.6, p.pos.z, 0xffd93d, 40, 4, 1.2, 5);
        hud.showToast(`📅 ✅ ${t.text}! That's all of today's challenge! +30 coins and a Daily Star ⭐ "This is the day which the LORD hath made; we will rejoice and be glad in it." (Psalm 118:24)`);
      } else {
        audio.sfx("checkpoint");
        if (p) particles.burst(p.pos.x, p.pos.y + 1.6, p.pos.z, 0x7ccf6a, 16, 2.5, 0.8, 4);
        hud.showToast(`📅 ✅ Challenge: ${t.text}! ${t.yay} +5 coins (${daily!.done} of 3 today)`);
      }
    }, 2600);
  }
  const ballBack = new Map<number, number>();
  const alley = new Map<World["skittleAlleys"][number], { lastFell: number; rollDown: number; byKid: boolean; told: boolean }>();

  function endMounts(): void {
    for (const p of mounts.keys()) { p.riding = false; p.saddle = null; p.seated = false; }
    for (const [p, c] of crowned) p.setHat(c.hat);
    crowned.clear();
    sliding.clear();
    chimeOn.clear();
    keysFound.clear();
    eggsFound.clear();
    thanked = false;
    treeLit = false;
    for (const se of world.seasonals) se.resetEggs();
    chestOpened = false;
    bounceRun.clear();
    bouncedYet = false;
    bounceTen = false;
    catHits = 0;
    ovenWas = false;
    showScene = -1;
    showsSeen = 0;
    gardenDone = false;
    swungYet = false;
    fishKinds.clear();
    fishAll = false;
    fishFirst = false;
    fishWas = "idle";
    scWashAt = 0;
    sandPaid = false;
    for (const p of swinging.keys()) { p.riding = false; p.seated = false; }
    swinging.clear();
    for (const p of [...spinning.keys(), ...seesawing.keys()]) { p.riding = false; p.seated = false; p.standRide = false; p.holdAt = null; }
    spinning.clear();
    seesawing.clear();
    for (const p of zipping.keys()) { p.riding = false; p.standRide = false; p.holdAt = null; }
    zipping.clear();
    zipFirst = false;
    wetHits = 0;
    splashFirst = false;
    mazeDone = false;
    duckFeeds = 0;
    for (const p of poling.keys()) { p.riding = false; p.standRide = false; p.holdAt = null; }
    poling.clear();
    for (const p of carouseling.keys()) { p.riding = false; p.saddle = null; }
    carouseling.clear();
    trainRiding.clear();
    trainDone = false;
    turtlesDone = false;
    dolphinsSeen = false;
    carouselFirst = false;
    goalsScored = 0;
    applesCarried = 0;
    orchardDone = false;
    fetchStick.drop();
    prints.clear();
    pawGap.clear();
    fetches = 0;
    fetchDone = false;
    skipThrows = 0;
    skipBest = 0;
    skipDone = false;
    lemonDone = false;
    lemonQueue?.reset();
    poolDone = false;
    golden = 0;
    campDone = false;
    toaster.stop();
    flutterDone = false;
    boatDone = false;
    potDone = false;
    honeyDone = false;
    eggsDone = false;
    goatDone = false;
    hopNext = 0;
    hopAway = 0;
    hopDone = false;
    hopsDone = 0;
    strikes = 0;
    bestRoll = 0;
    ballBack.clear();
    alley.clear();
    carouselStars = false;
    snowDone = false;
    playing = null;
    played.clear();
    bandDone = false;
    treeTopFirst = false;
    playToast = 0;
    for (const tr of world.treasures) tr.reset();
    songAt = 0;
    songShown = -1;
    mounts.clear();
    world.ferrisSpin = 1;
  }

  /** What a walking kid could climb on right now: an animal or the Ferris wheel. */
  function mountInReach(): { kid: Player; what: "animal" | "ferris" | "dragon" | "balloon" | "throne" | "slide" | "swing" | "roundabout" | "seesaw" | "zip" | "pole" | "carousel" | "train"; icon: string } | null {
    const gate = world.ferrisGate;
    for (const p of players) {
      if (p.riding) continue;
      const kind = herds.count ? herds.mountable(p.pos, 2.3) : null;
      if (kind) return { kid: p, what: "animal", icon: RIDE_EMOJI[kind] ?? "🐴" };
      if (world.dragon?.canBoard(p.pos) && ![...mounts.values()].includes("dragon")) return { kid: p, what: "dragon", icon: "🐉" };
      if (world.balloon?.canBoard(p.pos) && ![...mounts.values()].includes("balloon")) return { kid: p, what: "balloon", icon: "🎈" };
      if (throneNear(p) && ![...mounts.values()].includes("throne")) return { kid: p, what: "throne", icon: "👑" };
      if (slideNear(p)) return { kid: p, what: "slide", icon: "🛝" };
      const swN = swingNear(p);
      if (swN && ![...swinging.values()].some((v) => v.sw === swN)) return { kid: p, what: "swing", icon: swN.play ? "😄" : "🌳" };
      const zl = world.ziplines.find((z) => z.ready() && Math.hypot(p.pos.x - z.board.x, p.pos.z - z.board.z) < 1.3 && Math.abs(p.pos.y - z.board.y) < 0.8);
      if (zl) return { kid: p, what: "zip", icon: "🧗" };
      const th = world.treehouses.find((t) => Math.hypot(p.pos.x - t.pole.top.x, p.pos.z - t.pole.top.z) < 1.3 && Math.abs(p.pos.y - t.pole.top.y) < 0.6);
      if (th && ![...poling.values()].some((v) => v.th === th)) return { kid: p, what: "pole", icon: "🚒" };
      const rbN = roundaboutNear(p);
      if (rbN && ![...spinning.values()].some((v) => v.rb === rbN)) return { kid: p, what: "roundabout", icon: "🎠" };
      const csN = carouselNear(p);
      if (csN && carouselFree(csN, p) >= 0) return { kid: p, what: "carousel", icon: "🎠" };
      const ssN = seesawNear(p);
      if (ssN && !ssN.ride) return { kid: p, what: "seesaw", icon: "🧸" };
      if (trainSeatFor(p) >= 0) return { kid: p, what: "train", icon: "🚂" };
      if (gate && Math.hypot(p.pos.x - gate.x, p.pos.z - gate.z) < 3 && Math.abs(p.pos.y - gate.y) < 2) return { kid: p, what: "ferris", icon: "🎡" };
    }
    return null;
  }

  /** A free seat for a kid on the platform while the train is in (-1 if not). */
  function trainSeatFor(p: Player): number {
    const tr = world.trains[0];
    if (!tr) return -1;
    const at = tr.stoppedAt();
    if (at < 0 || tr.leavesIn() < 0.8) return -1;
    const st = tr.stations[at];
    if (Math.abs(p.pos.x - st.platform.x) > 3.2 || Math.abs(p.pos.z - st.platform.z) > 1.6 || Math.abs(p.pos.y - st.platform.y) > 0.9) return -1;
    const taken = new Set([...trainRiding.values()].map((v) => v.seat));
    let best = -1, bd = Infinity;
    for (let i = 0; i < tr.seats; i++) {
      if (taken.has(i)) continue;
      tr.seat(i, TRAIN_SEAT);
      const d = TRAIN_SEAT.distanceToSquared(p.pos);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /** Off the train onto the platform it's standing at. */
  function trainOff(p: Player): void {
    const tr = world.trains[0];
    const st = trainRiding.get(p);
    trainRiding.delete(p);
    mounts.delete(p);
    p.riding = false;
    p.seated = false;
    const at = tr?.stoppedAt() ?? -1;
    if (!tr || !st || at < 0) return;
    const b = tr.stations[at].board;
    p.pos.set(b.x + (st.seat - 1.5) * 0.7, b.y + 0.05, b.z - 0.1);
    p.vel.set(0, 0, 0);
    p.facing = Math.PI; // facing away from the track
    p.group.rotation.y = p.facing;
    audio.sfx("jump");
  }

  function throneNear(p: Player) {
    return world.thrones.find((t) => Math.hypot(p.pos.x - t.seat.x, p.pos.z - t.seat.z) < 1.7 && Math.abs(p.pos.y - (t.seat.y - 0.6)) < 1) ?? null;
  }

  function swingNear(p: Player) {
    return world.swings.find((s) => Math.hypot(p.pos.x - s.pivot.x, p.pos.z - s.pivot.z) < 1.4 && Math.abs(p.pos.y - (s.pivot.y - s.rope - 0.6)) < 1) ?? null;
  }

  /** Off the swing: it settles, and the kid hops off in front. */
  function swingOff(p: Player): void {
    const st = swinging.get(p);
    swinging.delete(p);
    mounts.delete(p);
    p.riding = false;
    p.seated = false;
    if (!st) return;
    st.sw.set(0);
    p.pos.set(st.sw.pivot.x + st.sw.dir.x * 1.1, st.sw.pivot.y - st.sw.rope - 0.4, st.sw.pivot.z + st.sw.dir.z * 1.1);
    p.vel.set(0, 0, 0);
    audio.sfx("ui");
  }

  function roundaboutNear(p: Player) {
    return world.roundabouts.find((r) => {
      const d = Math.hypot(p.pos.x - r.centre.x, p.pos.z - r.centre.z);
      return d < r.r + 0.9 && Math.abs(p.pos.y - r.centre.y) < 1;
    }) ?? null;
  }
  /** Is this the football or the skittles ball (by where it lives)? */
  function sportsBall(home: THREE.Vector3): boolean {
    return world.goals.some((gl) => Math.hypot(home.x - gl.spot.x, home.z - gl.spot.z) < 1) || world.skittleAlleys.some((sk) => Math.hypot(home.x - sk.start.x, home.z - sk.start.z) < 1);
  }
  /**
   * Where a kick from `at` along (dx, dz) goes: straight at the goal or the head skittle if the kid
   * is roughly facing it (little ones' aim needs a hand), otherwise just the way they kicked.
   */
  function aimKick(at: THREE.Vector3, dx: number, dz: number): { dx: number; dz: number; speed: number } {
    const targets = [...world.goals.map((gl) => [gl.mouth.x - 0.6, gl.mouth.z, 10.5]), ...world.skittleAlleys.map((sk) => [sk.head.x, sk.head.z, 12])];
    let best = 0.75, out = { dx, dz, speed: 9 };
    for (const [tx, tz, sp] of targets) {
      const ax = tx - at.x, az = tz - at.z, ad = Math.hypot(ax, az);
      if (ad > 15 || ad < 0.5) continue;
      const cos = (ax * dx + az * dz) / (ad * (Math.hypot(dx, dz) || 1));
      if (cos > best) { best = cos; out = { dx: ax, dz: az, speed: sp }; }
    }
    return out;
  }
  props.aim = (home, at, dx, dz) => (sportsBall(home) ? aimKick(at, dx, dz) : null);
  function carouselNear(p: Player) {
    return world.carousels.find((c) => {
      const d = Math.hypot(p.pos.x - c.centre.x, p.pos.z - c.centre.z);
      return d > 0.9 && d < c.r + 1.3 && Math.abs(p.pos.y - c.centre.y) < 1;
    }) ?? null;
  }
  /** The free horse nearest this kid on carousel `cs`, or -1 if they're all taken. */
  function carouselFree(cs: World["carousels"][number], p: Player): number {
    const taken = new Set([...carouseling.values()].filter((v) => v.cs === cs).map((v) => v.h));
    return cs.nearest(p.pos, taken);
  }
  /** Off the carousel horse: slide down and step off the edge. */
  function carouselOff(p: Player): void {
    const st = carouseling.get(p);
    carouseling.delete(p);
    mounts.delete(p);
    p.riding = false;
    p.saddle = null;
    if (!st) return;
    st.cs.riders = [...carouseling.values()].filter((v) => v.cs === st.cs).length;
    const a = Math.atan2(p.pos.z - st.cs.centre.z, p.pos.x - st.cs.centre.x);
    const R = st.cs.r + 0.8;
    p.pos.set(st.cs.centre.x + Math.cos(a) * R, st.cs.centre.y, st.cs.centre.z + Math.sin(a) * R);
    p.vel.set(0, 2, 0);
    p.facing = Math.atan2(Math.cos(a), Math.sin(a));
    p.group.rotation.y = p.facing;
    audio.sfx("jump");
  }
  function seesawNear(p: Player) {
    return world.seesaws.find((s) => Math.hypot(p.pos.x - s.seat.x, p.pos.z - s.seat.z) < 1.3 && Math.abs(p.pos.y - s.seat.y) < 1.2) ?? null;
  }
  /** Off the roundabout: let go and step off the edge (a fast spin gives a little stagger outward). */
  function roundaboutOff(p: Player): void {
    const st = spinning.get(p);
    spinning.delete(p);
    mounts.delete(p);
    p.riding = false;
    p.standRide = false;
    p.holdAt = null;
    if (!st) return;
    st.rb.ride = [...spinning.values()].some((v) => v.rb === st.rb);
    const a = Math.atan2(p.pos.z - st.rb.centre.z, p.pos.x - st.rb.centre.x);
    const R = st.rb.r + 0.55;
    p.pos.set(st.rb.centre.x + Math.cos(a) * R, st.rb.centre.y - 0.3, st.rb.centre.z + Math.sin(a) * R);
    p.vel.set(Math.cos(a) * st.rb.spin * 1.2, 2.5, Math.sin(a) * st.rb.spin * 1.2);
    p.facing = Math.atan2(Math.cos(a), Math.sin(a));
    p.group.rotation.y = p.facing;
    audio.sfx("jump");
  }
  /** Off the seesaw: hop off beside the low end. */
  function seesawOff(p: Player): void {
    const st = seesawing.get(p);
    seesawing.delete(p);
    mounts.delete(p);
    p.riding = false;
    p.seated = false;
    if (!st) return;
    st.ss.ride = false;
    p.pos.set(st.ss.seat.x, st.ss.seat.y, st.ss.seat.z + 0.75);
    p.vel.set(0, 0, 0);
    audio.sfx("ui");
  }

  function slideNear(p: Player) {
    return world.slides.find((sl) => Math.hypot(p.pos.x - sl.board.x, p.pos.z - sl.board.z) < 1.6 && Math.abs(p.pos.y - sl.board.y - 0.15) < 1) ?? null;
  }

  function mountUp(m: { kid: Player; what: "animal" | "ferris" | "dragon" | "balloon" | "throne" | "slide" | "swing" | "roundabout" | "seesaw" | "zip" | "pole" | "carousel" | "train" }): void {
    const p = m.kid;
    p.invuln = 0;
    p.group.visible = true;
    if (m.what === "slide") {
      const sl = slideNear(p);
      if (!sl) return;
      p.riding = true;
      p.seated = true;
      p.vel.set(0, 0, 0);
      mounts.set(p, "slide");
      sliding.set(p, { path: sl.path, len: sl.path.getLength(), s: 0, v: 2.5, play: !!sl.play });
      audio.sfx("whee");
      return;
    }
    if (m.what === "swing") {
      const sw = swingNear(p);
      if (!sw) return;
      p.riding = true;
      p.seated = true;
      p.vel.set(0, 0, 0);
      mounts.set(p, "swing");
      swinging.set(p, { sw, t: 0, amp: 0.15 });
      if (!sw.play) sticker("swing");
      audio.sfx("whee");
      if (sw.play) { playHello("😄 Swing high! Push the stick (or a move key) to hop off."); return; }
      if (!swungYet) {
        swungYet = true;
        hud.showToast("🌳 Up, up, up! \"This is the day which the LORD hath made; we will rejoice and be glad in it.\" (Psalm 118:24)");
      }
      return;
    }
    if (m.what === "pole") {
      const th = world.treehouses.find((t) => Math.hypot(p.pos.x - t.pole.top.x, p.pos.z - t.pole.top.z) < 1.3);
      if (!th) return;
      p.riding = true;
      p.standRide = true;
      p.saddle = null;
      p.vel.set(0, 0, 0);
      mounts.set(p, "pole");
      poling.set(p, { th, y: th.pole.top.y, v: 0.5 });
      audio.sfx("whee");
      return;
    }
    if (m.what === "zip") {
      const zl = world.ziplines.find((z) => z.ready() && Math.hypot(p.pos.x - z.board.x, p.pos.z - z.board.z) < 1.3);
      if (!zl) return;
      p.riding = true;
      p.standRide = true;
      p.saddle = null;
      p.vel.set(0, 0, 0);
      mounts.set(p, "zip");
      zipping.set(p, { zl, s: 0, v: 1.2 });
      zl.ride(0);
      audio.sfx("whee");
      if (!zipFirst) {
        zipFirst = true;
        hud.showToast("🧗 Hold on tight… WHEEE! \"They shall mount up with wings as eagles.\" (Isaiah 40:31)");
      }
      return;
    }
    if (m.what === "roundabout") {
      const rb = roundaboutNear(p);
      if (!rb) return;
      // hold the handle nearest to where the kid stands
      const a = Math.atan2(p.pos.z - rb.centre.z, p.pos.x - rb.centre.x);
      let h = 0, best = 9;
      for (let i = 0; i < 4; i++) {
        const ha = (i / 4) * Math.PI * 2 - rb.angle;
        const d = Math.abs(Math.atan2(Math.sin(a - ha), Math.cos(a - ha)));
        if (d < best) { best = d; h = i; }
      }
      p.riding = true;
      p.standRide = true;
      p.saddle = null;
      p.vel.set(0, 0, 0);
      rb.ride = true;
      mounts.set(p, "roundabout");
      spinning.set(p, { rb, h, t: 0, laps: 0, was: rb.angle });
      audio.sfx("whee");
      playHello("🎠 Hold on tight! Round and round we go… push the stick (or a move key) to hop off.");
      return;
    }
    if (m.what === "train") {
      const tr = world.trains[0];
      const seat = trainSeatFor(p);
      if (!tr || seat < 0) return;
      p.riding = true;
      p.seated = true;
      p.vel.set(0, 0, 0);
      mounts.set(p, "train");
      trainRiding.set(p, { seat, from: tr.stoppedAt(), t: 0 });
      audio.sfx("jump");
      const next = tr.stations[(tr.stoppedAt() + 1) % tr.stations.length];
      hud.showToast(onTouch()
        ? `🚂 All aboard for ${next.name}! Tap 🚂 to blow the whistle · push the stick to hop off at a station`
        : `🚂 All aboard for ${next.name}! E blows the whistle · a move key hops off at a station`);
      return;
    }
    if (m.what === "carousel") {
      const cs = carouselNear(p);
      if (!cs) return;
      const h = carouselFree(cs, p);
      if (h < 0) return;
      p.riding = true;
      p.saddle = { speed: 0, phase: 0 };
      p.vel.set(0, 0, 0);
      mounts.set(p, "carousel");
      carouseling.set(p, { cs, h, t: 0, was: cs.angle, laps: 0 });
      if (cs.riders === 0) musicBox = { i: 0, next: elapsed + 0.6 };
      cs.riders++;
      audio.sfx("jump");
      if (!carouselFirst) {
        carouselFirst = true;
        hud.showToast("🎠 Giddy up! Round and round to the music… push the stick (or a move key) to hop off.");
      }
      return;
    }
    if (m.what === "seesaw") {
      const ss = seesawNear(p);
      if (!ss) return;
      p.riding = true;
      p.seated = true;
      p.vel.set(0, 0, 0);
      ss.ride = true;
      mounts.set(p, "seesaw");
      seesawing.set(p, { ss, t: 0, ups: 0, low: true });
      audio.sfx("pet");
      playHello("🧸 Teddy loves the seesaw! Up and down… push the stick (or a move key) to hop off.");
      return;
    }
    if (m.what === "throne") {
      const t = throneNear(p);
      if (!t) return;
      p.riding = true;
      p.seated = true;
      p.vel.set(0, 0, 0);
      p.pos.set(t.seat.x, t.seat.y - 0.45, t.seat.z);
      p.facing = t.facing;
      p.group.rotation.y = t.facing;
      mounts.set(p, "throne");
      if (!crowned.has(p)) crowned.set(p, { hat: p.hat_, x: t.seat.x, z: t.seat.z });
      p.setHat(1);
      audio.sfx("win");
      particles.burst(t.seat.x, t.seat.y + 1.6, t.seat.z, 0xffd93d, 26, 3.5, 1.1, 4);
      particles.burst(t.seat.x, t.seat.y + 1.6, t.seat.z, 0xff6b9d, 18, 3, 1.1, 4);
      cheerNear(p.pos, 14);
      sticker("throne");
      hud.showToast("👑 Hooray for the king or queen of Sunny Castle! Jesus is the King of kings! (Revelation 19:16)");
      return;
    }
    if (m.what === "balloon") {
      const b = world.balloon;
      if (!b) return;
      b.startFlight();
      p.riding = true;
      p.standRide = true;
      p.saddle = null;
      mounts.set(p, "balloon");
      audio.sfx("burner");
      hud.showToast(onTouch()
        ? "🎈 Up, up and away! Look down at the whole island · tap 🎈 to float back down"
        : "🎈 Up, up and away! Look down at the whole island · E to float back down");
      return;
    }
    if (m.what === "dragon") {
      const d = world.dragon;
      if (!d) return;
      d.startTour();
      if (world.thrones.length) sticker("dragon");
      p.riding = true;
      mounts.set(p, "dragon");
      audio.sfx("roar");
      hud.showToast(onTouch() ? "🐉 Hold on tight! Sparky is flying you round the island · tap 🐉 to head home" : "🐉 Hold on tight! Sparky is flying you round the island · E to head home");
      return;
    }
    if (m.what === "animal") {
      const kind = herds.mount(p, 2.3);
      if (!kind) return;
      p.riding = true;
      mounts.set(p, "animal");
      audio.sfx("powerup");
      const name = kind === "donkey" ? "donkey" : kind === "alpaca" ? "alpaca" : "horse";
      window.setTimeout(() => friendOf(name), 4500); // (after they have read how to ride)
      hud.showToast(onTouch() ? `${RIDE_EMOJI[kind]} Giddy-up! Stick rides, push far to gallop · JUMP leaps` : `${RIDE_EMOJI[kind]} Giddy-up! Move keys ride the ${name} · Space leaps · E hops off`);
      return;
    }
    // the Ferris wheel: into the gondola nearest the ground (a friend can share it)
    const shared = [...mounts.values()].find((v) => typeof v === "object");
    const cab = shared && typeof shared === "object" ? shared.cab : world.ferrisLowest();
    p.riding = true;
    mounts.set(p, { cab, turned: 0, down: false });
    audio.sfx("ui");
    hud.showToast("🎡 Up you go! One whole turn · E to come down early");
  }

  /** Off the animal, or ask the Ferris wheel to bring you down. Returns true if this kid was mounted. */
  function mountOff(p: Player): boolean {
    const m = mounts.get(p);
    if (!m) return false;
    if (m === "throne") {
      standUp(p);
      return true;
    }
    if (m === "train") {
      // standing at a station: hop off; on the move: toot toot!
      const tr = world.trains[0];
      if (tr && tr.stoppedAt() >= 0) { trainOff(p); return true; }
      tr?.toot();
      audio.sfx("whistle");
      if (!trainTooted) { trainTooted = true; hud.showToast("🚂 Toot toot! Everyone waves at the train!"); }
      return true;
    }
    if (m === "slide") return true; // no getting off halfway down!
    if (m === "swing") { swingOff(p); return true; }
    if (m === "zip") return true; // hold on till the end!
    if (m === "pole") return true;
    if (m === "roundabout") { roundaboutOff(p); return true; }
    if (m === "seesaw") { seesawOff(p); return true; }
    if (m === "carousel") { carouselOff(p); return true; }
    if (m === "balloon") {
      world.balloon?.hurry();
      hud.showToast("🎈 Letting a little air out… down we float.");
      return true;
    }
    if (m === "dragon") {
      world.dragon?.hurry();
      hud.showToast("🐉 Sparky heads for home…");
      return true;
    }
    if (m === "animal") {
      herds.dismount(p);
      p.riding = false;
      mounts.delete(p);
      audio.sfx("ui");
    } else if (!m.down) {
      m.down = true;
      hud.showToast("🎡 Coming down…");
    }
    return true;
  }

  /** Something a walking kid can do right here with E: a quest thing, an animal to pat, a tree, rock or flower. */
  function useInReach(): { kid: Player; icon: string; label: string; go: () => void; gesture?: Gesture; at?: THREE.Vector3 } | null {
    for (const p of players) {
      if (p.riding) continue;
      const q = quests.actionNear(p.pos);
      if (q) return { kid: p, icon: q.icon, label: q.label, go: () => questEvents(q.act()) };
    }
    {
      // on the Star Trail: a way back down
      if (derby?.active) return { kid: players[0], icon: "🚪", label: "Leave the derby", go: () => derby?.leave() };
      if (starTrail?.here) return { kid: players[0], icon: "🚪", label: "Leave the trail", go: () => starTrail?.leave() };
    }
    {
      // the Sports Field's sign: start Sports Day (one child, or two sharing a device)
      const p = players.find((k) => !k.riding && sports?.atSign(k.pos));
      if (sports && !sports.active && p) {
        return { kid: p, icon: "🎉", label: "Party games", go: () => {
          if (net) { hud.showToast("🎉 Party games can't be played online yet. Two of you can play it on one device!"); return; }
          if (players.some((k, i) => k.riding && !(i === 1 && starOut()))) { hud.showToast("🏅 Hop off first, both of you, and then the party games can start!"); return; }
          openGames();
        } };
      }
    }
    {
      // at the top of the lighthouse, once it shines again: work the great lamp
      const p = players[0], lh = beaconHouse();
      if (lh && !p.riding && !beacon.active && Math.hypot(p.pos.x - lh.x, p.pos.z - lh.z) < 2.7 && p.pos.y > lh.h - 0.8 && (!story.enabled || story.finished)) {
        return { kid: p, icon: "🔦", label: "Shine the light", go: startBeacon };
      }
    }
    for (const p of players) {
      if (p.riding) continue;
      const ps = world.photoSpots.find((o) => Math.hypot(p.pos.x - o.at.x, p.pos.z - o.at.z) < 1.0 && Math.abs(p.pos.y - o.at.y) < 1.2);
      if (ps && p === players[0]) return { kid: p, icon: "📸", label: "Sightseeing photo", go: () => {
        sightsee = ps;
        // turn round to face the camera, with the sight behind
        p.facing = Math.atan2(p.pos.x - ps.look.x, p.pos.z - ps.look.z);
        p.group.rotation.y = p.facing;
        startSelfie();
      } };
      const fw = world.fireworks.find((f) => Math.hypot(p.pos.x - f.pos.x, p.pos.z - f.pos.z) < 1.7 && Math.abs(p.pos.y - f.pos.y) < 1.2);
      if (fw) return { kid: p, icon: "🎆", label: "Light the fireworks", go: () => {
        if (!fw.launch()) { hud.showToast("🎆 Wait for these ones to finish!"); return; }
        audio.sfx("fireworks");
        sticker("fireworks");
        cheerNear(p.pos, 30);
        hud.showToast("🎆 Whoosh… BOOM! \"The heavens declare the glory of God!\" (Psalm 19:1)");
      } };
      const arm = world.armours.find((a) => Math.hypot(p.pos.x - a.pos.x, p.pos.z - a.pos.z) < 1.5 && Math.abs(p.pos.y - a.pos.y) < 1.2);
      if (arm && p.hat_ !== 5) return { kid: p, icon: "🛡️", label: "Put on the helmet", go: () => {
        if (!crowned.has(p)) crowned.set(p, { hat: p.hat_, x: arm.pos.x, z: arm.pos.z });
        p.setHat(5);
        sticker("helmet");
        audio.sfx("powerup");
        particles.burst(p.pos.x, p.pos.y + 2, p.pos.z, 0xc9d1da, 16, 2.5, 0.8, 3);
        hud.showToast("🛡️ A brave knight! \"Put on the whole armour of God.\" (Ephesians 6:11)");
      } };
      const tr = world.treasures[0];
      if (tr && Math.hypot(p.pos.x - tr.chest.x, p.pos.z - tr.chest.z) < 1.7 && Math.abs(p.pos.y - tr.chest.y) < 1.2 && !chestOpened) {
        const ready = keysFound.size >= tr.keys.length;
        return { kid: p, icon: ready ? "🗝️" : "🔒", label: ready ? "Open the treasure" : "Locked", go: () => {
          if (!ready) {
            audio.sfx("ui");
            hud.showToast(`🔒 The king's treasure chest is locked! Find the golden keys hidden round the castle: ${keysFound.size} of ${tr.keys.length} so far. Look up high, down low, and even outside!`);
            return;
          }
          chestOpened = true;
          tr.open();
          sticker("treasure");
          audio.sfx("chest");
          audio.sfx("win");
          earn(60);
          hud.setCoins(bank);
          particles.burst(tr.chest.x, tr.chest.y + 1.2, tr.chest.z, 0xffd93d, 40, 4, 1.2, 5);
          cheerNear(p.pos, 20);
          hud.showToast("💰 The king's treasure! +60 coins! \"Where your treasure is, there will your heart be also.\" (Matthew 6:21)");
        } };
      }
      const sea0 = world.seasonals.find((o) => o.spot && Math.hypot(p.pos.x - o.spot.x, p.pos.z - o.spot.z) < 1.5 && Math.abs(p.pos.y - o.spot.y) < 1.2);
      // the Christmas tree stands by the castle's bell: whichever is nearer gets E
      const bellNear = world.bells.reduce((m, b) => (Math.abs(p.pos.y - b.pos.y) < 1.5 ? Math.min(m, Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z)) : m), 99);
      const sea = sea0?.spot && bellNear < Math.hypot(p.pos.x - sea0.spot.x, p.pos.z - sea0.spot.z) ? undefined : sea0;
      if (sea?.kind === "harvest") return { kid: p, icon: "🧺", label: "Give thanks", go: () => {
        audio.sfx("bell");
        particles.burst(p.pos.x, p.pos.y + 1.6, p.pos.z, 0xf28c28, 16, 2.5, 0.8, 3);
        cheerNear(p.pos, 14);
        if (!thanked) { thanked = true; earn(5); hud.setCoins(bank); }
        hud.showToast("🧺 Thank you, God, for the harvest! \"O give thanks unto the LORD, for he is good.\" (Psalm 107:1)");
      } };
      if (sea?.kind === "christmas" && !treeLit) return { kid: p, icon: "🎄", label: "Light the tree", go: () => {
        treeLit = true;
        sea.lightTree();
        audio.sfx("bell");
        audio.sfx("win");
        cheerNear(p.pos, 20);
        if (sea.spot) particles.burst(sea.spot.x, sea.spot.y + 2.8, sea.spot.z, 0xffd93d, 30, 3, 1, 3);
        hud.showToast("🎄 The tree is lit! \"For unto you is born this day ... a Saviour, which is Christ the Lord.\" (Luke 2:11)");
      } };
      const fsh = world.fishings.find((o) => Math.hypot(p.pos.x - o.pos.x, p.pos.z - o.pos.z) < 1.3 && Math.abs(p.pos.y - o.pos.y) < 1);
      if (fsh) {
        const st = fsh.state();
        if (st === "idle") return { kid: p, icon: "🎣", label: "Cast the line", go: () => {
          if (fsh.cast()) { audio.sfx("whee"); hud.showToast("🎣 Plop! Shh… wait for the bobber to bob."); }
        } };
        if (st === "wait") return { kid: p, icon: "🎣", label: "Wait for a bite…", go: () => hud.showToast("🎣 Patience… watch the red bobber!") };
        if (st === "bite") return { kid: p, icon: "🐟", label: "Reel it in!", go: () => {
          const k = fsh.reel();
          if (k < 0) return;
          audio.sfx("splash");
          audio.sfx("coin");
          fishKinds.add(k);
          sticker("fish");
          friendOf("fish");
          if (fishKinds.size === FISH_NAMES.length) sticker("fish5");
          const name = FISH_NAMES[k];
          if (fishKinds.size === FISH_NAMES.length && !fishAll) {
            fishAll = true;
            earn(20);
            hud.setCoins(bank);
            audio.sfx("win");
            cheerNear(p.pos, 20);
            hud.showToast(`🐟 ${name}! That's all five kinds of fish! +20 coins. Splash, back it goes!`);
          } else if (fishKinds.size === 1 && !fishFirst) {
            fishFirst = true;
            hud.showToast(`🐟 You caught ${name}! Jesus said, "Follow me, and I will make you fishers of men." (Matthew 4:19)`);
          } else hud.showToast(`🐟 You caught ${name}! (${fishKinds.size} of ${FISH_NAMES.length} kinds) Back in the sea it goes!`);
        } };
      }
      const sc = world.sandcastles.find((o) => Math.hypot(p.pos.x - o.pos.x, p.pos.z - o.pos.z) < 1.4 && Math.abs(p.pos.y - o.pos.y) < 1);
      if (sc && !sc.washing() && sc.stage() < 4) return { kid: p, icon: "🏖️", label: "Build the sandcastle", gesture: "pat", at: sc.pos.clone().add(new THREE.Vector3(0, 0.45, 0)), go: () => {
        const n = sc.build();
        if (n < 0) return;
        audio.sfx("dig");
        particles.burst(sc.pos.x, sc.pos.y + 0.6, sc.pos.z, 0xf2d48f, 10, 2, 0.5, 4);
        hud.showToast(["🏖️ Pat, pat, pat. A good big mound!", "🏖️ A tall tower in the middle!", "🏖️ Four little towers round it!", "🏰 A flag and shells. What a sandcastle! But wait… here comes a wave!"][n - 1]);
        if (n === 4) { scWashAt = timer + 2.5; sticker("sandcastle"); }
      } };
      // the art corner: paint a picture
      const ea = world.easels.find((e) => Math.hypot(p.pos.x - e.spot.x, p.pos.z - e.spot.z) < 1.1 && Math.abs(p.pos.y - e.spot.y) < 1);
      if (ea) return { kid: p, icon: "🎨", label: "Paint a picture", go: () => {
        p.facing = Math.atan2(ea.canvasAt.x - p.pos.x, ea.canvasAt.z - p.pos.z);
        p.group.rotation.y = p.facing;
        paint.show();
      } };
      // the potter's wheel: make a pot step by step, glaze it, fire it
      for (const ph of world.potteries) {
        if (ph.busy || Math.hypot(p.pos.x - ph.seat.x, p.pos.z - ph.seat.z) > 1.0 || Math.abs(p.pos.y - ph.seat.y) > 1) continue;
        return { kid: p, icon: "🏺", label: ph.label!, gesture: "reach", at: ph.wheel.clone(), go: () => {
          p.facing = Math.atan2(ph.wheel.x - p.pos.x, ph.wheel.z - p.pos.z);
          p.group.rotation.y = p.facing;
          const s = ph.step();
          audio.sfx(s === "fire" ? "crackle" : s === "glaze" ? "splash" : "dig");
          if (s !== "fire" && s !== "glaze") particles.burst(ph.wheel.x, ph.wheel.y + 0.1, ph.wheel.z, 0x9c6b4a, 6, 1, 0.3, 4);
          hud.showToast({
            centre: "🏺 Wet hands, press down… the wobbly lump of clay goes smooth and round. It's centred!",
            open: "🏺 Thumbs in the middle… now there's a hole!",
            pull: "🏺 Squeeze and lift… the walls grow up!",
            pull2: "🏺 Higher and thinner… gently!",
            shape: `🏺 Shape it with your fingers… a ${ph.shape}!`,
            glaze: `🎨 Dip it in ${ph.glaze} glaze. It'll be shiny!`,
            fire: "🔥 Into the hot kiln it goes…",
          }[s ?? "fire"]);
        } };
      }
      // city shops: a treat at the counter, a check-up, a verse, the big clock
      for (const sh of world.shops) {
        const t = CITY_TREATS[sh.sign];
        if (!t || Math.hypot(p.pos.x - sh.at.x, p.pos.z - sh.at.z) > 1.6 || Math.abs(p.pos.y - sh.at.y) > 1.2) continue;
        return { kid: p, icon: t.icon, label: t.price ? `${t.label} · ◉ ${t.price}` : t.label, go: () => cityTreat(p, sh, t) };
      }
      // the pigeons: stand still and they'll come for crumbs
      if (pigeons.near(p.pos, 3.5) && Math.hypot(p.vel.x, p.vel.z) < 1) return { kid: p, icon: "🍞", label: "Feed the pigeons", gesture: "reach", go: () => {
        const n = pigeons.feed(p.pos);
        audio.sfx("coo");
        let msg = n ? `🐦 Coo, coo! ${n} pigeons come for your crumbs. Stand still and they won't fly away.` : "🐦 Coo! The pigeons are too far away. Get a little closer, slowly.";
        if (n && !fedOnce) {
          fedOnce = true;
          msg += ` "Behold the fowls of the air… your heavenly Father feedeth them." (Matthew 6:26)`;
        }
        hud.showToast(msg);
      } };
      // My Little Garden: plant a seed, water it, look at it, pick it
      for (const gd of world.plots) {
        const i = gd.bedNear(p.pos);
        if (i < 0) continue;
        const inf = gd.info(i);
        const bed = gd.beds[i];
        const face = () => { p.facing = Math.atan2(bed.x - p.pos.x, bed.z - p.pos.z); p.group.rotation.y = p.facing; };
        if (inf.kind === null) return { kid: p, icon: "🌱", label: "Plant a seed", gesture: "reach", at: bed.clone(), go: () => {
          face();
          const k = gd.plant(i);
          audio.sfx("dig");
          particles.burst(bed.x, bed.y + 0.05, bed.z, 0x6b4a30, 10, 1.1, 0.45, 4);
          hud.showToast(`🌱 You planted ${PLANTS[k].seed}! Give it some water, and come back to watch ${PLANTS[k].plural ? "them" : "it"} grow.`);
        } };
        const pl = PLANTS[inf.kind];
        if (inf.stage >= 4) return { kid: p, icon: pl.icon, label: pl.pick, gesture: "reach", at: bed.clone().setY(bed.y + 0.3), go: () => {
          face();
          const got = gd.pick(i);
          if (!got) return;
          gardenPicks++;
          earn(10);
          hud.setCoins(bank);
          audio.sfx("win");
          particles.burst(bed.x, bed.y + 0.4, bed.z, 0xffd93d, 18, 2, 0.8, 3);
          particles.burst(bed.x, bed.y + 0.4, bed.z, 0xff9ecf, 10, 1.6, 0.8, 3);
          const n = gd.kindsGrown;
          const book = got.first ? ` New in your garden book: ${n} of ${PLANTS.length} kinds grown!` : "";
          hud.showToast(`${pl.icon} ${got.kind === 5 ? "What a big pumpkin!" : got.kind === 2 ? "Sweet red strawberries!" : `Beautiful ${pl.name}!`} +10 coins.${book} ${GARDEN_VERSES[gardenPicks % GARDEN_VERSES.length]}`);
          if (got.first && n === PLANTS.length) {
            earn(25);
            hud.setCoins(bank);
            window.setTimeout(() => hud.showToast("🏆 You've grown every kind: sunflowers, tulips, strawberries, roses, daisies and a pumpkin! +25 coins. What a gardener!"), 6500);
          }
        } };
        if (inf.canWater) return { kid: p, icon: "💧", label: `Water the ${pl.name}`, gesture: "reach", at: bed.clone(), go: () => {
          face();
          gd.water(i);
          audio.sfx("splash");
          particles.burst(bed.x, bed.y + 0.5, bed.z, 0x7fd0ff, 16, 1.2, 0.6, 6);
          const after = gd.info(i);
          const next = STAGE_NAMES[Math.min(4, after.stage + 1)];
          const when = after.nextIn < 45_000 ? "any moment now" : soon(after.nextIn);
          const first = !wateredOnce;
          wateredOnce = true;
          hud.showToast(`💧 Splish, splash! ${after.stage === 3 ? `${pl.plural ? "They'll" : "It'll"} bloom ${when}.` : `${pl.plural ? "They'll" : "It'll"} be a ${next} ${when}.`}${first ? ` "I have planted, Apollos watered; but God gave the increase." (1 Corinthians 3:6)` : ""}`);
        } };
        return { kid: p, icon: "👀", label: `Look at the ${pl.name}`, go: () => {
          face();
          const what = inf.stage === 0 ? "just a seed under the soil" : `a ${STAGE_NAMES[inf.stage]}`;
          const next = inf.stage === 3 ? "in bloom" : `a ${STAGE_NAMES[inf.stage + 1]}`;
          hud.showToast(`👀 Your ${pl.name} ${pl.plural ? "are" : "is"} ${what} now. ${pl.plural ? "They'll" : "It'll"} be ${next} ${soon(inf.nextIn)}. Plants grow even when you're not playing!`);
        } };
      }
      // the turtles' nest: uncover the eggs, then give the little ones a hand
      for (const tn of world.turtleNests) {
        if (Math.hypot(p.pos.x - tn.centre.x, p.pos.z - tn.centre.z) > 6) continue;
        const need = tn.needsHelp(p.pos, 0.9);
        if (need) return { kid: p, icon: "🐢", label: need.kind === "flip" ? "Turn the baby turtle over" : "Lift the turtle over the log", gesture: "reach", at: need.at.clone().setY(need.at.y + 0.1), go: () => {
          tn.help(need.i);
          audio.sfx("pop");
          hud.showToast(need.kind === "flip" ? "🐢 Oops-a-daisy! Right way up again. Off you go, little one!" : "🐢 Up and over the log… gently down on the other side. Keep going!");
        } };
        if (tn.stage === "mound" && Math.hypot(p.pos.x - tn.centre.x, p.pos.z - tn.centre.z) < 1.3) return { kid: p, icon: "🖐️", label: "Brush the sand away gently", gesture: "reach", at: tn.centre.clone(), go: () => {
          const n = tn.brush();
          audio.sfx("dig");
          particles.burst(tn.centre.x, tn.centre.y + 0.1, tn.centre.z, 0xe6cf98, 8, 1.2, 0.4, 4);
          hud.showToast(n === 1 ? "🖐️ Gently… gently… brush the sand away." : n === 2 ? "🥚 Look! Little round eggs under the sand! One more brush…" : "🥚 The eggs are wiggling! Stand back and watch…");
        } };
      }
      // the station bells
      for (const tr of world.trains) {
        const bi = tr.stations.findIndex((st) => Math.hypot(p.pos.x - st.bell.x, p.pos.z - st.bell.z) < 1.1 && Math.abs(p.pos.y - st.bell.y) < 1);
        if (bi < 0) continue;
        const st = tr.stations[bi];
        return { kid: p, icon: "🔔", label: "Ring the station bell", gesture: "reach", at: st.bell.clone().setY(st.bell.y + 1.3), go: () => {
          tr.ringBell(bi);
          audio.sfx("bell");
          const due = Math.ceil(tr.dueIn(bi));
          hud.showToast(tr.stoppedAt() === bi
            ? `🔔 Ding ding! All aboard! The train leaves in ${Math.max(1, Math.ceil(tr.leavesIn()))} seconds.`
            : `🔔 Ding ding! The train will be here in ${due} seconds. Wait on the platform!`);
        } };
      }
      // the hen yard: pick up eggs, see a chick hatch, scatter grain
      for (const hh of world.henHouses) {
        if (Math.hypot(p.pos.x - hh.centre.x, p.pos.z - hh.centre.z) > 4.5) continue;
        const egg = hh.eggs.find((e) => Math.hypot(p.pos.x - e.at.x, p.pos.z - e.at.z) < 1.1 && Math.abs(p.pos.y - e.at.y) < 1.3);
        if (egg) return { kid: p, icon: "🥚", label: "Pick up the egg", gesture: "reach", at: egg.at, go: () => {
          const n = hh.pick(egg.i);
          audio.sfx("pop");
          if (n < 3) hud.showToast(`🥚 An egg! Into the basket it goes. (${n} of 3)`);
          else {
            dailyNote({ e: "eggs" });
            audio.sfx("win");
            if (!eggsDone) {
              eggsDone = true;
              earn(10);
              hud.setCoins(bank);
              cheerNear(hh.centre, 12);
              hud.showToast(`🧺 All 3 eggs found! +10 coins "He shall cover thee with his feathers, and under his wings shalt thou trust." (Psalm 91:4)${hh.hatchReady ? " Listen… peep peep! Something's in the nest box!" : ""}`);
            } else hud.showToast(`🧺 All 3 eggs in the basket!${hh.hatchReady ? " Listen… peep peep! Something's in the nest box!" : ""}`);
          }
        } };
        if (hh.hatchReady && Math.hypot(p.pos.x - hh.nest.x, p.pos.z - hh.nest.z) < 1.3) return { kid: p, icon: "🐣", label: "Look in the nest box", gesture: "reach", at: hh.nest.clone(), go: () => {
          hh.hatch();
          audio.sfx("peep");
          particles.burst(hh.nest.x, hh.nest.y + 0.1, hh.nest.z, 0xffde59, 10, 1, 0.3, 3);
          hud.showToast("🐣 Crack… crack… a fluffy little chick! It runs off to find its mother.");
        } };
        if (Math.hypot(p.pos.x - hh.bucket.x, p.pos.z - hh.bucket.z) < 1.2) return { kid: p, icon: "🌾", label: "Scatter some grain", gesture: "reach", at: hh.bucket.clone(), go: () => {
          const ahead = new THREE.Vector3(p.pos.x + Math.sin(p.facing) * 1.1, p.pos.y, p.pos.z + Math.cos(p.facing) * 1.1);
          hh.scatter(ahead);
          friendOf("hen");
          audio.sfx("cluck");
          hud.showToast("🌾 Here, chick-chick-chick! The hens come running to peck up the grain.");
        } };
      }
      // the goat pen: hay, a brush, and play
      for (const gp of world.goatPens) {
        const gpos = gp.goat;
        if (gp.busy || Math.hypot(p.pos.x - gpos.x, p.pos.z - gpos.z) > 1.4 || Math.abs(p.pos.y - gpos.y) > 1.2) continue;
        return { kid: p, icon: gp.next === "hay" ? "🌾" : gp.next === "brush" ? "🪮" : "🐐", label: gp.label, gesture: "reach", at: gpos.clone().setY(gpos.y + 0.5), go: () => {
          p.facing = Math.atan2(gpos.x - p.pos.x, gpos.z - p.pos.z);
          p.group.rotation.y = p.facing;
          const s = gp.give();
          audio.sfx(s === "play" ? "boing" : "maa");
          hud.showToast({
            hay: "🌾 Poppy trots over to the hay rack. Munch, munch, munch!",
            brush: "🪮 Brush, brush… Poppy shuts her eyes and wags her tail. She loves it!",
            play: "🐐 Ready, set… Poppy leaps up onto the big spool!",
          }[s]);
        } };
      }
      // the beehive: puff the smoker, lift out a honey frame, pour the honey into a jar
      for (const ap of world.apiaries) {
        if (Math.hypot(p.pos.x - ap.hive.x, p.pos.z - ap.hive.z) > 1.5) continue;
        return { kid: p, icon: ap.next === "smoke" ? "💨" : "🍯", label: ap.label, gesture: "reach", at: ap.hive.clone(), go: () => {
          p.facing = Math.atan2(ap.hive.x - p.pos.x, ap.hive.z - p.pos.z);
          p.group.rotation.y = p.facing;
          const s = ap.step();
          audio.sfx(s === "smoke" ? "burner" : s === "frame" ? "buzz" : "pop");
          hud.showToast({
            smoke: "💨 Puff, puff… the smoke makes the bees calm and sleepy. Bees are gentle when they're calm.",
            frame: "🐝 Lift the lid… out comes a frame of honeycomb, dripping with golden honey!",
            pour: "🍯 Pour, pour… sticky and sweet!",
          }[s]);
        } };
      }
      // today's surprise: a message in a bottle washed up on a beach
      if (bottle && !bottle.opened && Math.hypot(p.pos.x - bottle.at.x, p.pos.z - bottle.at.z) < 1.4 && Math.abs(p.pos.y - bottle.at.y) < 1.2) {
        const b = bottle;
        return { kid: p, icon: "✉️", label: "Open the message in a bottle", gesture: "reach", at: b.at.clone(), go: () => {
          b.open();
          daily?.foundSurprise();
          showDaily();
          earn(15);
          hud.setCoins(bank);
          audio.sfx("chest");
          particles.burst(b.at.x, b.at.y + 0.4, b.at.z, 0xfff1b0, 20, 2, 0.8, 4);
          const n = BOTTLE_NOTES[daily?.plan.note ?? 0];
          hud.showToast(`✉️ A note from a friend across the sea: "${n.note}" +15 coins "${n.verse}" (${n.ref})`);
        } };
      }
      // the butterfly meadow: catch them gently into the jar, one of each color, then let them go
      for (const bm of world.meadows) {
        if (Math.hypot(p.pos.x - bm.jar.x, p.pos.z - bm.jar.z) < 1.3 && bm.inJar.length >= 3) {
          return { kid: p, icon: "🦋", label: "Let the butterflies go", gesture: "reach", at: bm.jar.clone(), go: () => {
            bm.release();
            audio.sfx("whee");
            particles.burst(bm.jar.x, bm.jar.y + 0.2, bm.jar.z, 0xffe9a8, 14, 1.4, 0.6, 4);
            if (!flutterDone) {
              flutterDone = true;
              earn(10);
              hud.setCoins(bank);
              audio.sfx("win");
              cheerNear(bm.centre, 12);
              hud.showToast(`🦋 Off they go, free! +10 coins "If any man be in Christ, he is a new creature: old things are passed away; behold, all things are become new." (2 Corinthians 5:17)`);
            } else hud.showToast("🦋 Off they go, free!");
          } };
        }
        const i = bm.catchable(p.pos.x, p.pos.y, p.pos.z);
        if (i < 0) continue;
        const kind = bm.kindOf(i);
        if (kind === "gold") return { kid: p, icon: "✨", label: "Catch the golden butterfly gently", gesture: "reach", at: new THREE.Vector3(...(bm.where[i].at as [number, number, number])), go: () => {
          bm.shoo(i);
          daily?.foundSurprise();
          showDaily();
          earn(15);
          hud.setCoins(bank);
          audio.sfx("powerup");
          const at = bm.where[i].at;
          particles.burst(at[0], at[1] + 0.2, at[2], 0xffd93d, 26, 2.2, 0.9, 4);
          hud.showToast("✨ The golden butterfly! It sparkles in your hands… then flutters off to visit another garden. +15 coins");
        } };
        return { kid: p, icon: "🦋", label: `Catch the ${kind} butterfly gently`, gesture: "reach", at: new THREE.Vector3(...(bm.where[i].at as [number, number, number])), go: () => {
          if (!bm.catch(i)) { hud.showToast(`🦋 You have a ${kind} one already. Look for a different color!`); return; }
          dailyNote({ e: "butterfly", kind });
          friendOf("butterfly");
          audio.sfx("pop");
          const left = 3 - bm.inJar.length;
          hud.showToast(left > 0 ? `🦋 Gently does it… a ${kind} butterfly in the jar! ${left} more color${left === 1 ? "" : "s"} to find.` : "🦋 Orange, blue and yellow! Now open the jar on the stump and let them go.");
        } };
      }
      // paper boats on the duck pond: fold one, then blow it across to the flag
      for (const pb of world.paperBoats) {
        if (pb.canBlow(p.pos.x, p.pos.z)) {
          return { kid: p, icon: "💨", label: "Blow the boat", go: () => {
            p.facing = Math.atan2(pb.boat.x - p.pos.x, pb.boat.z - p.pos.z);
            p.group.rotation.y = p.facing;
            pb.blow(p.pos.x, p.pos.z);
            audio.sfx("burner");
          } };
        }
        if (!pb.afloat && Math.hypot(p.pos.x - pb.table.x, p.pos.z - pb.table.z) < 1.4) {
          return { kid: p, icon: "⛵", label: "Fold a paper boat", gesture: "reach", at: pb.table.clone().setY(pb.table.y + 0.6), go: () => {
            pb.fold();
            audio.sfx("rustle");
            hud.showToast("⛵ Fold, fold, fold… a paper boat! Blow it across to the red flag.");
          } };
        }
      }
      // the campfire: toast a marshmallow on a stick, eat it when it's golden
      for (const cf of world.campfires) {
        if (p !== players[0] || !cf.near(p.pos.x, p.pos.z) || Math.abs(p.pos.y - cf.centre.y) > 1) continue;
        if (toaster.active && toaster.onFire) return { kid: p, icon: "💨", label: "Blow it out!", go: () => {
          toaster.blowOut();
          audio.sfx("burner");
          hud.showToast("💨 Phew! It's all black and crispy now.");
        } };
        if (toaster.active) return { kid: p, icon: "😋", label: "Eat your marshmallow", gesture: "eat", go: () => {
          const g = toaster.grade;
          toaster.stop();
          audio.sfx("munch");
          if (g === "golden") {
            golden++;
            dailyNote({ e: "golden" });
            if (golden >= 3 && !campDone) {
              campDone = true;
              earn(10);
              hud.setCoins(bank);
              audio.sfx("win");
              cheerNear(cf.centre, 12);
              hud.showToast(`😋 Golden and gooey! Three perfect ones! +10 coins "O taste and see that the LORD is good." (Psalm 34:8)`);
            } else hud.showToast(`😋 Golden and gooey! Perfect!${campDone ? "" : ` (${golden} of 3)`}`);
          } else hud.showToast({ raw: "😋 Hmm, still cold and squishy. Toast the next one longer!", brown: "😋 Nice and toasty, a bit brown! Try eating one when it's golden.", burnt: "😝 Crunchy and burnt! Next time, eat it before it catches fire." }[g]);
        } };
        return { kid: p, icon: "🔥", label: "Toast a marshmallow", go: () => {
          p.facing = Math.atan2(cf.centre.x - p.pos.x, cf.centre.z - p.pos.z);
          p.group.rotation.y = p.facing;
          toaster.start();
          hud.showToast("🔥 Hold it over the fire… wait till it's golden!");
        } };
      }
      // the rock pool: lift a flat rock to peek at what lives under it
      for (const rp of world.rockPools) {
        const i = rp.peekAt(p.pos.x, p.pos.z);
        if (i < 0 || Math.abs(p.pos.y - rp.centre.y) > 1.2) continue;
        return { kid: p, icon: "🪨", label: "Peek under the rock", gesture: "reach", at: rp.peeks[i].clone(), go: () => {
          const what = rp.lift(i);
          dailyNote({ e: "pool", find: what });
          // (whatever lives there can be met and watched while its rock is up)
          peeked = { id: what, at: rp.peeks[i].clone() };
          peekT = 7;
          if (what === "crab") friendOf("crab"); else creationNews(creation.mark(what, "meet"));
          audio.sfx(what === "crab" ? "click" : "splash");
          particles.burst(rp.peeks[i].x, rp.peeks[i].y + 0.2, rp.peeks[i].z, 0xdff6ff, 6, 1, 0.3, 4);
          const say = { crab: "🦀 A little crab! Snap, snap! He waves his claws at you.", starfish: "⭐ A starfish! It has five arms, and it can grow a new one.", snail: "🐌 A sea snail, with a swirly shell for a house." }[what];
          if (rp.found.size >= 3 && !poolDone) {
            poolDone = true;
            earn(10);
            hud.setCoins(bank);
            audio.sfx("win");
            cheerNear(rp.centre, 12);
            hud.showToast(`${say} You found all three! +10 coins "God created… every living creature that moveth, which the waters brought forth." (Genesis 1:21)`);
          } else hud.showToast(`${say}${poolDone ? "" : ` (${rp.found.size} of 3)`}`);
        } };
      }
      // skipping stones: skip one out to sea from the pebble pile
      for (const sk of world.skippers) {
        if (sk.busy || Math.hypot(p.pos.x - sk.pile.x, p.pos.z - sk.pile.z) > 2.2 || Math.abs(p.pos.y - sk.pile.y) > 1) continue;
        return { kid: p, icon: "🪨", label: "Skip a stone", go: () => {
          p.facing = sk.dir;
          p.group.rotation.y = p.facing;
          // you get better with practice
          const skips = Math.min(8, 2 + Math.floor(Math.random() * 3) + Math.min(3, skipThrows));
          skipThrows++;
          sk.skip(p.pos.x + Math.sin(sk.dir) * 0.4, p.pos.y + 0.9, p.pos.z + Math.cos(sk.dir) * 0.4, skips);
          audio.sfx("whee");
        } };
      }
      // the lemonade stand: squeeze lemons into the jug, pour cups for thirsty friends
      for (const ls of world.lemonadeStands) {
        if (Math.hypot(p.pos.x - ls.seller.x, p.pos.z - ls.seller.z) > 1.4 || Math.abs(p.pos.y - ls.seller.y) > 1) continue;
        const who = lemonQueue?.waiting;
        if (who && ls.level >= 0.2) {
          return { kid: p, icon: "🍋", label: `Pour lemonade for ${who.name}`, gesture: "reach", at: ls.spout.clone(), go: () => {
            p.facing = ls.facing;
            p.group.rotation.y = p.facing;
            ls.pour();
            const name = lemonQueue!.serve();
            dailyNote({ e: "lemonade" });
            audio.sfx("pop");
            particles.burst(ls.spout.x, ls.spout.y, ls.spout.z, 0xfff08a, 10, 1.2, 0.5, 4);
            if (lemonQueue!.served >= 3 && !lemonDone) {
              lemonDone = true;
              earn(10);
              hud.setCoins(bank);
              audio.sfx("win");
              cheerNear(ls.front, 12);
              hud.showToast(`🍋 ${name}: "Thank you!" Three happy friends! +10 coins "Whosoever shall give to drink unto one of these little ones a cup of cold water… he shall in no wise lose his reward." (Matthew 10:42)`);
            } else hud.showToast(`🍋 ${name}: "Thank you! Yummy!"`);
          } };
        }
        if (ls.level < 0.99) {
          return { kid: p, icon: "🍋", label: "Squeeze a lemon", gesture: "reach", at: ls.lemons.clone(), go: () => {
            p.facing = ls.facing;
            p.group.rotation.y = p.facing;
            ls.squeeze();
            audio.sfx("munch");
            particles.burst(ls.lemons.x, ls.lemons.y + 0.1, ls.lemons.z, 0xffe135, 8, 1.2, 0.4, 4);
            if (ls.level >= 0.99) hud.showToast(who ? `🍋 The jug's full! Pour some for ${who.name}!` : "🍋 The jug's full! Wait for a thirsty friend to come by.");
          } };
        }
      }
      // fetch: throw a stick from the kennel's basket
      const lying = fetchStick.lyingAt;
      if (lying && Math.hypot(p.pos.x - lying.x, p.pos.z - lying.z) < 1.3 && Math.abs(p.pos.y - lying.y) < 1) {
        const who = pet.active ? "your pet" : "Biscuit";
        return { kid: p, icon: "🐶", label: `Throw the stick for ${who}`, gesture: "reach", at: lying.clone(), go: () => {
          const to = fetchLanding(p, world.kennels[0]);
          p.facing = Math.atan2(to.x - p.pos.x, to.z - p.pos.z);
          p.group.rotation.y = p.facing;
          fetchStick.throw(new THREE.Vector3(p.pos.x, p.pos.y + 1.3, p.pos.z), to);
          audio.sfx("whee");
        } };
      }
      for (const kn of world.kennels) {
        if (fetchStick.busy || Math.hypot(p.pos.x - kn.basket.x, p.pos.z - kn.basket.z) > 1.7 || Math.abs(p.pos.y - kn.basket.y) > 1) continue;
        const who = pet.active ? "your pet" : "Biscuit";
        return { kid: p, icon: "🐶", label: `Throw a stick for ${who}`, gesture: "reach", go: () => {
          const to = fetchLanding(p, kn);
          p.facing = Math.atan2(to.x - p.pos.x, to.z - p.pos.z);
          p.group.rotation.y = p.facing;
          fetchStick.throw(new THREE.Vector3(p.pos.x, p.pos.y + 1.3, p.pos.z), to);
          audio.sfx("whee");
        } };
      }
      // the orchard: fill the cart, or shake a tree
      for (const o of world.orchards) {
        if (applesCarried > 0 && Math.hypot(p.pos.x - o.cart.x, p.pos.z - o.cart.z) < 1.7 && Math.abs(p.pos.y - o.cart.y) < 1) {
          return { kid: p, icon: "🍎", label: "Put the apples in the cart", gesture: "reach", at: new THREE.Vector3(o.cart.x, o.cart.y + 0.9, o.cart.z), go: () => {
            o.fill(applesCarried);
            applesCarried = 0;
            audio.sfx("munch");
            particles.burst(o.cart.x, o.cart.y + 1, o.cart.z, 0xe8333c, 10, 1.5, 0.5, 4);
            if (o.inCart >= 6 && !orchardDone) {
              orchardDone = true;
              earn(10);
              hud.setCoins(bank);
              audio.sfx("win");
              cheerNear(o.cart, 14);
              hud.showToast("🍎 A cart full of apples! +10 coins \"The fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith.\" (Galatians 5:22)");
            } else hud.showToast(`🍎 ${o.inCart} apple${o.inCart === 1 ? "" : "s"} in the cart!${o.inCart < 6 ? " Fill it up with 6!" : ""}`);
          } };
        }
        const ti = o.trees.findIndex((t) => Math.hypot(p.pos.x - t.x, p.pos.z - t.z) < 1.5 && Math.abs(p.pos.y - t.y) < 1);
        if (ti >= 0 && o.onTree(ti) > 0) {
          const t = o.trees[ti];
          return { kid: p, icon: "🍎", label: "Shake the apple tree", gesture: "reach", at: new THREE.Vector3(t.x, t.y + 1.1, t.z), go: () => {
            p.facing = Math.atan2(t.x - p.pos.x, t.z - p.pos.z);
            p.group.rotation.y = p.facing;
            o.shake(ti);
            audio.sfx("rustle");
          } };
        }
      }
      // a good kick for the football or the skittles ball, aimed for little feet
      {
        const bl = props.ballList();
        let bi = -1, bd = 1.5;
        bl.forEach((b, i) => {
          const dd = Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z);
          if (dd < bd && sportsBall(b.home) && Math.abs(b.pos.y - 0.6 - p.pos.y) < 0.7 && Math.hypot(b.vel.x, b.vel.z) < 1.5 && !ballBack.has(i)) { bd = dd; bi = i; }
        });
        if (bi >= 0) {
          const b = bl[bi];
          return { kid: p, icon: "⚽", label: "Kick the ball", go: () => {
            const a = aimKick(b.pos, b.pos.x - p.pos.x, b.pos.z - p.pos.z);
            p.facing = Math.atan2(a.dx, a.dz);
            p.group.rotation.y = p.facing;
            props.kickBall(bi, a.dx, a.dz, a.speed);
            audio.sfx("boing");
          } };
        }
      }
      const snw = world.snowCorners.find((o) => o.stage < 4 && Math.hypot(p.pos.x - o.spot.x, p.pos.z - o.spot.z) < 1.3 && Math.abs(p.pos.y - o.spot.y) < 1);
      if (snw) {
        const SNOW_LABELS = ["Roll a big snowball", "Roll a middle snowball", "Roll his head", "Give him a hat and scarf"];
        return { kid: p, icon: "⛄", label: SNOW_LABELS[snw.stage], gesture: "pat", at: new THREE.Vector3(snw.centre.x, snw.centre.y + 0.6 + snw.stage * 0.5, snw.centre.z + 0.4), go: () => {
          p.facing = Math.atan2(snw.centre.x - p.pos.x, snw.centre.z - p.pos.z);
          p.group.rotation.y = p.facing;
          const n = snw.build();
          audio.sfx(n < 4 ? "dig" : "win");
          particles.burst(snw.centre.x, snw.centre.y + 0.4 + n * 0.5, snw.centre.z, 0xffffff, 14, 1.8, 0.5, 4);
          if (n < 4) hud.showToast(["⛄ Roll, roll, roll… a big snowball!", "⛄ A middle snowball on top!", "⛄ And a little round head!"][n - 1]);
          else if (!snowDone) {
            snowDone = true;
            earn(10);
            hud.setCoins(bank);
            cheerNear(snw.centre, 14);
            particles.burst(snw.centre.x, snw.centre.y + 2.6, snw.centre.z, 0xe84a5f, 22, 3, 1, 5);
            hud.showToast("⛄ Hello, Mr Snowman! +10 coins \"Though your sins be as scarlet, they shall be as white as snow.\" (Isaiah 1:18)");
          }
        } };
      }
      for (const bs of world.bandstands) {
        // the nearest instrument within reach
        let k = -1, best = 1.1;
        bs.instruments.forEach((ins, i) => {
          const dd = Math.hypot(p.pos.x - ins.at.x, p.pos.z - ins.at.z);
          if (dd < best && Math.abs(p.pos.y - bs.centre.y) < 0.6) { best = dd; k = i; }
        });
        if (k < 0) continue;
        const ins = bs.instruments[k];
        return { kid: p, icon: ins.icon, label: playing ? "Listen…" : ins.label, go: () => {
          if (playing) return;
          p.facing = Math.atan2(ins.at.x - p.pos.x, ins.at.z - p.pos.z);
          p.group.rotation.y = p.facing;
          playing = { bs, k, kid: p, i: 0, next: elapsed + 0.15 };
          if (!played.size) cheerNear(bs.centre, 14);
        } };
      }
      const pd = world.ponds.find((o) => { const d = Math.hypot(p.pos.x - o.centre.x, p.pos.z - o.centre.z); return d > o.r - 0.6 && d < o.r + 1.4 && Math.abs(p.pos.y - o.centre.y) < 1.2; });
      if (pd) {
        const toward = new THREE.Vector3(pd.centre.x - p.pos.x, 0, pd.centre.z - p.pos.z).normalize();
        const at = new THREE.Vector3(p.pos.x + toward.x * 1.4, pd.centre.y + 0.1, p.pos.z + toward.z * 1.4);
        return { kid: p, icon: "🦆", label: "Feed the ducks", gesture: "reach", at: new THREE.Vector3(p.pos.x + toward.x * 0.6, p.pos.y + 0.9, p.pos.z + toward.z * 0.6), go: () => {
          p.facing = Math.atan2(toward.x, toward.z);
          p.group.rotation.y = p.facing;
          pd.feed(at);
          duckFeeds++;
          friendOf("duck");
          audio.sfx("quack");
          quackAt = elapsed;
          particles.burst(at.x, at.y + 0.3, at.z, 0xd9b26f, 10, 1.5, 0.4, 4);
          if (duckFeeds === 1) hud.showToast("🦆 Quack quack! Here they come! \"Behold the fowls of the air… your heavenly Father feedeth them.\" (Matthew 6:26)");
        } };
      }
      const spB = world.splashPads.find((sp) => Math.hypot(p.pos.x - sp.button.x, p.pos.z - sp.button.z) < 1.3 && Math.abs(p.pos.y - sp.button.y) < 1.2);
      if (spB) return { kid: p, icon: "🔴", label: "Press the big button", gesture: "pat", at: new THREE.Vector3(spB.button.x, spB.button.y + 0.85, spB.button.z), go: () => {
        if (!spB.press()) return;
        audio.sfx("splash");
        audio.sfx("whee");
        hud.showToast("💦 WHOOSH! All the fountains at once! \"The water that I shall give him shall be in him a well of water springing up into everlasting life.\" (John 4:14)");
      } };
      const tub = world.bubbleTubs.find((b) => Math.hypot(p.pos.x - b.x, p.pos.z - b.z) < 1.4 && Math.abs(p.pos.y - b.y) < 1.4);
      if (tub) {
        const face = new THREE.Vector3(p.pos.x, p.pos.y + 1.25 * p.group.scale.y, p.pos.z);
        const mouth = new THREE.Vector3(face.x + Math.sin(p.facing) * 0.35, face.y - 0.05, face.z + Math.cos(p.facing) * 0.35);
        return { kid: p, icon: "🫧", label: "Blow bubbles", gesture: "reach", at: mouth, go: () => {
          soap.blow(mouth, p.facing);
          audio.sfx("whee");
          if (soap.popped < 10) hud.showToast(onTouch() ? "🫧 Whoosh! Run and jump to pop the bubbles!" : "🫧 Whoosh! Run and jump (Space) to pop the bubbles!");
        } };
      }
      if (kites.near(p.pos)) {
        if (kites.has(p)) return { kid: p, icon: "🪁", label: "Give the kite back", go: () => {
          kites.giveBack(p);
          p.holdAt = null;
          audio.sfx("ui");
          hud.showToast("🪁 Thank you! Come back for a kite any time.");
        } };
        return { kid: p, icon: "🪁", label: "Fly a kite", go: () => {
          kites.take(p, p.pos);
          audio.sfx("whee");
          hud.showToast(onTouch()
            ? "🪁 Run to make it fly higher! Jump for a loop-the-loop! \"The wind bloweth where it listeth.\" (John 3:8)"
            : "🪁 Run to make it fly higher! Space for a loop-the-loop! \"The wind bloweth where it listeth.\" (John 3:8)");
        } };
      }
      const gd = world.gardens[0];
      const bi = gd ? gd.buds.findIndex((b, k) => !gd.watered(k) && Math.hypot(p.pos.x - b.x, p.pos.z - b.z) < 1.5 && Math.abs(p.pos.y - b.y) < 1.2) : -1;
      if (gd && bi >= 0) return { kid: p, icon: "🚿", label: "Water the flower", go: () => {
        if (!gd.water(bi)) { hud.showToast("🚿 The watering can is busy. One flower at a time!"); return; }
        audio.sfx("splash");
        hud.showToast(`🌱 Splish-splash! Watch it grow… (${[...gd.buds.keys()].filter((k) => gd.watered(k)).length} of ${gd.buds.length} watered)`);
      } };
      const ov = world.ovens.find((o) => Math.hypot(p.pos.x - o.pos.x, p.pos.z - o.pos.z) < 1.5 && Math.abs(p.pos.y - o.pos.y) < 1.2);
      if (ov) return { kid: p, icon: ov.ready() ? "🍞" : "🔥", label: ov.ready() ? "Eat the bread" : ov.baking() ? "Baking…" : "Bake bread", gesture: ov.ready() ? "eat" : "reach", go: () => {
        if (ov.ready()) {
          ov.take();
          sticker("bread");
          audio.sfx("munch");
          hearts = Math.min(maxHearts, hearts + 1);
          hud.setHearts(hearts, maxHearts);
          particles.burst(p.pos.x, p.pos.y + 1.4, p.pos.z, 0xf3d9a0, 12, 2.5, 0.6, 4);
          hud.showToast("🍞 Warm bread, yum! +1 ♥ Jesus said, \"I am the bread of life.\" (John 6:35)");
          return;
        }
        if (!ov.bake()) { hud.showToast("🔥 The bread is baking… nearly ready!"); return; }
        audio.sfx("rustle");
        hud.showToast("🔥 Into the hot oven goes the dough! Watch the smoke puff…");
      } };
      const th = world.theatres.find((o) => Math.hypot(p.pos.x - o.pos.x, p.pos.z - o.pos.z) < 1.8 && Math.abs(p.pos.y - o.pos.y) < 1.2);
      if (th && th.scene() < 0) return { kid: p, icon: "🎭", label: "Start the puppet show", go: () => { if (th.play()) audio.sfx("ui"); } };
      const cat = world.catapults.find((c) => Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z) < 1.5 && Math.abs(p.pos.y - c.pos.y) < 1.2);
      if (cat) return { kid: p, icon: "🎯", label: "Fling a pom-pom", go: () => {
        if (!cat.fire()) { hud.showToast("🎯 Loading another pom-pom…"); return; }
        audio.sfx("boing");
        audio.sfx("whee");
      } };
      const pi = (world.peacocks[0]?.pos ?? []).findIndex((q) => Math.hypot(p.pos.x - q.x, p.pos.z - q.z) < 1.8);
      if (pi >= 0) return { kid: p, icon: "🦚", label: "Pat the peacock", gesture: "pat", at: world.peacocks[0].pos[pi].clone().add(new THREE.Vector3(0, 0.7, 0)), go: () => {
        const q = world.peacocks[0].pos[pi];
        world.peacocks[0].show(pi);
        sticker("peacock");
        friendOf("peacock");
        audio.sfx("pet");
        particles.burst(q.x, q.y + 1.2, q.z, 0xff6b9d, 8, 2, 0.6, 3);
        hud.showToast("🦚 Look at those feathers! \"And God saw every thing that he had made, and, behold, it was very good.\" (Genesis 1:31)");
      } };
      const bell = world.bells.find((b) => Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z) < 1.9 && Math.abs(p.pos.y - b.pos.y) < 1.5);
      if (bell) return { kid: p, icon: "🔔", label: "Ring the bell", go: () => {
        bell.ring();
        sticker("bell");
        audio.sfx("bell");
        hud.showToast("🔔 Ding-dong! Up fly the doves! \"Make a joyful noise unto the LORD, all ye lands.\" (Psalm 100:1)");
      } };
      const kind = herds.count ? herds.nearestKind(p.pos, 1.2) : null;
      if (kind) {
        const name = kind.replace("_white", "").replace("shibainu", "puppy").replace("husky", "puppy");
        return { kid: p, icon: "🤚", label: `Pat the ${name}`, gesture: "pat", go: () => {
          herds.pet(p.pos, 1.2);
          audio.sfx("pet");
          particles.burst(p.pos.x, p.pos.y + 1.4, p.pos.z, 0xff6b9d, 8, 2, 0.6, 3);
          hud.showToast(`The ${name} loves that! ❤️`);
          friendOf(kind === "horse_white" ? "horse" : kind === "stag" ? "deer" : kind === "husky" || kind === "shibainu" ? "dog" : kind);
        } };
      }
      const s = spots.near(p.pos);
      if (s) return { kid: p, icon: s.icon, label: s.label, go: () => {
        const r = s.act();
        if (s.t === "tree") {
          audio.sfx("rustle");
          particles.burst(s.x, s.y + 2.6, s.z, 0x5fbf4a, 16, 3, 1, 4);
        } else if (s.t === "flower") {
          audio.sfx("pet");
          particles.burst(s.x, s.y + 0.6, s.z, 0xff9ecf, 8, 1.5, 0.7, 2);
        } else audio.sfx("ui");
        if (r.coins) {
          earn(r.coins);
          hud.setCoins(bank);
          audio.sfx("coin");
        }
        hud.showToast(r.text);
      } };
    }
    {
      // villagers following: play a game with them (two or more can play hide and seek, and the
      // button takes turns between that and Copy me!)
      const p = players[0];
      if (parade.followers >= 1 && !seek && !copy && !tag && !p.riding && !p.seated && p.onGround && !storm.active && !beacon.active) {
        const order = ["seek", "copy", "tag"] as const;
        const from = lastGame ? order.indexOf(lastGame) + 1 : 0;
        for (let i = 0; i < order.length; i++) {
          const g = order[(from + i) % order.length];
          if (g === "seek" && parade.followers < 2) continue;
          if (g === "seek") return { kid: p, icon: "🙈", label: "Hide and seek", go: startSeek };
          if (g === "copy") return { kid: p, icon: "🙌", label: "Copy me", go: startCopy };
          return { kid: p, icon: "😆", label: "Catch me", go: startTag };
        }
      }
    }
    return null;
  }

  let questLabel = "";

  /** What a quest wants the game to show and play. */
  function questEvents(ev: QuestEvent[]): void {
    for (const e of ev) {
      if (e.type === "sfx") audio.sfx(e.id);
      else if (e.type === "toast") hud.showToast(e.text);
      else if (e.type === "say") hud.showDialog(e.who, e.text);
      else if (e.type === "burst") particles.burst(e.x, e.y, e.z, e.color, 18, 3, 0.8, 4);
      else if (e.type === "reward") {
        if (e.coins) earn(e.coins);
        score += e.score;
        hud.setCoins(bank);
        hud.setScore(score);
        if (e.coins) cheerNear(players[0].pos, 12);
      } else if (e.type === "complete") {
        if (pet.active) pet.cheer();
        hud.showToast(`🏆 Quest complete: ${e.title}!`);
      }
    }
  }

  /** Riders on animals steer; gondola riders go round with the wheel and step off at the bottom. */
  /** Off the throne: a step forward, the crown stays on. */
  function standUp(p: Player): void {
    p.riding = false;
    p.seated = false;
    mounts.delete(p);
    p.pos.x += Math.sin(p.facing) * 0.9;
    p.pos.z += Math.cos(p.facing) * 0.9;
    p.pos.y += 0.3;
    audio.sfx("ui");
  }

  /** The crown goes back when its wearer wanders far from the castle. Knights' rings count for riders. */
  function updateCastle(dt: number): void {
    for (const [p, c] of crowned) {
      if (mounts.get(p) === "throne" || Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < 26) continue;
      p.setHat(c.hat);
      crowned.delete(p);
    }
    updateChimes();
    updateTreasure();
    updateBouncy();
    updateCatapult();
    updateGuide(dt);
    updateBakery();
    const tilt = world.tilt;
    if (!tilt) return;
    for (const p of players) {
      const n = tilt.pass(p, CHEST.set(p.pos.x, p.pos.y + 1.0, p.pos.z), mounts.get(p) === "animal");
      if (n === -2) hud.showToast("🏇 Knights go through the rings on a horse. There are horses by the gate!");
      if (n <= 0) continue;
      audio.sfx(n === tilt.total ? "win" : "coin");
      earn(n === tilt.total ? 30 : 5);
      hud.setCoins(bank);
      particles.burst(p.pos.x, p.pos.y + 2, p.pos.z, 0xffd93d, 14, 3, 0.8, 4);
      hud.showToast(n === tilt.total
        ? "🏆 All the rings! You're a brave knight of Sunny Castle! \"Be strong and of a good courage.\" (Joshua 1:9)"
        : `🏇 Ring ${n} of ${tilt.total}! Ride on, brave knight!`);
      if (n === tilt.total) { cheerNear(p.pos, 20); sticker("rings"); }
    }
  }
  const CHEST = new THREE.Vector3();

  /** The king's golden keys: walk into one to pick it up. Peacocks fan their tails at kids nearby. */
  const keysFound = new Set<number>();
  const eggsFound = new Set<number>();
  let thanked = false, treeLit = false;
  let chestOpened = false;
  function updateTreasure(): void {
    const pk = world.peacocks[0];
    if (pk) pk.pos.forEach((q, i) => { if (players.some((p) => Math.hypot(p.pos.x - q.x, p.pos.z - q.z) < 2.6)) pk.show(i); });
    const se = world.seasonals[0];
    if (se?.kind === "easter") for (const p of players) se.eggs.forEach((e, i) => {
      if (eggsFound.has(i) || Math.hypot(p.pos.x - e.x, p.pos.z - e.z) > 1.0 || Math.abs(p.pos.y + 0.3 - e.y) > 1.0) return;
      eggsFound.add(i);
      se.takeEgg(i);
      audio.sfx("coin");
      particles.burst(e.x, e.y + 0.3, e.z, 0xff9ecf, 16, 2.5, 0.7, 3);
      if (eggsFound.size < se.eggs.length) { earn(5); hud.setCoins(bank); hud.showToast(`🥚 A painted Easter egg! ${eggsFound.size} of ${se.eggs.length}. +5 coins`); return; }
      earn(20);
      hud.setCoins(bank);
      audio.sfx("win");
      cheerNear(p.pos, 20);
      hud.showToast("🐣 All five Easter eggs! +20 coins. He is risen! \"I am the resurrection, and the life.\" (John 11:25)");
    });
    const tr = world.treasures[0];
    if (!tr) return;
    for (const p of players) tr.keys.forEach((k, i) => {
      if (keysFound.has(i) || Math.hypot(p.pos.x - k.x, p.pos.z - k.z) > 1.2 || Math.abs(p.pos.y + 0.6 - k.y) > 1.0) return;
      keysFound.add(i);
      tr.take(i);
      audio.sfx("coin");
      audio.sfx("unlock");
      particles.burst(k.x, k.y, k.z, 0xffd93d, 16, 2.5, 0.7, 3);
      const n = keysFound.size, all = tr.keys.length;
      hud.showToast(n < all
        ? `🗝️ A golden key! ${n} of ${all}. The king's treasure chest is by the keep door.`
        : "🗝️ All five golden keys! Hurry to the treasure chest by the keep door!");
    });
  }

  /** The bouncy castle: land on its floor and boing back up, a little higher every time. */
  const bounceRun = new Map<Player, { n: number; at: number }>();
  let bouncedYet = false, bounceTen = false;
  function updateBouncy(): void {
    for (const b of world.bouncies) for (const p of players) {
      if (!p.onGround || p.riding) continue;
      if (p.pos.x < b.min.x + 0.15 || p.pos.x > b.max.x - 0.15 || p.pos.z < b.min.z + 0.15 || p.pos.z > b.max.z - 0.15) continue;
      if (Math.abs(p.pos.y - (b.min.y + 0.08)) > 0.35) continue;
      const run = bounceRun.get(p) ?? { n: 0, at: -9 };
      run.n = timer - run.at < 1.6 ? run.n + 1 : 1;
      run.at = timer;
      bounceRun.set(p, run);
      p.bounce(Math.min(12, 8.2 + run.n * 0.6));
      b.squish();
      audio.sfx("boing");
      particles.burst(p.pos.x, p.pos.y + 0.2, p.pos.z, [0xff7eb6, 0xffd84a, 0x5aa9ff][run.n % 3], 6, 2, 0.5, 3);
      if (!bouncedYet) {
        bouncedYet = true;
        hud.showToast("🏰 Boing! \"Walking, and leaping, and praising God!\" (Acts 3:8)");
      }
      if (run.n === 10) sticker("bouncy");
      if (run.n === 10 && bouncedYet) {
        hud.showToast(bounceTen ? "🏰 Ten bounces in a row! Boing-boing-boing!" : "🏰 Ten bounces in a row! +5 coins!");
        if (!bounceTen) { bounceTen = true; earn(5); hud.setCoins(bank); audio.sfx("coin"); }
      }
    }
  }

  /** The castle sticker book: one sticker for each thing to do at Sunny Castle. */
  const book = new StickerBook();
  function showCertificate(): void {
    photo.showCard(royalCertificate(CASTLE_STICKERS.map((x) => x.icon)), "Your Royal Explorer certificate! A grown-up can save it to print, then write your name on the line.");
  }
  hud.onCertificate = () => { if (sm.is("playing")) showCertificate(); };
  function showStickers(): void {
    hud.setCastleStickers(world.thrones.length ? CASTLE_STICKERS.map((x) => ({ icon: x.icon, name: x.name, got: book.has(x.id) })) : null);
  }
  /** A playground tip, at most once every 20 s so a kid going round and round isn't nagged. */
  function playHello(msg: string): void {
    if (elapsed - playToast < 20 && playToast > 0) return;
    playToast = elapsed;
    hud.showToast(msg);
  }
  function sticker(id: StickerId): void {
    if (!book.award(id)) return;
    const st = CASTLE_STICKERS.find((x) => x.id === id)!;
    audio.sfx("star");
    hud.popSticker(st.icon, st.name, book.count, book.total);
    showStickers();
    if (book.count === book.total) {
      earn(50);
      hud.setCoins(bank);
      window.setTimeout(() => {
        audio.sfx("win");
        hud.showToast("🏆 Every castle sticker! You're a Royal Explorer of Sunny Castle! +50 coins");
      }, 3600);
      window.setTimeout(() => { if (sm.is("playing")) showCertificate(); }, 6500);
    }
  }

  /** A gentle gold sparkle over the nearest castle thing this kid has no sticker for yet. */
  let guideT = 0, guideId: string | null = null;
  const GUIDE = new THREE.Vector3();
  function stickerSpot(id: StickerId): THREE.Vector3 | null {
    const v = (q: THREE.Vector3 | undefined, dy = 0) => (q ? GUIDE.set(q.x, q.y + dy, q.z) : null);
    switch (id) {
      case "throne": return v(world.thrones[0]?.seat, 1.6);
      case "feast": return null;
      case "bell": return v(world.bells[0]?.pos, 2.6);
      case "rings": { const c = world.tilt?.centres[0]; return c ? GUIDE.set(c[0], c[1] + 1.5, c[2]) : null; }
      case "dragon": return v(world.dragon?.perch, 2.5);
      case "slide": return v(world.slides.find((x) => !x.play)?.board, 1.8);
      case "fireworks": return v(world.fireworks[0]?.pos, 1.6);
      case "helmet": return v(world.armours[0]?.pos, 2.4);
      case "song": return v(world.chimes[0]?.stones[3], 1.2);
      case "treasure": return v(world.treasures[0]?.chest, 1.8);
      case "peacock": return v(world.peacocks[0]?.pos[0], 1.8);
      case "bouncy": { const b = world.bouncies[0]; return b ? GUIDE.set((b.min.x + b.max.x) / 2, b.min.y + 3.6, (b.min.z + b.max.z) / 2) : null; }
      case "catapult": return v(world.catapults[0]?.pos, 2.2);
      case "bread": return v(world.ovens[0]?.pos, 2.4);
      case "puppets": return v(world.theatres[0]?.pos, 3.2);
      case "garden": return v(world.gardens[0]?.buds[1], 1.8);
      case "swing": { const sw = world.swings.find((x) => !x.play); return sw ? GUIDE.set(sw.pivot.x, sw.pivot.y + 0.6, sw.pivot.z) : null; }
      case "fish": case "fish5": return v(world.fishings[0]?.pos, 2.0);
      case "sandcastle": return v(world.sandcastles[0]?.pos, 1.6);
    }
    return null;
  }
  function updateGuide(dt: number): void {
    guideT -= dt;
    if (guideT > 0 || !world.thrones.length) return;
    guideT = 0.7;
    const p = players[0];
    if (!p || p.riding) return;
    let best: THREE.Vector3 | null = null, bestD = 22;
    guideId = null;
    const at = new THREE.Vector3();
    for (const st of CASTLE_STICKERS) {
      if (book.has(st.id)) continue;
      const q = stickerSpot(st.id);
      if (!q) continue;
      const d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z);
      if (d < bestD && d > 1.2) { bestD = d; best = at.copy(q); guideId = st.id; }
    }
    if (best) particles.burst(best.x, best.y, best.z, 0xffe066, 7, 1.2, 0.8, -0.6);
  }

  /** The oven rings when the bread is ready; the puppet show tells its story scene by scene. */
  let ovenWas = false, showScene = -1, showsSeen = 0, gardenDone = false, swungYet = false;
  /** "Twinkle, Twinkle, Little Star" (a French folk tune, long out of copyright): C major steps and lengths. */
  const TWINKLE: [number, number][] = [
    [0, 0.32], [0, 0.32], [4, 0.32], [4, 0.32], [5, 0.32], [5, 0.32], [4, 0.64],
    [3, 0.32], [3, 0.32], [2, 0.32], [2, 0.32], [1, 0.32], [1, 0.32], [0, 0.64],
    [4, 0.32], [4, 0.32], [3, 0.32], [3, 0.32], [2, 0.32], [2, 0.32], [1, 0.64],
    [4, 0.32], [4, 0.32], [3, 0.32], [3, 0.32], [2, 0.32], [2, 0.32], [1, 0.64],
    [0, 0.32], [0, 0.32], [4, 0.32], [4, 0.32], [5, 0.32], [5, 0.32], [4, 0.64],
    [3, 0.32], [3, 0.32], [2, 0.32], [2, 0.32], [1, 0.32], [1, 0.32], [0, 0.8],
  ];
  const FISH_NAMES = ["an orange goldfish", "a blue tang", "a pink snapper", "a green perch", "a purple rainbow fish"];
  const fishKinds = new Set<number>();
  let fishAll = false, fishFirst = false, fishWas = "idle", scWashAt = 0, sandPaid = false;
  const SHOW_LINES = [[
    "🎭 The puppet show is starting: Noah's Ark!",
    "🚢 Noah built a great big boat, just like God told him to.",
    "🦒 The animals came in, two by two!",
    "🕊️ The dove came back with an olive leaf. The flood was over!",
    "🌈 God put a rainbow in the sky: a promise to the whole earth! (Genesis 9:13)",
  ], [
    "🎭 The puppet show is starting: Jonah and the Big Fish!",
    "⛵ Jonah ran away from God on a boat, and a big storm came!",
    "🐋 Splash! Jonah fell in, and a great big fish swallowed him up!",
    "🙏 Inside the fish, Jonah prayed to God, and God heard him.",
    "☀️ The fish put Jonah out on dry land. God gives second chances! (Jonah 2:10)",
  ], [
    "🎭 The puppet show is starting: Daniel and the Lions!",
    "🙏 Daniel prayed to God every day, even when the king said not to.",
    "🦁 So Daniel was put into a den of lions!",
    "👼 God sent an angel, and the lions just lay down and went to sleep!",
    "☀️ In the morning Daniel was safe! \"My God hath sent his angel.\" (Daniel 6:22)",
  ], [
    "🎭 The puppet show is starting: David the Shepherd Boy!",
    "🐑 David looked after his father's sheep on the hills.",
    "🎵 He played his harp and sang songs to God.",
    "🐑 A little lamb got lost, so David went and found it and brought it home!",
    "👑 God chose David to be king one day! \"The LORD is my shepherd.\" (Psalm 23:1)",
  ]];
  function updateBakery(): void {
    const ov = world.ovens[0];
    if (ov) {
      const r = ov.ready();
      if (r && !ovenWas) {
        audio.sfx("bell");
        hud.showToast("🍞 Ding! The bread is ready. Come and eat it while it's warm!");
      }
      ovenWas = r;
    }
    const fsh = world.fishings[0];
    if (fsh) {
      const st = fsh.state();
      if (st === "bite" && fishWas !== "bite") { audio.sfx("splash"); hud.showToast("🎣 A bite! Quick, reel it in!"); }
      if (fsh.gotAway()) hud.showToast("🐟 Oh! The fish got away. Cast again!");
      fishWas = st;
    }
    const sand = world.sandcastles[0];
    if (sand && scWashAt > 0 && timer >= scWashAt) {
      scWashAt = 0;
      sand.wash();
      audio.sfx("splash");
      hud.showToast("🌊 Whoosh! The wave washed the sandcastle away. Jesus said a wise man builds his house on the rock, not on the sand. (Matthew 7:24-27)");
      if (!sandPaid) { sandPaid = true; earn(10); hud.setCoins(bank); }
    }
    const gd = world.gardens[0];
    if (gd && !gardenDone && gd.bloomed() === gd.buds.length) {
      gardenDone = true;
      sticker("garden");
      audio.sfx("win");
      earn(15);
      hud.setCoins(bank);
      cheerNear(gd.buds[0], 20);
      particles.burst(gd.buds[1].x, gd.buds[1].y + 1.5, gd.buds[1].z, 0xff9ecf, 30, 3.5, 1, 4);
      hud.showToast("🦋 The whole garden is in bloom, and here come the butterflies! +15 coins \"Consider the lilies of the field, how they grow.\" (Matthew 6:28)");
    }
    const th = world.theatres[0];
    if (!th) return;
    const sc = th.scene();
    if (sc === showScene) return;
    if (sc >= 0) {
      const story = th.story();
      hud.showToast(SHOW_LINES[story][sc]);
      if (sc === 2) audio.sfx(story === 0 ? "baa" : story === 1 ? "splash" : story === 2 ? "roar" : "bell");
      if (sc === 3 && story === 3) audio.sfx("baa");
    } else if (showScene === 4) {
      audio.sfx("win");
      cheerNear(th.pos, 20);
      showsSeen++;
      sticker("puppets");
      if (showsSeen === 1) { earn(10); hud.setCoins(bank); hud.showToast("👏 The end! Hooray! +10 coins for watching."); }
      else hud.showToast("👏 The end! Hooray!");
    }
    showScene = sc;
  }

  /** The catapult's pom-poms land on the target raft (coins) or splash in the sea. */
  let catHits = 0;
  function updateCatapult(): void {
    for (const c of world.catapults) c.onLand ??= (hit, close, at) => {
      audio.sfx("splash");
      particles.burst(at.x, at.y + 0.3, at.z, hit ? 0xffd93d : 0xbfe8ff, hit ? 24 : 12, 3, 0.8, 4);
      if (!hit) {
        hud.showToast(close ? "🎯 So close! Try again!" : "💦 Splash! Tip: fling just as the raft gets to the end of its trip.");
        return;
      }
      catHits++;
      sticker("catapult");
      audio.sfx("coin");
      audio.sfx("win");
      earn(5);
      hud.setCoins(bank);
      cheerNear(players[0].pos, 20);
      hud.showToast(catHits === 1
        ? "🎯 Bullseye! +5 coins! \"I press toward the mark for the prize.\" (Philippians 3:14)"
        : `🎯 Bullseye! +5 coins! That's ${catHits} hits!`);
    };
  }

  /** "Jesus loves me, this I know, for the Bible tells me so" on the singing stones (0 = C). */
  const SONG = [4, 2, 2, 1, 2, 4, 4, 5, 5, 7, 5, 5, 4, 4];
  const chimeOn = new Map<Player, number>();
  let songAt = 0, songWon = false, songShown = -1;
  function updateChimes(): void {
    const ch = world.chimes[0];
    if (!ch) return;
    for (const p of players) {
      let on = -1;
      if (p.onGround && !p.riding) on = ch.stones.findIndex((s) => Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 0.46 && Math.abs(p.pos.y - s.y) < 0.5);
      const was = chimeOn.get(p) ?? -1;
      chimeOn.set(p, on);
      if (on < 0 || on === was) continue;
      audio.note(on);
      ch.press(on);
      particles.burst(ch.stones[on].x, ch.stones[on].y + 0.4, ch.stones[on].z, 0xfff3a0, 6, 1.5, 0.5, 2);
      if (on !== SONG[songAt]) continue;
      songAt++;
      if (songAt === 1) hud.showToast("🎵 Follow the glowing stone! Hop to play the same note again.");
      if (songAt < SONG.length) continue;
      songAt = 0;
      cheerNear(p.pos, 20);
      audio.sfx("win");
      particles.burst(p.pos.x, p.pos.y + 2, p.pos.z, 0xff6bd6, 24, 3.5, 1, 4);
      sticker("song");
      if (!songWon) {
        songWon = true;
        earn(25);
        hud.setCoins(bank);
      }
      hud.showToast("🎶 \"Jesus loves me, this I know!\" Beautiful singing! \"O sing unto the LORD a new song.\" (Psalm 96:1)");
    }
    if (songShown !== songAt) {
      songShown = songAt;
      ch.guide(SONG[songAt]);
    }
  }
  const SLIDE_T = new THREE.Vector3();

  function updateMounts(dt: number, axes: (i: number) => { wishX: number; wishZ: number }, jumps: boolean[]): void {
    let hurry = false;
    for (const [p, m] of [...mounts]) {
      const i = Math.max(0, players.indexOf(p));
      if (m === "animal") {
        if (!herds.ridden(p)) { p.riding = false; mounts.delete(p); continue; }
        const a = axes(i);
        const r = herds.steer(p, a.wishX, a.wishZ, jumps[i] ?? false, dt, {
          collide: (pos, rad) => world.resolveSolids(pos, rad),
          blocked: (x, z) => world.def.sea !== undefined && (world.groundAt(x, z, 40)?.y ?? -9) < world.def.sea - 0.7,
        });
        if (r.leapt) audio.sfx("jump");
        continue;
      }
      if (m === "slide") {
        const sl = sliding.get(p);
        if (!sl) { p.riding = false; p.seated = false; mounts.delete(p); continue; }
        const u = Math.min(1, sl.s / sl.len);
        const tan = sl.path.getTangentAt(u, SLIDE_T);
        // gravity pulls along the slope; a little rub and air slow it to a fun, safe speed
        sl.v = Math.min(8.5, Math.max(2.5, sl.v + (-tan.y * 9.8 - 0.6 - 0.04 * sl.v * sl.v) * dt));
        sl.s += sl.v * dt;
        if (sl.s >= sl.len) {
          // out the end and plop into the hay
          sliding.delete(p);
          mounts.delete(p);
          p.riding = false;
          p.seated = false;
          if (sl.play) {
            // off the end onto the soft mat, onto your feet
            p.pos.addScaledVector(SLIDE_T.set(tan.x, 0, tan.z).normalize(), 0.5);
            p.bounce(2.2);
            audio.sfx("land");
            particles.burst(p.pos.x, p.pos.y + 0.2, p.pos.z, 0xd9785f, 12, 2.2, 0.6, 5);
            playHello("🛝 Wheee! Run round to the steps for another go!");
            continue;
          }
          p.pos.addScaledVector(SLIDE_T.set(tan.x, 0, tan.z).normalize(), 1.6);
          p.bounce(4.5);
          audio.sfx("rustle");
          audio.sfx("land");
          particles.burst(p.pos.x, p.pos.y + 0.5, p.pos.z, 0xe9c46a, 22, 3.5, 0.9, 6);
          sticker("slide");
          hud.showToast("🛝 Wheee! Into the hay! Climb back up the wall for another go!");
          continue;
        }
        sl.path.getPointAt(Math.min(1, sl.s / sl.len), p.pos);
        p.pos.y -= 0.18; // seated on the chute's bottom, legs along it
        p.vel.set(0, 0, 0);
        p.facing = Math.atan2(tan.x, tan.z);
        p.group.rotation.y = p.facing;
        continue;
      }
      if (m === "swing") {
        const st = swinging.get(p);
        if (!st) { p.riding = false; p.seated = false; mounts.delete(p); continue; }
        st.t += dt;
        // a push on the stick (after settling in) hops off; otherwise it swings higher and higher
        const a = axes(i);
        if (st.t > 0.8 && Math.hypot(a.wishX, a.wishZ) > 0.3) { swingOff(p); continue; }
        st.amp = Math.min(0.85, st.amp + dt * 0.12);
        const ang = st.amp * Math.sin(st.t * 2.1);
        st.sw.set(ang);
        const L = st.sw.rope;
        p.pos.set(st.sw.pivot.x + st.sw.dir.x * Math.sin(ang) * L, st.sw.pivot.y - Math.cos(ang) * L - 0.45, st.sw.pivot.z + st.sw.dir.z * Math.sin(ang) * L);
        p.vel.set(0, 0, 0);
        p.facing = st.sw.facing;
        p.group.rotation.y = p.facing;
        continue;
      }
      if (m === "pole") {
        const st = poling.get(p);
        if (!st) { p.riding = false; p.standRide = false; mounts.delete(p); continue; }
        const pole = st.th.pole;
        // hands round the pole, sliding down faster and faster (but gently at the bottom)
        st.v = Math.min(4.5, st.v + 7 * dt);
        st.y -= st.v * dt;
        if (st.y <= pole.bottom.y) {
          poling.delete(p);
          mounts.delete(p);
          p.riding = false;
          p.standRide = false;
          p.holdAt = null;
          p.pos.set(pole.bottom.x + 0.45, pole.bottom.y, pole.bottom.z);
          p.vel.set(0, 0, 0);
          audio.sfx("land");
          particles.burst(p.pos.x, p.pos.y + 0.1, p.pos.z, 0x3fbf6b, 10, 2, 0.4, 5);
          hud.showToast("🚒 Whoosh! Down the pole like a fire fighter! Up the steps for another go.");
          continue;
        }
        p.pos.set(pole.top.x - 0.32, st.y, pole.top.z);
        p.holdAt = (p.holdAt ?? new THREE.Vector3()).set(pole.top.x - 0.05, st.y + 1.35, pole.top.z);
        p.vel.set(0, 0, 0);
        p.facing = Math.PI / 2;
        p.group.rotation.y = p.facing;
        continue;
      }
      if (m === "zip") {
        const st = zipping.get(p);
        if (!st) { p.riding = false; p.standRide = false; mounts.delete(p); continue; }
        const zl = st.zl;
        const u = Math.min(1, st.s / zl.len);
        const tan = zl.path.getTangentAt(u, SLIDE_T);
        // gravity down the cable, a little rub and air; the brake near the end slows it gently
        st.v = Math.min(8, Math.max(1.2, st.v + (-tan.y * 9.8 - 0.25 - 0.03 * st.v * st.v) * dt));
        const left = zl.len - st.s;
        if (left < 5) st.v = Math.min(st.v, 1.0 + left * 1.2);
        st.s += st.v * dt;
        if (st.s >= zl.len) {
          // let go at the bumper and drop onto the mat
          zipping.delete(p);
          mounts.delete(p);
          zl.release();
          p.riding = false;
          p.standRide = false;
          p.holdAt = null;
          p.vel.set(1.2, 0, 0);
          audio.sfx("land");
          particles.burst(p.pos.x, p.pos.y + 0.2, p.pos.z, 0x3fbf6b, 10, 2, 0.5, 5);
          hud.showToast("🧗 What a ride! The steps up the tower are round the back for another go.");
          continue;
        }
        zl.ride(st.s / zl.len);
        const h = zl.handle(p.holdAt ?? new THREE.Vector3());
        p.holdAt = h;
        p.pos.set(h.x - 0.12, h.y - zl.hang + 0.45, h.z);
        p.vel.set(0, 0, 0);
        p.facing = zl.facing;
        p.group.rotation.y = p.facing;
        continue;
      }
      if (m === "roundabout") {
        const st = spinning.get(p);
        if (!st) { p.riding = false; p.standRide = false; mounts.delete(p); continue; }
        st.t += dt;
        const a = axes(i);
        if (st.t > 0.8 && Math.hypot(a.wishX, a.wishZ) > 0.3) { roundaboutOff(p); continue; }
        // it picks up speed as the kid runs it round, then they ride (a gentle top speed)
        const rb = st.rb;
        rb.ride = true;
        rb.spin = Math.min(1.6, rb.spin + dt * 0.7);
        // one whole turn: a happy whee
        const turned = Math.abs(rb.angle - st.was);
        if (turned > Math.PI * 2) {
          st.was = rb.angle;
          st.laps++;
          audio.sfx("whee");
          if (st.laps === 3) hud.showToast("🎠 Round and round! \"O give thanks unto the LORD; for he is good.\" (Psalm 136:1)");
        }
        // stand on the disc just behind the handle, holding it
        const ha = (st.h / 4) * Math.PI * 2 - rb.angle;
        const ka = ha + 0.42;
        p.pos.set(rb.centre.x + Math.cos(ka) * 0.95, rb.centre.y, rb.centre.z + Math.sin(ka) * 0.95);
        p.vel.set(0, 0, 0);
        p.holdAt = rb.handle(st.h, p.holdAt ?? new THREE.Vector3());
        // face the way it's carrying them (the disc turns ka downward)
        p.facing = Math.atan2(Math.sin(ka), -Math.cos(ka));
        p.group.rotation.y = p.facing;
        continue;
      }
      if (m === "carousel") {
        const st = carouseling.get(p);
        if (!st) { p.riding = false; p.saddle = null; mounts.delete(p); continue; }
        st.t += dt;
        const a = axes(i);
        if (st.t > 0.8 && Math.hypot(a.wishX, a.wishZ) > 0.3) { carouselOff(p); continue; }
        const cs = st.cs;
        if (cs.angle - st.was > Math.PI * 2) {
          st.was = cs.angle;
          st.laps++;
          if (st.laps === 2 && !carouselStars) {
            carouselStars = true;
            earn(10);
            hud.setCoins(bank);
            audio.sfx("win");
            particles.burst(p.pos.x, p.pos.y + 1.6, p.pos.z, 0xffd93d, 20, 2.5, 0.8, 5);
            hud.showToast("🌟 Twinkle, twinkle! +10 coins \"Ye shine as lights in the world.\" (Philippians 2:15)");
          }
        }
        cs.seat(st.h, p.pos);
        p.pos.y -= 0.45; // seated hips sit ~0.45 above the feet
        p.vel.set(0, 0, 0);
        p.facing = cs.facing(st.h);
        p.group.rotation.y = p.facing;
        p.saddle = { speed: cs.spin * 2.2, phase: (cs.angle * 4 / (Math.PI * 2) + st.h * 0.33) % 1 };
        continue;
      }
      if (m === "seesaw") {
        const st = seesawing.get(p);
        if (!st) { p.riding = false; p.seated = false; mounts.delete(p); continue; }
        st.t += dt;
        const a = axes(i);
        if (st.t > 0.8 && Math.hypot(a.wishX, a.wishZ) > 0.3) { seesawOff(p); continue; }
        // push off with the feet at the bottom: up goes the kid, down comes Teddy
        const tilt = 0.33 * Math.cos(st.t * 2.3);
        st.ss.tilt = tilt;
        const low = tilt > 0.3;
        if (low && !st.low) {
          st.ups++;
          audio.sfx("boing");
          particles.burst(st.ss.seat.x, st.ss.seat.y - 0.1, st.ss.seat.z, 0xd9785f, 8, 1.6, 0.5, 4);
        }
        st.low = low;
        st.ss.seatAt(p.pos);
        p.pos.y -= 0.45;
        p.vel.set(0, 0, 0);
        p.facing = st.ss.facing;
        p.group.rotation.y = p.facing;
        if (st.ups === 4) { st.ups++; hud.showToast("🧸 Up and down with Teddy! \"A friend loveth at all times.\" (Proverbs 17:17)"); }
        continue;
      }
      if (m === "train") {
        const st = trainRiding.get(p);
        const tr = world.trains[0];
        if (!st || !tr) { p.riding = false; p.seated = false; mounts.delete(p); continue; }
        st.t += dt;
        const a = axes(i);
        if (st.t > 0.8 && tr.stoppedAt() >= 0 && Math.hypot(a.wishX, a.wishZ) > 0.3) { trainOff(p); continue; }
        p.facing = tr.seat(st.seat, p.pos);
        p.group.rotation.y = p.facing;
        p.vel.set(0, 0, 0);
        continue;
      }
      if (m === "throne") {
        // any push of the stick or move keys: stand up
        const a = axes(i);
        if (Math.hypot(a.wishX, a.wishZ) > 0.3) standUp(p);
        continue;
      }
      if (m === "balloon") {
        const b = world.balloon;
        if (!b || b.state !== "flight") {
          // back on the field: climb out beside the basket
          if (b) b.dropOff(p.pos);
          p.vel.set(0, 0, 0);
          p.riding = false;
          p.standRide = false;
          mounts.delete(p);
          audio.sfx("checkpoint");
          hud.showToast("🎈 What a view! \"The heavens declare the glory of God.\" (Psalm 19:1)");
          continue;
        }
        if (b.roared) audio.sfx("burner");
        b.seat(p.pos);
        p.vel.set(0, 0, 0);
        continue;
      }
      if (m === "dragon") {
        const d = world.dragon;
        if (!d || d.state !== "tour") {
          // landed back on the keep: hop off beside him
          if (d) d.dropOff(p.pos);
          p.vel.set(0, 0, 0);
          p.riding = false;
          p.saddle = null;
          mounts.delete(p);
          audio.sfx("checkpoint");
          hud.showToast("🐉 What a flight! Sparky waves his tail goodbye.");
          continue;
        }
        d.seat(p.pos);
        p.pos.y -= 0.45; // the kid's seated hips sit ~0.45 above their feet
        p.vel.set(0, 0, 0);
        p.facing = d.yaw;
        p.group.rotation.y = d.yaw;
        p.saddle = { speed: Math.min(d.speed, 7), phase: (d.flap / (Math.PI * 2)) % 1 };
        continue;
      }
      m.turned += dt * 0.12 * world.ferrisSpin;
      const height = world.ferrisSeat(m.cab, p.pos);
      p.vel.set(0, 0, 0);
      p.facing = world.ferrisFacing;
      p.group.rotation.y = p.facing;
      if (m.down) hurry = true;
      if ((m.turned > Math.PI * 2 - 0.15 || (m.down && m.turned > 0.4)) && height < 0.25) {
        const gate = world.ferrisGate!;
        p.pos.set(gate.x, gate.y + 0.1, gate.z);
        p.riding = false;
        mounts.delete(p);
        audio.sfx("checkpoint");
        if (!m.down) hud.showToast("🎡 What a view! You can see the whole city from up there!");
      }
    }
    world.ferrisSpin = hurry ? 7 : 1;
  }

  /**
   * Where a thrown stick lands: about 7 m the way the kid faces (or away from the kennel if they face
   * it), pulled in until it's on dry, open ground a dog can run to.
   */
  function fetchLanding(p: Player, kn: World["kennels"][number] | undefined): THREE.Vector3 {
    let dx = Math.sin(p.facing), dz = Math.cos(p.facing);
    if (kn && Math.hypot(p.pos.x - kn.centre.x, p.pos.z - kn.centre.z) < 4) {
      const ax = p.pos.x - kn.centre.x, az = p.pos.z - kn.centre.z, al = Math.hypot(ax, az) || 1;
      if (dx * (-ax / al) + dz * (-az / al) > 0.2) { dx = ax / al; dz = az / al; }
    }
    const sea = world.def.sea ?? -99;
    for (let d = 7; d >= 2.5; d -= 0.5) {
      const x = p.pos.x + dx * d, z = p.pos.z + dz * d;
      const g = world.groundAt(x, z, p.pos.y + 1.2);
      if (!g || g.y < sea + 0.08 || Math.abs(g.y - p.pos.y) > 1.2) continue;
      if (world.solids.some((s) => x > s.minX - 0.4 && x < s.maxX + 0.4 && z > s.minZ - 0.4 && z < s.maxZ + 0.4 && (s.minY ?? 0) < 2)) continue;
      if (rides.some((v) => v.group.visible && Math.hypot(v.pos.x - x, v.pos.z - z) < 4.2)) continue; // not under a helicopter or a car
      return new THREE.Vector3(x, g.y, z);
    }
    return new THREE.Vector3(p.pos.x + dx * 2, p.pos.y, p.pos.z + dz * 2);
  }

  /** Where a pet should stand near (x, z): on the ground, or paddling at the water's surface. */
  function petGroundY(x: number, z: number, kidY: number): number {
    if (stageOn && stage) return stage.stand.y;
    const g = world.groundAt(x, z, kidY + 0.4)?.y ?? kidY;
    return world.def.sea !== undefined ? Math.max(g, world.def.sea - 0.2) : g;
  }

  // world models (trees, plants, rocks, city buildings): redraw the scenery once they arrive;
  // human-looking characters: load the model files, then swap them in for the cartoon kids.
  // The page reports ready (__GAME_READY__) once both have arrived (or failed, or 20 s passed),
  // so nothing waits on a game that is about to pause for a moment to swap models in.
  let modelsSettled = false;
  const settleTimer = window.setTimeout(() => { modelsSettled = true; }, 20000);
  Promise.all([
    loadEnvKit().then((ok) => {
      if (ok && !disposed) world.refreshDecor();
    }),
    loadHumanKit().then((ok) => {
      if (ok && !disposed) swapInHumans();
    }),
    loadPeopleKit().then((ok) => {
      if (ok && !disposed) npcs.refreshLooks(); // grown-up villagers
    }),
    loadCarKit().then((ok) => {
      if (ok && !disposed) traffic.dressAll();
    }),
  ]).finally(() => {
    modelsSettled = true;
    clearTimeout(settleTimer);
  });

  /** Rebuild every character with the human models, keeping where everyone is. */
  function swapInHumans(): void {
    if (players.some((p) => p.riding) || launchT >= 0) {
      humansPending = true; // never pull a kid out of a ride; this runs again on the next level
      return;
    }
    humansPending = false;
    const kept = players.map((p) => ({ pos: p.pos.clone(), vel: p.vel.clone(), facing: p.facing, glide: p.glideEnabled }));
    makePlayers(players.length === 2);
    players.forEach((p, i) => {
      const k = kept[i];
      if (!k) return;
      p.pos.copy(k.pos);
      p.vel.copy(k.vel);
      p.facing = k.facing;
      p.group.rotation.y = k.facing;
      p.glideEnabled = k.glide;
      p.invuln = 0;
    });
    npcs.refreshLooks();
    for (const id of [...remotes.keys()]) removeRemote(id); // they come straight back on their next packet
  }

  /** Easy mode and online play refill hearts instead of ending the game. */
  function forgiving(): boolean {
    return profile.easy || net !== null;
  }

  function computeMaxHearts(): number {
    return 3 + (buddies.has("turtle") ? 1 : 0);
  }

  function unlockedLevel(): number {
    const v = storage.get<number>(UNLOCKED_KEY, 0);
    return Math.min(Math.max(0, v), LEVELS.length - 1);
  }

  /** The big open-world level (the one with a sea). */
  function islandLevel(): number {
    return LEVELS.findIndex((l) => l.sea !== undefined);
  }

  /** Where Play begins: the level a link asks for, else the last place visited, else Adventure Island. */
  function startLevel(): number {
    if (new URLSearchParams(location.search).has("level")) return requestedStartLevel();
    const last = storage.get<number>("lastPlace", -1);
    return Number.isInteger(last) && last >= 0 && last < LEVELS.length ? last : islandLevel();
  }

  function requestedStartLevel(): number {
    // ?level=N jumps straight into a level (used by the playtest harness; harmless for players)
    const raw = Number(new URLSearchParams(location.search).get("level") ?? "0");
    if (!Number.isFinite(raw)) return 0;
    return Math.min(Math.max(0, Math.floor(raw)), LEVELS.length - 1);
  }

  /** Player 2, when two share this device: another kid saved here, or a made-up friend (null). */
  let friend: { look: Look; hat: number; name: string } | null = null;
  /** What to call them in Sports Day: their nicknames if both are kids of this device, or Player 1 and 2. */
  const playerName = (k: number): string => (friend ? (k === 0 ? nameText(profile.name) : friend.name) : `Player ${k + 1}`);
  /** Player 2 as a little flying star (helperstar.ts), for somebody much younger; or an ordinary child (null). */
  let helper: HelperStar | null = null;
  let helperNext = false;
  /** The star is out (not put away for a party game, when player 2 is a child like any other). */
  const starOut = (): boolean => !!helper && !partyOn();
  /** Two children: a coloured name tag each, the same colour as their stick on a touch screen. */
  const twoTags: THREE.Sprite[] = [];

  function makePlayers(coop: boolean): void {
    for (const p of players) {
      scene.remove(p.group);
    }
    for (const t of twoTags) disposeSprite(t);
    twoTags.length = 0;
    helper?.dispose();
    helper = null;
    for (const b of blobs) scene.remove(b);
    for (const b of bubbles) b.clear();
    players.length = 0;
    blobs.length = 0;
    bubbles.length = 0;
    const palettes = coop
      ? [lookOf(safeLook(profile)), lookOf(friend?.look ?? safeLook({
        body: profile.body + 1, outfit: profile.outfit + 1, skin: profile.skin + 2, hair: profile.hair + 1, hairColor: profile.hairColor + 2,
        glasses: profile.glasses + 1, clothes: profile.clothes + 1,
      }))]
      : [lookOf(safeLook(profile))];
    for (const pal of palettes) {
      const p = new Player(pal);
      if (players.length === 0) p.setHat(profile.hat);
      else if (friend) p.setHat(friend.hat);
      if (coop) {
        const k = players.length;
        const tag = makeTextSprite(playerName(k), { bg: k ? "rgba(249,115,22,0.94)" : "rgba(47,125,246,0.94)", fg: "#ffffff", size: 44, height: 0.36 });
        tag.position.y = 2.3;
        p.group.add(tag);
        twoTags.push(tag);
      }
      players.push(p);
      bubbles.push(new Bubble(p.group, 2.75));
      scene.add(p.group);
      const blob = new THREE.Mesh(blobGeo, blobMat);
      blob.rotation.x = -Math.PI / 2;
      blobs.push(blob);
      scene.add(blob);
    }
    input.setTwo(coop);
    hud.setTwo(coop, coop && helperNext);
    if (coop && helperNext) helper = new HelperStar(scene, world, "Helper Star");
  }

  function loadLevel(i: number): void {
    batcher.clear(); // (the new level gets its own batches once it settles)
    clearSad();
    starTrail?.dispose();
    starTrail = null;
    derby?.dispose();
    derby = null;
    sports?.dispose();
    sports = null;
    paradeHome();
    greeted.clear();
    if (beacon.active) stopBeacon(); // (before the new level sets its own sky and fog)
    stopStorm();
    stormPending = false;
    clearWeather();
    levelIdx = i;
    selfie = null;
    sightsee = null;
    photo.reset();
    world.owned = owned;
    world.buildLevel(i, scene);
    for (const e of world.easels) e.show(paint.canvas);
    // each world's light: a sunset city glows warm
    const light = world.def.light;
    sun.color.setHex(light?.sun ?? 0xfff5dd);
    hemi.color.setHex(light?.sky ?? 0xffffff);
    hemi.groundColor.setHex(light?.ground ?? 0x88aa66);
    {
      const d = world.def;
      const dark = d.space || d.night;
      makeSkyLight(
        d.skyTop ?? new THREE.Color(d.sky).multiplyScalar(dark ? 1 : 0.62).getHex(),
        dark ? d.sky : new THREE.Color(d.sky).lerp(new THREE.Color(0xffffff), 0.45).getHex(),
        new THREE.Color(d.grass).multiplyScalar(0.55).getHex(),
      );
      scene.environmentIntensity = dark ? 0.4 : DAY.env;
      hemi.intensity = dark ? (softwareGl ? 0.85 : 0.45) : softwareGl ? 1.0 : DAY.hemi;
      // evening where the kid is: Adventure Island turns golden (still bright enough to play)
      sun.intensity = dark ? 1.7 : DAY.sun;
      if (d.name === HUB && !dark && isDusk()) {
        sun.color.setHex(0xffb27a);
        sun.intensity = 1.75;
        hemi.color.setHex(0xffd2b8);
        hemi.groundColor.setHex(0x7a6a88);
        scene.background = new THREE.Color(0xf6a98a);
        if (scene.fog instanceof THREE.Fog) scene.fog.color.setHex(0xf3b9a0);
        makeSkyLight(0x7d6bc4, 0xffb08a, new THREE.Color(d.grass).multiplyScalar(0.45).getHex());
        scene.environmentIntensity = 0.58;
      }
    }
    traffic.build(world.def.traffic ?? []);
    herds.build(world.def.herds ?? []);
    pigeons.build(world.def.pigeons ?? [], (x, z) => world.groundAt(x, z, 2)?.y ?? 0);
    spots.build(world.decorSpots());
    quests.build(QUESTS, world.def.name, world.decorSpots().filter((d) => d.t === "tree"));
    questLabel = "";
    {
      const lh = (world.def.buildings ?? []).find((b) => b.lighthouse);
      storyQueue.length = 0;
      finaleBursts = 0;
      const intro = story.enter({
        level: world.def.name,
        sky: i < LEVELS.findIndex((l) => l.station),
        ground: (x, z, y) => world.groundAt(x, z, y)?.y ?? 0,
        npc: (name) => npcs.items.find((n) => n.def.name === name)?.p.pos ?? null,
        shop: (sign) => world.shops.find((o) => o.sign === sign)?.at ?? null,
        portal: world.portalPos,
        station: world.stationPos,
        lighthouse: lh ? { x: lh.x, z: lh.z, h: lh.h } : null,
        questDone,
      });
      if (intro) {
        // a kid whose first stop isn't Adventure Island hears how it all began first
        if (intro.id !== "island" && !story.hasSeen("island")) storyQueue.push({ card: story.card("prologue"), seen: "island" });
        storyQueue.push({ card: story.card("intro", intro), seen: intro.id });
        // a brand-new story begins on the island with the storm itself (then this page)
        stormPending = intro.id === "island" && !story.hasSeen("island") && !!lh && world.def.sea !== undefined;
      }
      storyQueueAt = elapsed + 0.9;
      hud.setStory(null);
      if (world.def.lostBoat && world.def.sea !== undefined) lostBoat.place(world.def.lostBoat, world.def.sea, !story.enabled || story.finished);
      else lostBoat.hide();
      skipperSaid = "";
      boatToastAt = -1;
      scheduleShower(true);
    }
    scrolls.build((world.def.scrolls ?? []).flatMap(([x, y, z, ref]) => {
      const k = LIBRARY.findIndex((v) => v.ref === ref);
      return k >= 0 ? [[x, y, z, k] as [number, number, number, number]] : [];
    }));
    {
      const d = world.def;
      const watery = d.sea !== undefined || d.ocean === true;
      audio.setTrack(watery ? "island" : d.snow || d.space ? "snow" : d.carSpawn ? "city" : "meadow", d.sea !== undefined);
      audio.setSong(SONG_FOR[d.name] ?? (watery ? "island" : d.snow ? "snow" : d.space ? "space" : d.night ? "night" : d.carSpawn ? "city" : "meadow"));
    }
    stars.build(world.starSpots);
    slimes.build(world.slimeSpecs);
    birds.build(world.def.birds ?? []);
    hedgehogs.build(world.def.hedgehogs ?? []);
    pickups.build(world.def.coins ?? [], world.def.hearts ?? [], world.def.magnets ?? [], world.def.balloons ?? []);
    chests.build(world.def.chests ?? []);
    buddies.build(world.def.buddies ?? []);
    props.build(world.def.props ?? {});
    world.setPortalUnlocked(false);

    maxHearts = computeMaxHearts();
    hearts = maxHearts;

    players.forEach((p, idx) => {
      p.respawn(world.spawn.x + idx * 1.4, world.spawn.y, world.spawn.z);
      p.glideEnabled = (world.def.freeGlide ?? false) || buddies.has("birdie");
    });
    respawn.copy(world.spawn);
    timer = 0;
    lastShownSecond = -1;
    magnetTimer = 0;
    leashTimer = 0;
    levelStartScore = score;
    camYaw = 0;
    camPitch = 0.42;

    // rides: nobody stays seated across a level load
    for (const v of rides) v.clearRiders();
    endMounts();
    showStickers();
    audio.engineStop();
    car.group.visible = world.def.carSpawn !== undefined;
    car.shoreY = world.def.sea !== undefined ? world.def.sea - 0.3 : null;
    spareCars.forEach((c, k) => {
      const at = world.def.extraCars?.[k];
      c.group.visible = at !== undefined;
      c.shoreY = car.shoreY;
      if (at) c.place(at[0], at[1], at[2], at[3]);
    });
    bikes.forEach((c, k) => {
      const at = world.def.bikes?.[k];
      c.group.visible = at !== undefined;
      c.shoreY = car.shoreY;
      if (at) c.place(at[0], world.groundAt(at[0], at[1], 6)?.y ?? 0, at[1], at[2]);
    });
    scooters.forEach((c, k) => {
      const at = world.def.scooters?.[k];
      c.group.visible = at !== undefined;
      c.shoreY = car.shoreY;
      if (at) c.place(at[0], world.groundAt(at[0], at[1], 6)?.y ?? 0, at[1], at[2]);
    });
    stationArmed = false; // (walk away from the gate you arrived at before it opens again)
    if (world.def.carSpawn) {
      const [cx, cy, cz, ch] = world.def.carSpawn;
      car.place(cx, cy, cz, ch);
    }
    boat.group.visible = world.def.boatSpawn !== undefined && world.def.sea !== undefined;
    if (world.def.boatSpawn && world.def.sea !== undefined) {
      const [bx, bz, bh] = world.def.boatSpawn;
      boat.placeBoat(bx, bz, bh, world.def.sea);
    }

    for (const [v, at] of [[heli, world.def.heliSpawn], [jet, world.def.jetSpawn]] as const) {
      v.group.visible = at !== undefined;
      if (at) v.place(at[0], at[1], at[2], at[3]);
    }
    rocket.visible = world.def.rocket !== undefined;
    launchT = -1;
    if (world.def.rocket) {
      rocketBase.set(world.def.rocket[0], world.def.rocket[1], world.def.rocket[2]);
      rocket.position.copy(rocketBase);
    }
    rings.build(world.def.rings ?? []);
    foods.build(world.def.food ?? []);
    for (const p of players) p.holdAt = null;
    soap.clear();
    bubbleCheer = false;
    kites.build(world.def.kites ? [world.def.kites[0], world.groundAt(world.def.kites[0], world.def.kites[1], 6)?.y ?? 0.3, world.def.kites[1], world.def.kites[2]] : undefined);
    fleet.build(world.def.pirates ?? [], world.def.sea ?? 0);

    if (humansPending) swapInHumans();
    npcs.build(world.def.npcs ?? [], world.def.spawn, storage.get<string[]>("friends", []), storage.get<string[]>("bestFriends", []));
    makeSports();
    pickBirthday();
    jobs.clear();
    hud.setJob(null);
    pet.setKind(profile.pet);
    pet.snapTo(world.spawn.x, world.spawn.y, world.spawn.z);
    biscuit.group.visible = world.kennels.length > 0;
    fireflies?.dispose();
    fireflies = null;
    if (world.def.name === HUB && isDusk()) {
      const spots: [number, number, number, number][] = [
        ...world.meadows.map((m) => [m.centre.x, m.centre.y, m.centre.z, 5] as [number, number, number, number]),
        ...world.ponds.map((pd) => [pd.centre.x, pd.centre.y, pd.centre.z, pd.r + 2] as [number, number, number, number]),
        ...world.campfires.map((cf) => [cf.centre.x, cf.centre.y, cf.centre.z, 5] as [number, number, number, number]),
      ];
      if (spots.length) fireflies = new Fireflies(scene, spots);
    }
    // today's challenge and surprise, on Adventure Island
    if (bottle) { bottle.open(); bottle = null; }
    if (world.def.name === HUB) {
      daily = new Daily(undefined, kindnessCan);
      // today's kindness is cheering someone up: someone feels sad a little sooner
      if (daily.kindness?.id === "cheer" && !daily.kindDone) sadAt = Math.min(sadAt, elapsed + 50 + Math.random() * 40);
      if (!daily.surpriseFound) {
        if (daily.plan.surprise === "golden-butterfly") world.meadows[0]?.addGolden();
        else {
          const spot = bottleSpot(BOTTLE_BEACHES[daily.plan.beach]);
          if (spot) bottle = buildBottle(scene, spot.x, spot.y, spot.z, spot.turn);
        }
      }
      if (daily.done < 3 && dailyToldAt !== daily.plan.day) {
        dailyToldAt = daily.plan.day;
        // (it waits for a quiet moment, so it never covers a message a kid is reading)
        const tell = (tries: number) => window.setTimeout(() => {
          if (sm.state !== "playing" || world.def.name !== HUB || !daily) return;
          if (hud.toastShowing && tries > 0) { tell(tries - 1); return; }
          const kind = daily.kindness && !daily.kindDone ? ` 💛 And a kind thing: ${daily.kindness.icon} ${daily.kindness.short}.` : "";
          if (!hud.toastShowing) hud.showToast(`📅 Today's challenge: ${daily.tasks.map((t) => `${t.icon} ${t.text}`).join(" · ")}.${kind} Tap 📅 to see it again!`);
        }, tries === 6 ? (onTouch() ? 9000 : 7000) : 2500);
        tell(6);
      }
    } else daily = null;
    showDaily();
    Pet.keepOut = world.campfires.map((cf) => ({ x: cf.centre.x, z: cf.centre.z, r: 1.0 }));
    if (lemonQueue) { scene.remove(lemonQueue.group); lemonQueue = null; }
    if (world.def.lemonade && world.lemonadeStands[0]) {
      const gy = (x: number, z: number) => world.groundAt(x, z, 3)?.y ?? 0;
      const v = (p: [number, number]) => new THREE.Vector3(p[0], gy(p[0], p[1]), p[1]);
      lemonQueue = new LemonadeQueue(world.lemonadeStands[0], world.def.lemonade.enter.map(v), world.def.lemonade.leave.map(v), gy);
      scene.add(lemonQueue.group);
    }
    if (world.kennels[0]) {
      const dr = world.kennels[0].door;
      biscuit.snapTo(dr.x - 0.9, dr.y, dr.z - 0.6);
      biscuit.group.rotation.y = -Math.PI / 2;
    }

    hud.setHearts(hearts, maxHearts);
    hud.setStars(0, stars.total);
    hud.setCoins(bank);
    hud.setMagnet(null);
    hud.setScore(score);
    hud.setLevel(`${i + 1}. ${world.def.name}`);
    hud.setTime(0);
    hud.setBuddies(buddies.active.map((b) => BUDDY_EMOJI[b.type]).join(" "));
  }

  function startRun(level: number, coop: boolean): void {
    score = 0;
    coinCount = 0;
    levelStartScore = 0;
    buddies.resetRun();
    makePlayers(coop);
    loadLevel(level);
    storage.set("lastPlace", level);
    onlineMenuOpen = false;
    dressOpen = false;
    teachOpen = false;
    refreshBook();
    sm.transition("playing");
    ads.gameplayStart();
    hud.showOverlay(null);
    hud.setPlayingUi(true);
    audio.startMusic();
    audio.sfx("ui");
    if (coop && helper) hud.showToast(`🌟 The Helper Star flies beside you! ${onTouch() ? "The orange side steers it, and CLOUD makes" : "The arrow keys fly it, and Enter makes"} a little cloud to stand on.`);
    else if (onTouch()) hud.showToast(coop ? `👈 ${playerName(0)}: the blue side · ${playerName(1)}: the orange side 👉` : "👈 Left thumb moves · JUMP is on the right 👉");
    dailyGift();
    // the garden grew while they were away: say so once they've settled in
    drawCreation();
    { const gn = gardenNews(); if (gn && (gn.blooming || gn.grewSince)) gardenNewsAt = elapsed + 7; }
    // a kid who was playing before Shine Levels came: they start at the level their coins reach
    if (shine.fresh && shine.level > 1 && !shineWelcomed) {
      shineWelcomed = true;
      const p = shine.progress();
      shineUi.celebrate({ level: p.level, title: p.title, gift: undefined, verse: "New: Shine Levels! Your coins already made you shine. Tap ✨ at the top to see your gifts!" });
    }
  }
  let shineWelcomed = false;

  /** A sight photographed: a stamp in the sightseeing passport (coins the first time). */
  function sawSight(name: string): void {
    if (sights.has(name)) return;
    sights.add(name);
    storage.set("sights", [...sights]);
    const total = world.photoSpots.length;
    earn(5);
    hud.setCoins(bank);
    window.setTimeout(() => {
      audio.sfx("star");
      if (sights.size >= total && total > 0) {
        earn(25);
        hud.setCoins(bank);
        hud.showToast(`🌍 You've photographed every sight on the island! +25 coins. "The earth is the LORD's, and the fulness thereof." (Psalm 24:1)`);
      } else hud.showToast(`📸 A new sight for your passport: ${name}! (${sights.size} of ${total}) +5 coins`);
    }, 300);
  }

  /** The first play of each new day: a little gift of coins and a verse for the day (kept on this device). */
  function dailyGift(): void {
    const day = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    const now = new Date();
    const today = day(now);
    const seen = storage.get<{ last: string; streak: number }>("daily", { last: "", streak: 0 });
    if (seen.last === today) return;
    const yesterday = day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    const streak = seen.last === yesterday ? seen.streak + 1 : 1;
    storage.set("daily", { last: today, streak });
    const coins = 10 + Math.min(5, streak - 1) * 4;
    earn(coins);
    hud.setCoins(bank);
    const dayNo = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 86400000);
    const v = LIBRARY[dayNo % LIBRARY.length];
    // the coins arrive straight away; the message waits a moment so it isn't lost behind the controls tip
    const surprise = (): void => {
      if (storm.active || stormPending) { window.setTimeout(surprise, 1000); return; } // (after the storm)
      if (sm.state !== "playing") return;
      audio.sfx("chest");
      const p = players[0];
      if (p) particles.burst(p.pos.x, p.pos.y + 1.6, p.pos.z, 0xffd93d, 24, 3, 0.9, 4);
      hud.showToast(`🎁 Daily surprise! +${coins} coins${streak > 1 ? ` · ${streak} days in a row!` : ""} Today's verse: "${v.text}" (${v.ref})`);
    };
    window.setTimeout(surprise, players.length > 1 ? 7500 : onTouch() ? 3200 : 1200); // (two of them: who has which side comes first)
  }

  function saveProgress(): void {
    const best = highScore.get();
    if (score > best) highScore.set(score);
    hud.setBest(highScore.get());
  }

  function levelComplete(): void {
    ads.gameplayStop();
    story.note({ e: "clear" });
    const timeBonus = Math.max(0, 180 - Math.floor(timer)) * 5;
    score += timeBonus;
    // never lower saved progress (replaying an early level must not re-lock later ones)
    storage.set(UNLOCKED_KEY, Math.max(unlockedLevel(), Math.min(levelIdx + 1, LEVELS.length - 1)));
    saveProgress();
    audio.sfx("portal");
    particles.burst(world.portalPos.x, world.portalPos.y + 1.8, world.portalPos.z, 0xffd93d, 40, 6, 1.1, 4);
    const last = levelIdx + 1 >= LEVELS.length;
    if (last) {
      net?.send({ t: "win" });
      showWin();
    } else if (net) {
      // online: the kid who reached the portal says the memory verse, then everyone hops to the
      // next level together
      hud.setPlayingUi(false);
      sm.transition("levelclear");
      audio.sfx("win");
      const to = levelIdx + 1;
      openVerse(() => {
        net?.send({ t: "level", i: to });
        loadLevel(to);
        backToPlay();
        hud.showToast(`🎉 Level clear! On to ${LEVELS[to].name}!`);
      });
    } else {
      hud.fillClear(stars.takenCount, stars.total, timer, timeBonus, score);
      hud.setPlayingUi(false);
      hud.showOverlay("clear");
      sm.transition("levelclear");
      audio.sfx("win");
    }
  }

  function showWin(): void {
    if (sm.is("paused")) resumePlay();
    hud.fillWin(score, highScore.get());
    hud.setPlayingUi(false);
    hud.showOverlay("win");
    sm.transition("win");
    audio.sfx("win");
  }

  function friendsGoTo(level: number, toast: string): void {
    storage.set(UNLOCKED_KEY, Math.max(unlockedLevel(), level));
    loadLevel(level);
    hud.showToast(toast);
    audio.sfx("win");
  }

  function gameOver(): void {
    ads.gameplayStop();
    saveProgress();
    hud.fillGameOver(score, highScore.get());
    hud.setPlayingUi(false);
    hud.showOverlay("gameover");
    sm.transition("gameover");
    audio.sfx("lose");
  }

  function loseHeart(kind: "enemy" | "fall", player?: Player, src?: THREE.Vector3): void {
    if (!sm.is("playing")) return; // a second hit in the same step after game over
    hearts--;
    hud.setHearts(hearts, maxHearts);
    hud.flashHurt();
    shake = Math.max(shake, 0.5);
    if (hearts <= 0) {
      if (!forgiving()) {
        gameOver();
        return;
      }
      hearts = maxHearts;
      hud.setHearts(hearts, maxHearts);
      hud.showToast("Hearts refilled — keep going! 💖");
    }
    if (kind === "fall") {
      audio.sfx("fall");
      if (player) player.respawn(respawn.x, respawn.y, respawn.z);
    } else if (player && src) {
      audio.sfx("hurt");
      const dx = player.pos.x - src.x;
      const dz = player.pos.z - src.z;
      const len = Math.hypot(dx, dz) || 1;
      player.vel.x = (dx / len) * 5.5;
      player.vel.z = (dz / len) * 5.5;
      player.vel.y = 5;
      player.invuln = 1.6;
    }
  }

  // ── Flow helpers (shared by buttons and the Space/Enter context action) ──
  /** A natural pause between rounds: maybe an ad (never in online play), then carry on. */
  function adBreak(kind: "next" | "browse", name: string, then: () => void): void {
    if (!ads.enabled || net) { then(); return; }
    ads.gameplayStop();
    void ads.pause(kind, name, (on) => audio.setAdMute(on)).then(() => { if (!disposed) then(); });
  }

  function backToPlay(): void {
    bookOpen = false;
    gamesOpen = false;
    travelOpen = false;
    storyOpen = false;
    if (verseNow?.practice) verseNow = null;
    ads.gameplayStart();
    sm.transition("playing");
    hud.showOverlay(null);
    hud.setPlayingUi(true);
    audio.sfx("ui");
  }

  function resumePlay(): void {
    if (sm.is("paused")) backToPlay();
  }

  function retryLevel(): void {
    if (!sm.is("gameover", "paused")) return;
    adBreak("next", `retry-${levelIdx + 1}`, () => {
      score = levelStartScore;
      loadLevel(levelIdx);
      backToPlay();
    });
  }

  /** The next level opens once the kid has typed this level's memory verse. */
  function nextLevel(): void {
    if (!sm.is("levelclear")) return;
    const to = levelIdx + 1;
    openVerse(() => adBreak("next", `level-${to + 1}`, () => {
      if (LEVELS[to].station) unlockPlace(to);
      storage.set("lastPlace", to);
      loadLevel(to);
      backToPlay();
    }));
  }

  // ── Memory verses ────────────────────────────────────────────────────────
  /** The verse on screen: the gate after a level, or one being practiced from the verse book. */
  let verseNow: { verse: Verse; practice: boolean; then: () => void } | null = null;

  /** The verses a grown-up picked: the class room's, else this device's (empty = none picked). */
  function lessonVerses(): Verse[] {
    if (roomPicks) return [...roomPicks.map((i) => LIBRARY[i]), ...roomOwn];
    return linkPlan ? planVerses(linkPlan) : plan.on ? planVerses(plan) : [];
  }

  /** Today's verse: a different library verse each day, the same for everyone. */
  function dailyVerse(): Verse {
    return LIBRARY[Math.floor(Date.now() / 86400000) % LIBRARY.length];
  }

  /** What the verse book holds: a grown-up's verses, or else today's verse and every scroll verse found so far. */
  function bookVerses(): Verse[] {
    const l = lessonVerses();
    if (l.length) return l;
    const out = [dailyVerse()];
    for (const key of scrollsFound) {
      const v = LIBRARY.find((x) => x.ref === key.slice(key.indexOf(":") + 1));
      if (v && !out.includes(v)) out.push(v);
    }
    return out;
  }

  /** The verse that opens the next level: a picked verse if there are any, else the level's own. */
  function gateVerse(): Verse {
    const l = lessonVerses();
    return l.length ? l[levelIdx % l.length] : verseFor(levelIdx);
  }

  function refreshBook(): void {
    const l = bookVerses();
    hud.setBook(l.length ? `📖 ${l.filter((v) => doneNow.has(v.ref)).length}/${l.length}` : null);
  }

  function openVerse(then: () => void): void {
    if (verseNow) return; // already showing
    const verse = gateVerse();
    verseNow = { verse, practice: false, then };
    hud.showVerse(verse.ref, verse.text);
    hud.showOverlay("verse");
  }

  /** A verse typed from memory: tick it, pay coins the first time ever, tell the class. */
  function recordVerse(v: Verse): number {
    const first = !doneNow.has(v.ref);
    doneNow.add(v.ref);
    let paid = 0;
    if (!memorized.has(v.ref)) {
      memorized.add(v.ref);
      saveMemorized(memorized);
      earn(VERSE_PAY);
      hud.setCoins(bank);
      paid = VERSE_PAY;
    }
    if (first && net && roomPicks) {
      const k = classNumber(v);
      if (k >= 0) net.send({ t: "vd", k });
    }
    refreshBook();
    return paid;
  }

  /** A class verse's number on the wire: its library position, or (typed-in verses) one past the
   *  library for each. -1 when it isn't one of the class's verses. */
  function classNumber(v: Verse): number {
    const k = LIBRARY.findIndex((x) => x.ref === v.ref && x.text === v.text);
    if (k >= 0) return roomPicks?.includes(k) ? k : -1;
    const n = roomOwn.findIndex((x) => x.ref === v.ref && x.text === v.text);
    return n >= 0 ? LIBRARY.length + n : -1;
  }

  /** Every number a class verse can have, in verse-book order. */
  function classNumbers(): number[] {
    return [...(roomPicks ?? []), ...roomOwn.map((_, n) => LIBRARY.length + n)];
  }

  function checkVerse(): void {
    const now = verseNow;
    if (!now || !(now.practice ? sm.is("paused") : sm.is("levelclear"))) return;
    const result = grade(hud.verseInput(), now.verse);
    if (!result.ok) {
      audio.sfx("ui");
      hud.setVerseFeedback("Almost! The green words are right. Peek, then try again.", result.words);
      return;
    }
    verseNow = null;
    score += 100;
    const paid = recordVerse(now.verse);
    saveProgress();
    audio.sfx("win");
    now.then();
    hud.setScore(score);
    hud.showToast(paid ? `📖 Well done! You remembered the verse! +${paid} coins` : "📖 Well done! You remembered the verse! +100");
  }

  /** The verse put together from its words (versetiles.ts): the way opens, but it isn't "known by heart" yet. */
  function builtVerse(): void {
    const now = verseNow;
    if (!now || !(now.practice ? sm.is("paused") : sm.is("levelclear"))) return;
    verseNow = null;
    score += 50;
    saveProgress();
    audio.sfx("win");
    now.then();
    hud.setScore(score);
    hud.showToast("🧩 Well done! You put the verse together! Can you say it without looking?");
  }

  // ── The verse book (a grown-up's verses) ─────────────────────────────────
  function boardRows(): BoardRow[] {
    const all = classNumbers();
    return [...board.values()].map((r) => ({ name: r.name, here: r.here, done: all.map((k) => r.done.has(k)) }));
  }

  function showBook(): void {
    const l = bookVerses();
    const left = l.filter((v) => !doneNow.has(v.ref)).length;
    const note = left === 0
      ? "You know them all by heart! 🏆 Practice any time."
      : lessonVerses().length
        ? "Tap a verse to learn it, then type it from memory. New verses earn coins!"
        : `The first one is today's verse. Find golden scrolls to add more! You know ${memorized.size} by heart.`;
    drawBook(l, (v) => doneNow.has(v.ref), note, practiceVerse, classHost && net ? { code: net.code, rows: boardRows() } : null);
    hud.showOverlay("book");
  }

  // ── Travel: every place is linked, and a verse opens the way ────────────
  const PLACE_ICON: Record<string, string> = {
    "Adventure Island": "🏝️", "Moon Base": "🌙", "Sunshine City": "🏙️", "Noah's Ark": "🌈",
    "Jonah and the Big Fish": "🐋", "David and Goliath": "🪨", "Paradise Resort": "🏖️", "Bethlehem": "⭐",
  };
  /** Where the travel gate can take you: the sky islands (as far as you've got), then every place with a gate. */
  function travelTargets(): { level: number; label: string; open: boolean }[] {
    const first = LEVELS.findIndex((l) => l.station);
    const sky = Math.min(unlockedLevel(), first - 1);
    // the story marks each place: 🪔 its lamp is home, ✨ the next lamp is there
    const mark = (place: string) => {
      if (!story.enabled) return "";
      const m = story.placeMark(place);
      return m === "home" ? " 🪔" : m === "next" ? " ✨ next lamp" : "";
    };
    return [
      { level: sky, label: `⛅ Sky Islands · ${LEVELS[sky].name}${mark(SKY)}`, open: true },
      ...LEVELS.flatMap((l, i) => (l.station ? [{ level: i, label: `${PLACE_ICON[l.name] ?? "🧭"} ${l.name}${mark(l.name)}`, open: places.has(l.name) || l.bethlehem !== undefined }] : [])),
    ];
  }

  function unlockPlace(level: number): void {
    places.add(LEVELS[level].name);
    storage.set("places", [...places]);
  }

  function travelTo(level: number): void {
    net?.send({ t: "level", i: level });
    loadLevel(level);
    storage.set("lastPlace", level);
    backToPlay();
    audio.sfx("portal");
    hud.showToast(`${PLACE_ICON[LEVELS[level].name] ?? "⛅"} Welcome to ${LEVELS[level].name}!`);
  }

  function showTravel(): void {
    const t = travelTargets();
    drawTravel(t.map((r) => ({ label: r.label, open: r.open, here: r.level === levelIdx })), (k) => {
      const to = t[k];
      if (!to || !travelOpen || !sm.is("paused") || to.level === levelIdx) return;
      if (to.open) { travelTo(to.level); return; }
      askVerseFor(to.level, () => travelTo(to.level));
    });
    hud.showOverlay("travel");
  }

  /** A place that isn't open yet: type its verse from memory, then `then` runs. (Play is paused.) */
  function askVerseFor(level: number, then: () => void): void {
    const l = lessonVerses();
    const verse = l.length ? l[level % l.length] : verseFor(level);
    verseNow = { verse, practice: true, then: () => { unlockPlace(level); then(); } };
    hud.showVerse(verse.ref, verse.text, true);
    hud.showOverlay("verse");
  }

  /** At the Sports Field's sign: three games as they come, or a favourite. */
  function openGames(): void {
    if (!sm.is("playing") || !sports || sports.active) return;
    const box = document.getElementById("games-list");
    if (!box) { sports.start(); return; }
    sm.transition("paused");
    ads.gameplayStop();
    hud.setPlayingUi(false);
    audio.sfx("ui");
    gamesOpen = true;
    const best = storage.get<Partial<Record<Game, number>>>("sportsBest", {});
    box.replaceChildren(...GAMES.map((g) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "game-tile";
      b.dataset.game = g;
      const icon = document.createElement("b"), name = document.createElement("span"), medal = document.createElement("i");
      icon.textContent = GAME_ICON[g];
      name.textContent = GAME_NAME[g];
      medal.textContent = ["", "🥇", "🥈", "🥉", "🎗️"][best[g] ?? 0] ?? "";
      b.append(icon, name, medal);
      b.setAttribute("aria-label", `${GAME_NAME[g]}${best[g] ? `: your best is ${["first", "second", "third", "fourth"][best[g]! - 1]}` : ""}`);
      b.addEventListener("click", (e) => { e.preventDefault(); startGames([g]); });
      return b;
    }));
    hud.showOverlay("games");
  }
  function startGames(plan?: Game[]): void {
    if (!gamesOpen || !sm.is("paused")) return;
    resumePlay();
    sports?.start(plan);
  }

  function openTravel(): void {
    if (!sm.is("playing")) return;
    sm.transition("paused");
    ads.gameplayStop();
    hud.setPlayingUi(false);
    audio.sfx("ui");
    travelOpen = true;
    showTravel();
  }

  /** Open the verse book (pausing play), or go back to it from a verse. */
  function openBook(): void {
    if (travelOpen && sm.is("paused")) {
      // "back" from a place's verse: the list of places again (or back to the game, at the rocket)
      verseNow = null;
      if (rocketAsk) { rocketAsk = false; resumePlay(); } else showTravel();
      return;
    }
    if (sm.is("playing")) {
      if (bookVerses().length === 0) return;
      sm.transition("paused");
      ads.gameplayStop();
      hud.setPlayingUi(false);
      audio.sfx("ui");
      bookOpen = true;
    } else if (!(sm.is("paused") && bookOpen)) return;
    verseNow = null;
    showBook();
  }

  function practiceVerse(i: number): void {
    const verse = bookVerses()[i];
    if (!verse || !bookOpen || !sm.is("paused")) return;
    verseNow = { verse, practice: true, then: showBook };
    hud.showVerse(verse.ref, verse.text, true);
    hud.showOverlay("verse");
  }

  // ── Teachers & parents: pick the verses ──────────────────────────────────
  function savePicks(): void {
    if (plan.picks.length + plan.own.length === 0) plan.on = false;
    savePlan(plan);
    setTeachButton(plan, linkPlan ? linkPlan.picks.length + linkPlan.own.length : 0);
    drawTeach(plan, teachHandlers);
  }

  const teachHandlers = {
    togglePick(i: number): void {
      const at = plan.picks.indexOf(i);
      if (at >= 0) plan.picks.splice(at, 1);
      else if (plan.picks.length < MAX_PICKS && LIBRARY[i]) plan.picks.push(i);
      setTeachStatus("");
      savePicks();
    },
    removeOwn(n: number): void {
      plan.own.splice(n, 1);
      setTeachStatus("");
      savePicks();
    },
  };

  function openGate(why: "teach" | "progress" = "teach"): void {
    if (!sm.is("title") || connecting) return;
    teachOpen = true;
    gateFor = why;
    gate = makeGate();
    showGate(gate.question, gateOk);
    hud.showOverlay("gate");
    audio.sfx("ui");
  }

  function gateOk(): void {
    if (!teachOpen || !gate) return;
    if (gateAnswer() !== gate.answer) {
      gate = makeGate();
      showGate(gate.question, gateOk);
      setGateStatus("Not quite. Please ask a grown-up to help!");
      return;
    }
    gate = null;
    if (gateFor === "progress") {
      drawKidsProgress();
      drawBackup();
      hud.showOverlay("progress");
      audio.sfx("ui");
      return;
    }
    setTeachStatus("");
    drawProgress();
    drawTeach(plan, teachHandlers);
    hud.showOverlay("teach");
    audio.sfx("ui");
  }

  // ── the kids who share this device (kids.ts) ──
  /** Who's playing? Tap a kid to play as them (the page starts again as that kid). */
  function openKids(): void {
    if (!sm.is("title") || connecting) return;
    teachOpen = true; // (Back goes to the title screen)
    const box = document.getElementById("kids-list");
    if (!box) return;
    const slots = kidSlots();
    box.replaceChildren(...slots.map((s) => {
      const r = kidReport(s);
      const b = document.createElement("button");
      b.type = "button";
      b.className = `kid-chip${r.playing ? " on" : ""}`;
      b.dataset.kid = String(s);
      const face = document.createElement("b");
      face.textContent = `${r.hat}${r.pet}`;
      const name = document.createElement("span");
      name.textContent = r.name;
      const sub = document.createElement("small");
      sub.textContent = r.playing ? "playing now" : `✨ Shine Level ${r.shine} · 🪔 ${r.lamps} of 9`;
      b.append(face, name, sub);
      b.addEventListener("click", (e) => { e.preventDefault(); if (!r.playing) switchKid(s); else { teachOpen = false; hud.showOverlay("title"); } });
      return b;
    }));
    const add = document.getElementById("btn-kid-add");
    if (add) add.style.display = slots.length >= DEVICE_KIDS ? "none" : "";
    hud.showOverlay("kids");
    audio.sfx("ui");
  }

  /**
   * Who is playing with you? Sports Day asks whether it is one or two; "2 Players" asks only when
   * other kids are saved on this device (so a brother or sister can play as themselves).
   */
  function openTwo(why: "sports" | "play"): void {
    if (!sm.is("title") || connecting) return;
    const box = document.getElementById("two-list");
    const others = kidSlots().filter((s) => s !== storage.slot);
    const begin = (two: boolean, slot: number | null, star = false): void => {
      teachOpen = false;
      friend = null;
      helperNext = star;
      if (two && slot !== null) {
        const f = storage.peek<Partial<Record<keyof Look | "hat" | "name", unknown>>>(slot, "profile", {});
        friend = { look: safeLook(f), hat: safeHat(f.hat), name: nameText(safeName(f.name)) };
      }
      if (why === "sports") startSports(two); else startRun(startLevel(), true);
    };
    if (!box) { begin(true, null); return; }
    teachOpen = true; // (Back goes to the title screen)
    const chip = (id: string, face: string, name: string, sub: string, go: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "kid-chip";
      b.dataset.two = id;
      const f = document.createElement("b"), n = document.createElement("span"), s = document.createElement("small");
      f.textContent = face; n.textContent = name; s.textContent = sub;
      b.append(f, n, s);
      b.addEventListener("click", (e) => { e.preventDefault(); go(); });
      return b;
    };
    const list: HTMLElement[] = [];
    if (why === "sports") list.push(chip("one", "🏃", "Just me", "against three young athletes", () => begin(false, null)));
    for (const s of others) { const r = kidReport(s); list.push(chip(`kid${s}`, r.hat || r.pet || "🙂", `Me and ${r.name}`, "two of us, on this device", () => begin(true, s))); }
    list.push(chip("friend", "👫", "Me and a friend", "two of us, on this device", () => begin(true, null)));
    if (why === "play") list.push(chip("helper", "🌟", "Me and a Helper Star", "for a little one: flies, can't fall, makes clouds", () => begin(true, null, true)));
    box.replaceChildren(...list);
    const title = document.getElementById("two-title"), sub = document.getElementById("two-sub");
    if (title) title.textContent = why === "sports" ? "🎉 Who's playing?" : "Who's playing with you? 👥";
    const np = pads.count;
    if (sub) sub.textContent = np > 1 ? "Two players? One controller each: player 1 has the first one, player 2 the second."
      : np === 1 ? "Two players? Player 1 has the controller. Player 2 uses the arrow keys and Enter."
      : onTouch() ? "Two players? Sit side by side: player 1 has the left side of the screen, player 2 the right." : "Two players? Player 1 uses W A S D and Space. Player 2 uses the arrow keys and Enter.";
    hud.showOverlay("two");
    audio.sfx("ui");
  }

  /** What to play as soon as they are at the field (a leader's link), instead of showing the list. */
  let fieldGo: Go | null = null;
  /** Straight to the Sports Field, alone or with a second child. */
  function startSports(two: boolean): void {
    const go = fieldGo;
    fieldGo = null;
    startRun(islandLevel(), two);
    if (!sports) return;
    const d = sports.debug() as { sign: number[] };
    players.forEach((p, k) => {
      const x = d.sign[0] + 3.7, z = d.sign[2] + (two ? (k ? 0.8 : -0.8) : 0);
      p.respawn(x, world.groundAt(x, z, 3)?.y ?? 0, z);
      p.facing = -Math.PI / 2;
      p.group.rotation.y = -Math.PI / 2;
    });
    camYaw = Math.PI / 2; // (looking through the gate, down the field)
    // They chose the party games: a brand-new story (the storm, its first page) keeps until they press Play.
    // (It isn't marked as seen, so it begins properly then.)
    stormPending = false;
    storyQueue.length = 0;
    // (a moment to see where they are, then the list of games)
    window.setTimeout(() => { if (sm.is("playing") && sports && !sports.active && !partyOn() && Math.hypot(players[0].pos.x - d.sign[0], players[0].pos.z - d.sign[2]) < 8) {
      openGames();
      if (go?.t === "party") startGames([go.game]);
      else if (go?.t === "mix") startGames();
      else if (go?.t === "trail") startBoard();
      else if (go?.t === "derby") startDerby();
    } }, 900);
  }

  function addNewKid(): void {
    if (!sm.is("title")) return;
    const s = addKid();
    if (s > 0) switchKid(s);
  }

  /** The grown-ups' page: a card for each kid on this device. */
  function drawKidsProgress(): void {
    const box = document.getElementById("progress-list");
    if (!box) return;
    // (the kid who is playing: save what's in memory first, so their card is up to date)
    storage.set("playSecs", Math.round(playSecs));
    const line = (icon: string, text: string, detail = "") => {
      const li = document.createElement("li");
      li.textContent = `${icon} ${text}`;
      if (detail) { const sp = document.createElement("span"); sp.textContent = ` (${detail})`; li.append(sp); }
      return li;
    };
    box.replaceChildren(...kidSlots().map((s) => {
      const r = kidReport(s);
      const card = document.createElement("div");
      card.className = `kid-report${r.playing ? " on" : ""}`;
      card.dataset.kid = String(s);
      const h = document.createElement("h3");
      h.textContent = `${r.hat}${r.pet} ${r.name}`;
      if (r.playing) { const tag = document.createElement("em"); tag.textContent = "playing now"; h.append(tag); }
      const ul = document.createElement("ul");
      ul.append(
        line("⏱️", `Time played: ${timeText(r.minutes)}`, r.lastPlayed ? `last played ${r.lastPlayed}${r.streak > 1 ? `, ${r.streak} days in a row` : ""}` : ""),
        line("📖", `Bible verses said from memory: ${r.verses.length}`, r.verses.length ? r.verses.slice(-8).join(", ") + (r.verses.length > 8 ? " …" : "") : ""),
        line("🪔", `Lighthouse lamps brought home: ${r.lamps} of 9`),
        line("✨", `Shine Level ${r.shine}`, `${r.coins} play coins saved`),
        line("🗺️", `Worlds visited: ${r.worlds}`),
        line("🧰", `Helper jobs done: ${r.jobs}`),
        line("❤️", `Friends made: ${r.friends}`, r.bestFriends ? `${r.bestFriends} best ${r.bestFriends === 1 ? "friend" : "friends"}` : ""),
        line("💛", `Kind things: ${r.kindDays} kind ${r.kindDays === 1 ? "day" : "days"}, ${r.cheered} cheered up, ${r.letters} thank-you ${r.letters === 1 ? "letter" : "letters"}`),
        line("⭐", `Daily Stars: ${r.dailyStars}`),
        line("🐾", `Creatures in their Creation Book: ${r.creatures} of ${CREATURES.length}`),
        line("🏅", `Party games: ${r.gold} gold ${r.gold === 1 ? "medal" : "medals"}`),
      );
      card.append(h, ul);
      if (s > 0 && !r.playing) {
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "link-btn kid-remove";
        rm.textContent = "Remove this kid";
        let sure = false;
        rm.addEventListener("click", (e) => {
          e.preventDefault();
          if (!sure) { sure = true; rm.textContent = `Tap again to remove ${r.name} and all their progress for good`; rm.classList.add("sure"); return; }
          if (removeKid(s)) drawKidsProgress();
        });
        card.append(rm);
      }
      return card;
    }));
  }

  /** Keeping it safe: a backup file, and the cloud backup when the site is set up for one (cloud.ts). */
  function drawBackup(status = ""): void {
    const box = document.getElementById("backup-box");
    const note = document.getElementById("progress-note");
    if (!box) return;
    const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ""): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
    const btn = (text: string, id: string, fn: () => void, cls = "mini-btn wide") => { const b = mk("button", cls, text); b.type = "button"; b.id = id; b.addEventListener("click", (e) => { e.preventDefault(); fn(); }); return b; };
    const busy = (p: Promise<string>) => { drawBackup("One moment…"); p.then((msg) => drawBackup(msg), () => drawBackup("That didn't work. Please check the internet and try again.")); };
    const out: HTMLElement[] = [mk("h3", "backup-h", "🛟 Keep it safe")];
    out.push(mk("p", "backup-p", "Progress is kept on this device. If the device is lost or its browser data is cleared, it is gone, unless you have a backup."));

    // a file in the grown-up's hands
    const row1 = mk("div", "backup-row");
    const pick = document.createElement("input");
    pick.type = "file"; pick.accept = "application/json,.json"; pick.style.display = "none"; pick.id = "backup-file";
    pick.addEventListener("change", () => {
      const f = pick.files?.[0];
      if (!f) return;
      void f.text().then((t) => {
        const n = restoreText(t);
        if (n) { drawBackup("Restored! Starting again…"); window.setTimeout(() => window.location.reload(), 900); }
        else drawBackup("That file isn't a Shine Like Stars backup.");
      });
    });
    row1.append(
      btn("💾 Save a backup file", "backup-save", () => {
        const a = document.createElement("a");
        const url = URL.createObjectURL(new Blob([backupText()], { type: "application/json" }));
        a.href = url; a.download = `shine-like-stars-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.append(a); a.click(); a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 2000);
        drawBackup("Saved. Keep the file somewhere safe: it can be loaded on any device.");
      }),
      btn("📂 Load a backup file", "backup-load", () => pick.click()),
      pick,
    );
    out.push(row1);

    // the cloud (only when this site was built with a Firebase project: FIREBASE.md)
    if (cloud.ready) {
      out.push(mk("h3", "backup-h", "☁️ Cloud backup"));
      if (cloud.on) {
        const at = cloud.lastAt ? new Date(cloud.lastAt).toLocaleString() : "not yet";
        out.push(mk("p", "backup-p", `On. Last backed up: ${at}. It backs up by itself every few minutes of play.`));
        const code = mk("p", "backup-code", showCode(cloud.code));
        code.id = "backup-code";
        out.push(mk("p", "backup-p", "Your family code. Write it down and keep it private: with it you can bring the progress back on a new device."), code);
        const row = mk("div", "backup-row");
        row.append(
          btn("☁️ Back up now", "cloud-now", () => busy(cloud.push(true).then(() => "Backed up."))),
          btn("Turn off", "cloud-off", () => { cloud.turnOff(); drawBackup("Cloud backup is off on this device. The cloud copy is still there."); }),
        );
        let sure = false;
        const del = btn("Delete the cloud copy", "cloud-delete", () => {
          if (!sure) { sure = true; del.textContent = "Tap again to delete the cloud copy for good"; del.classList.add("sure"); return; }
          busy(cloud.erase().then(() => "The cloud copy is deleted. Progress on this device is untouched."));
        }, "link-btn kid-remove");
        out.push(row, del);
      } else {
        out.push(mk("p", "backup-p", "Off. If you turn it on, a copy of the kids' made-up nicknames, looks and progress is kept online with Google Firebase, under a long random family code. No names, no e-mail, no account. Verses you typed and a kid's painting are never sent. You can delete the copy at any time."));
        const row = mk("div", "backup-row");
        row.append(btn("☁️ Turn on cloud backup", "cloud-on", () => busy(cloud.turnOn().then(() => "Cloud backup is on. Write down your family code!"))));
        out.push(row);
        const row2 = mk("div", "backup-row");
        const inp = document.createElement("input");
        inp.className = "code-input backup-input"; inp.id = "cloud-code"; inp.placeholder = "ABCD-EFGH-JKLM-NPQR"; inp.maxLength = 24; inp.autocomplete = "off"; inp.autocapitalize = "characters"; inp.spellcheck = false;
        inp.setAttribute("aria-label", "Family code");
        row2.append(inp, btn("Bring back with a family code", "cloud-restore", () => {
          const c = cleanCode(inp.value);
          if (!c) { drawBackup("That doesn't look like a family code (16 letters and numbers)."); return; }
          busy(cloud.pull(c).then((n) => {
            if (!n) return "No backup was found for that code.";
            window.setTimeout(() => window.location.reload(), 900);
            return "Restored! Starting again…";
          }));
        }));
        out.push(row2);
      }
    }
    const st = mk("p", "backup-status", status);
    st.id = "backup-status";
    st.setAttribute("aria-live", "polite");
    out.push(st);
    box.replaceChildren(...out);
    if (note) note.textContent = cloud.on
      ? "Progress is kept on this device, with a copy in the cloud under your family code. A kid playing on another tablet or phone has their progress there."
      : "All of this stays on this device. Nothing is sent anywhere. A kid playing on another tablet or phone has their progress there.";
  }

  /** The grown-ups' progress summary: what this device remembers about the kid's play. */
  function drawProgress(): void {
    const list = document.getElementById("teach-progress");
    if (!list) return;
    const daily = storage.get<{ last: string; streak: number }>("daily", { last: "", streak: 0 });
    const verses = [...memorized];
    const rows: [string, string][] = [
      [`📖 Verses typed from memory: ${verses.length}`, verses.length ? verses.slice(-12).join(", ") + (verses.length > 12 ? " …" : "") : "none yet"],
      [`🗺️ Worlds visited: ${places.size} of ${LEVELS.length}`, [...places].slice(0, 14).join(", ")],
      [`🏰 Sunny Castle stickers: ${book.count} of ${book.total}`, CASTLE_STICKERS.filter((x) => book.has(x.id)).map((x) => x.icon).join(" ") || "none yet"],
      [`📜 Bible scrolls found: ${scrollsFound.size}`, ""],
      [`📸 Sights photographed: ${sights.size}`, [...sights].join(", ")],
      [`🧰 Helper jobs done: ${jobsDone}`, ""],
      [`🎁 Days in a row: ${daily.streak || 0}`, daily.last ? `last played ${daily.last}` : ""],
      [`◉ Coins saved: ${bank}`, ""],
    ];
    list.replaceChildren(...rows.map(([head, detail]) => {
      const li = document.createElement("li");
      li.append(head);
      if (detail) {
        const sp = document.createElement("span");
        sp.textContent = ` (${detail})`;
        li.append(sp);
      }
      return li;
    }));
  }

  function addOwnVerse(): void {
    if (!teachOpen || gate) return;
    const typed = ownInput();
    const verse = cleanOwn(typed.ref, typed.text);
    if (!verse) { setTeachStatus("Please type the reference and the verse."); return; }
    if (plan.own.length >= MAX_OWN) { setTeachStatus(`You can add up to ${MAX_OWN} of your own verses.`); return; }
    plan.own.push(verse);
    clearOwnInput();
    setTeachStatus(`Added ${verse.ref}.`);
    savePicks();
  }

  /** Turn this device's verses on or off. */
  function toggleFamily(): void {
    if (!teachOpen || gate) return;
    if (!plan.on && plan.picks.length + plan.own.length === 0) { setTeachStatus("Pick at least one verse first."); return; }
    plan.on = !plan.on;
    setTeachStatus(plan.on ? "On! Kids playing on this device get a 📖 verse book with your verses." : "Off. The game uses its own verse for each level.");
    savePicks();
    audio.sfx("ui");
  }

  /** Show (and copy) the link that carries this plan, typed-in verses included. */
  function classLink(): void {
    if (!teachOpen || gate) return;
    if (plan.picks.length + plan.own.length === 0) { setTeachStatus("Pick at least one verse first."); return; }
    const url = `${location.origin}${location.pathname}?class=${encodePlan(plan)}`;
    showClassLink(url);
    const done = (ok: boolean) => setTeachStatus(ok
      ? "Link copied! Send it to your families. Kids who open it get all your verses."
      : "Copy the link below and send it to your families. Kids who open it get all your verses.");
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(() => done(true), () => done(false));
    else done(false);
  }

  function startClass(): void {
    if (!teachOpen || gate) return;
    if (plan.picks.length + plan.own.length === 0) { setTeachStatus("Pick at least one verse first."); return; }
    hostRoom(true);
  }

  function toTitle(): void {
    if (!sm.is("paused", "gameover", "levelclear", "win")) return;
    verseNow = null;
    bookOpen = false;
    storyOpen = false;
    hud.setTitleStory(story.enabled ? story.titleLine() : "");
    leaveOnline();
    sm.transition("title");
    makePlayers(false);
    loadLevel(0);
    audio.setSong("title");
    hud.showOverlay("title");
    hud.setPlayingUi(false);
    hud.setBest(highScore.get());
    hud.showContinue(false, ""); // (Play itself carries on from the last place)
    audio.sfx("ui");
    adBreak("browse", "title", () => {});
  }

  function playAgain(): void {
    if (net) net.send({ t: "level", i: 0 });
    startRun(0, players.length === 2 && !net);
  }

  // ── Button / action routing ──────────────────────────────────────────────
  /** Begin what a leader's link asked for. (Once: after that, Play is Play again.) */
  function startSession(): void {
    const go = askedFor?.go;
    askedFor = null;
    hud.setSession(null);
    if (!go) return;
    if (go.t === "place") route(go.place);
    else if (go.t === "creation" || go.t === "kind") {
      startRun(islandLevel(), false);
      stormPending = false; // (the adventure's own beginning keeps for when they press Play)
      storyQueue.length = 0;
      hud.showToast(go.t === "creation"
        ? "🐾 Walk up to an animal, then stand quite still. What will it teach you?"
        : "💛 Who needs a friend today? Look for somebody with a little rain cloud, and tap 📅 for today's kindness.");
    } else {
      fieldGo = go;
      openTwo("sports");
    }
  }

  const route = (a: HudAction): void => {
    switch (a) {
      case "play": if (askedFor) startSession(); else startRun(startLevel(), false); break;
      case "play2": openTwo("play"); break;
      case "continue": if (sm.is("title")) startRun(unlockedLevel(), false); break;
      case "sports":
        fieldGo = null;
        openTwo("sports");
        break;
      case "island":
        if (!sm.is("title")) break;
        startRun(islandLevel(), false);
        hud.showToast("🏝️ Explore! Talk to the villagers, sail the boat, drive the car");
        break;
      case "dress":
        if (!sm.is("title")) break;
        dressOpen = true;
        hud.showOverlay("dress");
        previewKid();
        audio.sfx("ui");
        break;
      case "talk": talk(); break;
      case "jump2": if (sm.is("playing")) pendingJump2 = true; break;
      case "story-ok": closeStory(true); break;
      case "story-open":
        if (beacon.active) hud.showToast("🔦 Turn the light with ◀ ▶ (or drag), and hold it on each ❓ until that boat sees the way home.");
        else if (sm.is("playing") && story.enabled) openStory({ card: story.card("recap", null, storyNow()) });
        break;
      case "verse-ready": if (verseNow) hud.verseStage(true); break;
      case "verse-tiles": if (verseNow) {
        hud.verseStage(false, true);
        startTiles(verseNow.verse.text, (right) => audio.sfx(right ? "pop" : "ui"), builtVerse);
      } break;
      case "verse-peek": if (verseNow) hud.verseStage(false); break;
      case "book": openBook(); break;
      case "book-close": if (bookOpen) resumePlay(); break;
      case "travel-close": if (travelOpen) resumePlay(); break;
      case "games-mix": startGames(); break;
      case "games-trail": startBoard(); break;
      case "games-derby": startDerby(); break;
      case "games-close": if (gamesOpen) { resumePlay(); hud.showToast(onTouch() ? "🎉 The Sports Field! Walk up to the sign and tap the button to play." : "🎉 The Sports Field! Walk up to the sign and press E to play."); } break;
      case "teach": openGate(); break;
      case "progress": openGate("progress"); break;
      case "kids": openKids(); break;
      case "kid-add": addNewKid(); break;
      case "gate-ok": gateOk(); break;
      case "own-add": addOwnVerse(); break;
      case "family": toggleFamily(); break;
      case "class-start": startClass(); break;
      case "class-link": classLink(); break;
      case "verse-check": checkVerse(); break;
      case "city":
        if (!sm.is("title")) break;
        startRun(LEVELS.findIndex((l) => l.name === "Sunshine City"), false);
        hud.showToast("🏙️ Welcome to Sunshine City! Bounce up the skyscrapers and glide down");
        break;
      case "ark":
        if (!sm.is("title")) break;
        startRun(LEVELS.findIndex((l) => l.ark), false);
        hud.showToast("🌈 Find Noah by the ark. The animals need your help!");
        break;
      case "christmas":
        if (!sm.is("title")) break;
        startRun(LEVELS.findIndex((l) => l.bethlehem), false);
        hud.showToast("⭐ Follow the star to the stable! The Wise Men need your help");
        break;
      case "resort":
        if (!sm.is("title")) break;
        startRun(LEVELS.findIndex((l) => l.name === "Paradise Resort"), false);
        hud.showToast("🏖️ Welcome to Paradise Resort! Try the water slide by the pool");
        break;
      case "jonah":
      case "david": {
        if (!sm.is("title")) break;
        startRun(LEVELS.findIndex((l) => l.name === (a === "jonah" ? "Jonah and the Big Fish" : "David and Goliath")), false);
        hud.showToast(a === "jonah" ? "🐋 Talk to Jonah by the dock, then sail south!" : "🪨 Find David in the valley. He needs five smooth stones!");
        break;
      }
      case "drive":
        if (!sm.is("title")) break;
        startRun(LEVELS.findIndex((l) => l.carSpawn), false);
        hud.showToast("🚗 Walk to the red car and hop in!");
        break;
      case "car": toggleCar(); break;
      case "honk": honk(); break;
      case "photo": startSelfie(); break;
      case "again": playAgain(); break;
      case "next": nextLevel(); break;
      case "retry": retryLevel(); break;
      case "resume": resumePlay(); break;
      case "title": toTitle(); break;
      case "jump": pendingJump = true; break;
      case "mute": hud.setMuted(audio.toggleMute()); break;
      case "reroll":
        rerollName(profile);
        saveProfile(profile);
        hud.setKidName(nameText(profile.name));
        audio.sfx("ui");
        break;
      case "gfx":
        gfxPref = gfxPref === "auto" ? "uhd" : gfxPref === "uhd" ? "best" : gfxPref === "best" ? "simple" : "auto";
        profile.graphics = gfxPref;
        saveProfile(profile);
        // (back on auto, it measures again)
        if (gfxPref === "auto") storage.remove("gfxTop");
        Object.assign(gfxWatch, { warm: 0, t: 0, frames: 0, last: 0, done: false, before: 0 });
        applyGraphics(firstTier());
        audio.sfx("ui");
        break;
      case "easy":
        profile.easy = !profile.easy;
        saveProfile(profile);
        hud.setEasy(profile.easy);
        audio.sfx("ui");
        break;
      case "online":
        if (!sm.is("title")) break;
        onlineMenuOpen = true;
        hud.setOnlineStatus("");
        hud.showOverlay("online");
        audio.sfx("ui");
        break;
      case "back":
        if (!sm.is("title")) break;
        onlineMenuOpen = false;
        dressOpen = false;
        teachOpen = false;
        gate = null;
        hud.showOverlay("title");
        break;
      case "host": hostRoom(); break;
      case "join": joinRoom(); break;
    }
  };
  hud.onAction(route);
  window.__play = (a: string) => route(a as HudAction); // test hook: start a place straight from the title

  /** Space / Enter context action, by state. */
  function primaryAction(): void {
    if (sm.is("title")) {
      if (onlineMenuOpen || dressOpen || teachOpen) return; // those screens are waiting on a button, not Space
      route("play");
    } else if (sm.is("playing")) {
      if (!beacon.active && !storm.active && seek?.phase !== "count") pendingJump = true;
    } else if (sm.is("paused")) {
      if (storyOpen) closeStory();
      else if (!bookOpen && !travelOpen && !gamesOpen && !photo.open && !paint.open) resumePlay(); // (the verse book and travel gate close with their own buttons)
    } else if (sm.is("gameover")) {
      retryLevel();
    } else if (sm.is("levelclear")) {
      nextLevel();
    } else if (sm.is("win")) {
      toTitle();
    }
  }

  function togglePause(): void {
    if (photo.open) { photo.close(); return; }
    if (storyOpen) { closeStory(true); return; }
    if (paint.open) { paint.close(); return; }
    if (sm.is("playing")) {
      sm.transition("paused");
      ads.gameplayStop();
      hud.showOverlay("pause");
      hud.setPlayingUi(false);
      audio.sfx("ui");
    } else {
      resumePlay();
    }
  }

  // ── Car: hop in / out, honk ──────────────────────────────────────────────
  /** Playing with fingers (tablet / phone): hints talk about the stick and buttons, not keys. */
  function onTouch(): boolean {
    return document.body.classList.contains("touch");
  }

  /** Any ride with an engine (everything but the sailboat) that has a driver. */
  function engineRide(): Car | undefined {
    return rides.find((v) => v.group.visible && v.kind !== "boat" && v.driver);
  }

  function nearRocket(): boolean {
    return rocket.visible && launchT < 0 && players.some((p) => !p.riding && rocketBase.distanceToSquared(p.pos) < 3.4 * 3.4);
  }

  /** Blast off: everyone climbs in, the rocket rises, and the next world loads (see step()). */
  let rocketAsk = false;

  /** The rocket flies to the Moon (or home): a place not open yet needs its verse first. */
  function boardRocket(): void {
    const to = world.def.space ? islandLevel() : LEVELS.findIndex((l) => l.space);
    if (places.has(LEVELS[to].name)) { startLaunch(); return; }
    sm.transition("paused");
    hud.setPlayingUi(false);
    travelOpen = true;
    rocketAsk = true;
    askVerseFor(to, () => { rocketAsk = false; backToPlay(); startLaunch(); });
  }

  function startLaunch(): void {
    for (const v of rides) for (const p of players) if (v.has(p)) v.exit(p);
    audio.engineStop();
    launchT = 0;
    for (const p of players) {
      p.riding = true; // skips the kid's own physics while they're inside
      p.group.visible = false;
    }
    hud.showToast("3… 2… 1… BLAST OFF! 🚀");
    audio.sfx("portal");
  }

  function toggleCar(): void {
    if (!sm.is("playing") || launchT >= 0) return;
    if (beacon.active) { stopBeacon(); return; }
    if (storm.active || seek?.phase === "count") return;
    for (const p of players) if (mountOff(p)) return;
    for (const v of rides) {
      const rider = v.group.visible ? players.find((p) => v.has(p)) : undefined;
      if (rider) {
        v.exit(rider);
        if (!engineRide()) audio.engineStop();
        audio.sfx("ui");
        return;
      }
    }
    // a stick right at your feet: throw it (before climbing into whatever's parked nearby)
    const st = fetchStick.lyingAt;
    if (st && players.some((p) => !p.riding && Math.hypot(p.pos.x - st.x, p.pos.z - st.z) < 1.3)) {
      const u = useInReach();
      if (u && u.label.startsWith("Throw the stick")) { u.kid.reach(u.at ?? u.kid.lookTarget, u.gesture); u.go(); return; }
    }
    // blowing your paper boat wins over climbing on a donkey grazing by the pond
    {
      const u = useInReach();
      if (u && u.label === "Blow the boat") { u.kid.reach(u.at ?? u.kid.lookTarget, u.gesture); u.go(); return; }
    }
    const near = rideInReach();
    if (!near) {
      const u = useInReach();
      const m = mountInReach();
      if (u && !(m && m.what !== "ferris")) { u.kid.reach(u.at ?? u.kid.lookTarget, u.gesture); u.go(); }
      else if (m) mountUp(m);
      else if (nearRocket()) boardRocket();
      return;
    }
    const seat = near.ride.board(near.kid);
    if (seat === "driver" && near.ride.flies) {
      audio.sfx("powerup");
      audio.engineStart();
      const what = near.ride.kind === "heli" ? "🚁 Hold JUMP to fly up, let go to come down" : "✈️ Go fast, then hold JUMP to take off";
      hud.showToast(onTouch() ? `${what} · stick steers` : `${what} · move keys steer · E hops out`);
    } else if (seat === "driver" && near.ride.kind === "boat") {
      audio.sfx("powerup");
      audio.sfx("splash");
      hud.showToast(onTouch() ? "⛵ Stick sails · JUMP fires the cannon at pirate ships!" : "⛵ Move keys sail · Space fires the cannon at pirate ships · E hops out");
    } else if (seat === "driver" && near.ride.kind === "bike") {
      audio.sfx("bell");
      hud.showToast(onTouch() ? "🚲 Push the stick to pedal · JUMP hops · 📣 rings the bell" : "🚲 Move keys to pedal · Space hops · H rings the bell · E hops off");
    } else if (seat === "driver" && near.ride.kind === "scooter") {
      audio.sfx("whee");
      hud.showToast(onTouch() ? "🛴 Push the stick to scoot · JUMP hops · 🛴 hops off" : "🛴 Move keys to scoot · Space hops · E hops off");
    } else if (seat === "driver") {
      audio.sfx("honk");
      audio.engineStart();
      hud.showToast(onTouch() ? "🚗 Use the stick to drive · JUMP hops · 📣 honks" : "🚗 Move keys to drive · Space hops · H honks · E hops out");
    } else if (seat === "passenger") {
      audio.sfx("ui");
      hud.showToast("Enjoy the ride!");
    }
  }

  /** Villagers close by notice you and do a happy dance (a honk, a wave). */
  function cheerNear(at: THREE.Vector3, reach: number): void {
    for (const n of npcs.items) if (!n.fallen && n.p.pos.distanceToSquared(at) < reach * reach) n.p.dance();
  }

  function honk(): void {
    const v = rides.find((r) => r.group.visible && r.driver);
    if (!sm.is("playing") || !v) return;
    audio.sfx(v.kind === "scooter" || v.kind === "bike" ? "bell" : "honk"); // scooters and bikes ring a bell
    particles.burst(v.pos.x, v.pos.y + 1.4, v.pos.z, 0xffe27a, 8, 2.5, 0.5, 3);
    cheerNear(v.pos, 14);
    net?.send({ t: "hk", L: levelIdx });
  }

  // ── Villagers ────────────────────────────────────────────────────────────
  function talk(): void {
    if (!sm.is("playing") || players[0].riding || storm.active) return;
    let npc = npcs.nearest(players[0].pos);
    if (!npc) return;
    // (someone just visiting doesn't get the hello meant for the one who lives there, such as a boss with a job)
    if (npc.away?.mode === "visit" || npc.away?.mode === "chat") npc = npcs.items.find((n) => !n.away && !n.fallen && n.p.pos.distanceTo(players[0].pos) < 2.6) ?? npc;
    const said = npcs.talk(npc);
    npc.p.feel("talk", 2.8);
    let text = said.text;
    const sells = npc.def.sells;
    const storyLine = flowersHeld ? null : story.talk(npc.def.name);
    // (asking about the quest starts it, so only ask when nothing else came first)
    let questLine: string | null = null;
    const askQuest = () => (npc.def.quest && npc.def.name === quests.giver ? quests.talk() : null);
    let thanksLine: string | null = null;
    if (flowersHeld) {
      // flowers (from the flower shop, or a best friend) make someone's day; they hold them a while
      flowersHeld = false;
      for (const k of players) k.setBouquet(false);
      npc.p.setBouquet(true);
      later(40, () => npc.p.setBouquet(false));
      queueLetter(npc.def.name, "flowers");
      text = "💐 Flowers? For me? Oh, how kind of you! You've made my day. Thank you!";
      earn(5);
      hud.setCoins(bank);
      audio.sfx("win");
      particles.burst(npc.p.pos.x, npc.p.pos.y + 1.6, npc.p.pos.z, 0xff6b9d, 24, 3, 0.9, 4);
      hud.showToast("💐 You made someone happy! +5 coins. \"And be ye kind one to another.\" (Ephesians 4:32)");
      story.note({ e: "flowers" });
      dailyNote({ e: "flowers" });
    } else if ((thanksLine = replyThanks(npc.def.name))) {
      // they got the kid's reply to their letter (once)
      text = thanksLine;
    } else if (npc.def.boat && lostBoat.active) {
      text = skipperSays();
      skipperSaid = skipperKey();
    } else if (storyLine !== null) {
      text = storyLine;
    } else if ((questLine = askQuest())) {
      text = questLine;
    } else if (npc.def.job) {
      text = workFor(npc);
    } else if (sells && !owned.has(sells.id)) {
      if (bank >= sells.price) {
        bank -= sells.price;
        storage.set("bank", bank);
        owned.add(sells.id);
        storage.set("owned", [...owned]);
        world.unlock(sells.id);
        hud.setCoins(bank);
        audio.sfx("win");
        particles.burst(npc.p.pos.x, npc.p.pos.y + 2, npc.p.pos.z, 0xffd93d, 40, 6, 1.2, 4);
        text = `Sold! The ${sells.what} is all yours. The door is open, go on in! 🏠`;
      } else {
        text = `This ${sells.what} is for sale: ${sells.price} coins. You have ${bank}. Collect coins, do jobs and sink pirate ships to save up!`;
      }
    } else if (!said.firstTime) {
      const isFriend = storage.get<string[]>("friends", []).includes(npc.def.name);
      if (isFriend) noteHome(npc.def.name);
      const known = isFriend ? favKnown() : [];
      if (isFriend && !known.includes(npc.def.name)) {
        // a friend tells the kid their favourite thing (it goes on their card in the friends book)
        storage.set("favKnown", [...known, npc.def.name].slice(-400));
        dailyNote({ e: "fav" });
        text = `😊 Can I tell you a secret, ${kidName()}? I really love ${favouriteOf(npc.def.name)}!`;
        const who = npc.def.name;
        later(1.4, () => hud.showToast(`😊 Now you know what ${who} loves! It's on their card: tap ✨ and then their name.`));
      } else {
        // after hello: the weather, if there's any to talk about; otherwise the lamps (once a visit)
        const chat = weatherLine(npc.def.name) ?? story.rumor(npc.def.name) ?? kidNews(npc.def.name) ?? kidPraise(npc.def.name);
        if (chat) text = chat;
      }
    }
    if (said.firstTime && text === said.text) text = `👋 Nice to meet you, ${kidName()}! ${text}`;
    hud.showDialog(said.name, text);
    audio.sfx("talk");
    if (!said.firstTime) return;
    // meeting someone new: a little welcome gift
    earn(3);
    score += 30;
    hud.setCoins(bank);
    hud.setScore(score);
    audio.sfx("buddy");
    particles.burst(npc.p.pos.x, npc.p.pos.y + 1.6, npc.p.pos.z, 0xffc93c, 14, 3, 0.8, 4);
    if (npcs.metCount === npcs.items.length) {
      score += 200;
      hud.setScore(score);
      hud.showToast("You met everyone on the islands! 🎉 +200");
    }
  }

  // ── Jobs ─────────────────────────────────────────────────────────────────
  const villagerOf = (n: (typeof npcs.items)[number]): Villager => ({ name: n.def.name, x: n.def.x, y: n.def.y, z: n.def.z });

  /** Ground (or sea) height under a job spot. */
  function jobGround(x: number, z: number, y: number): number {
    const sea = world.def.sea;
    const g = world.groundAt(x, z, y)?.y;
    return Math.max(g ?? sea ?? y - 1, sea ?? -Infinity);
  }

  /** Talking to a job giver: take their job, ask about it, or (asking twice) stop it. */
  function workFor(npc: (typeof npcs.items)[number]): string {
    const id = npc.def.job!;
    const def = JOBS[id];
    if (jobs.id === id) {
      if (elapsed - quitArmed < 8) {
        jobs.clear();
        hud.setJob(null);
        quitArmed = -100;
        audio.sfx("ui");
        return "No problem! Come back any time you want to work.";
      }
      quitArmed = elapsed;
      return `${jobs.busyText()} (Talk to me again to stop working.)`;
    }
    if (jobs.id) return `You're busy being a ${JOBS[jobs.id].title.toLowerCase()}! Finish that job first, then come back to me for some ${def.title.toLowerCase()} work.`;
    const houses = (world.def.buildings ?? []).filter((b) => !b.church).map((b) => ({ x: b.x, z: b.z, w: b.w, d: b.d, top: (world.groundAt(b.x, b.z, 2)?.y ?? 0) + b.h }));
    const text = jobs.start(id, {
      boss: villagerOf(npc),
      villagers: npcs.items.filter((n) => n !== npc && !n.def.boat).map(villagerOf),
      spots: npc.def.spots ?? [],
      houses,
      ground: jobGround,
    });
    if (jobs.id) {
      if (id === "david") npcs.setFallen("Goliath", false);
      hud.setJob(jobs.label());
      audio.sfx("powerup");
      hud.showToast(`${def.emoji} New job: ${def.title}! Pays ${def.pay} coins`);
    }
    return text;
  }

  function updateJobs(dt: number): void {
    if (!jobs.id) return;
    const jid = jobs.id;
    const kids = players.map((p) => {
      const r = p.riding ? rideOf(p) : null;
      return { pos: r ? r.pos : p.pos, ride: r ? r.kind : null };
    });
    const def = jobs.def!;
    let handedTo: string | null = null; // a delivery that finished the job: they say thanks and pay
    for (const e of jobs.update(dt, elapsed, kids)) {
      if (e.type === "stop") {
        score += 20;
        hud.setScore(score);
        audio.sfx(e.stop.item === "fire" ? "splash" : e.stop.npc ? "talk" : "coin");
        particles.burst(e.stop.x, e.stop.y + (e.stop.item === "fire" ? 1 : 1.2), e.stop.z, e.stop.item === "fire" ? 0x8fd8ff : def.color, 16, 4, 0.8, 5);
        if (e.stop.npc && def.got) {
          hud.showDialog(e.stop.npc, def.got);
          handedTo = e.stop.npc;
        }
        else if (e.stop.item === "fire") hud.showToast("💦 Fire's out!");
        hud.setJob(jobs.label());
      } else if (e.type === "report") {
        audio.sfx("checkpoint");
        hud.showToast(def.reportTo ? jobs.label() : `${def.emoji} All done! Now go back to ${e.boss} to get paid`);
        hud.setJob(jobs.label());
      } else if (e.type === "done") {
        if (def.reportTo === "Goliath") {
          // the stone flies, and the giant topples over
          npcs.setFallen("Goliath", true);
          audio.sfx("stomp");
          shake = Math.max(shake, 0.6);
        }
        earn(e.pay);
        score += 100;
        jobsDone++;
        storage.set("jobsDone", jobsDone);
        hud.setCoins(bank);
        hud.setScore(score);
        hud.setJob(null);
        audio.sfx("chest");
        if (pet.active) pet.cheer();
        const at = players[0].pos;
        particles.burst(at.x, at.y + 1.6, at.z, 0xffd93d, 30, 5, 1, 4);
        hud.showDialog(handedTo ?? e.boss, `${handedTo && def.got ? def.got : e.thanks}${e.end ? " " + e.end : ""} Here's your pay: ${e.pay} coins! 💰`);
        hud.showToast(`💼 Job done! +${e.pay} coins · jobs done: ${jobsDone}`);
        story.note({ e: "job", id: jid });
      } else if (elapsed - rideHintAt > 4) {
        rideHintAt = elapsed;
        hud.showToast(`Hop in the ${RIDE_ICON[e.ride]} for this job!`);
      }
    }
  }

  // ── The story: The Lighthouse Lamps ──────────────────────────────────────
  const capFirst = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

  function storyNow(): StoryNow {
    const p = players[0];
    const r = p.riding ? rideOf(p) : null;
    return {
      kid: r ? r.pos : p.pos,
      driving: r?.kind === "car",
      car: car.group.visible ? car.pos : null,
      job: jobs.id,
      questOn: quests.isActive && quests.label() !== null,
      flowers: flowersHeld,
      riding: r !== null,
      boat: boat.group.visible ? boat.pos : null,
      eye: camera.position,
    };
  }

  function updateStory(dt: number): void {
    const now = storyNow();
    for (const e of story.update(dt, now)) {
      if (e.t === "step") audio.sfx("checkpoint");
      else if (e.t === "toast") hud.showToast(e.text);
      else if (e.t === "picked") {
        audio.sfx("powerup");
        particles.burst(e.x, e.y, e.z, 0xffd23d, 36, 5, 1.1, 4);
        hud.showToast("🪔 You found a lamp!");
      } else if (e.t === "spark") particles.burst(e.x, e.y, e.z, 0xffe27a, 5, 2, 0.6, 2);
      else if (e.t === "home") {
        audio.sfx("win");
        earn(25);
        score += 300;
        hud.setCoins(bank);
        hud.setScore(score);
        if (pet.active) pet.cheer();
        cheerNear(players[0].pos, 12);
        hud.showToast(`🪔 ${capFirst(e.ch.lamp)} flies home to the Lighthouse! ${story.lit} of 9 lamps · +25 coins`);
        storyQueue.push({ card: story.card("outro", e.ch) });
        storyQueueAt = elapsed + 3.2;
      } else if (e.t === "allHome") storyQueue.push({ card: story.card("allHome") });
      else if (e.t === "finale") {
        audio.sfx("fireworks");
        earn(100);
        score += 1000;
        hud.setCoins(bank);
        hud.setScore(score);
        cheerNear(players[0].pos, 30);
        finaleBursts = 14;
        finaleBurstAt = elapsed;
        hud.showToast("🗼 The Lighthouse shines! +100 coins");
        storyQueue.push({ card: story.card("finale") });
        storyQueueAt = elapsed + 4;
        // and out at sea, Skipper Sue can see the way home at last
        if (lostBoat.active) {
          lostBoat.sailHome();
          boatToastAt = elapsed + 5;
        }
      }
    }
    updateLostBoat(dt);
    // fireworks over the Lighthouse
    if (finaleBursts > 0 && elapsed >= finaleBurstAt) {
      finaleBursts--;
      finaleBurstAt = elapsed + 0.4;
      const lh = (world.def.buildings ?? []).find((b) => b.lighthouse);
      if (lh) {
        const c = [0xffd93d, 0xff6b9d, 0x5cb8ff, 0x7ed957, 0xb197fc][finaleBursts % 5];
        particles.burst(lh.x + (Math.random() - 0.5) * 18, lh.h + 7 + Math.random() * 9, lh.z + (Math.random() - 0.5) * 18, c, 44, 7, 1.3, 5);
        if (finaleBursts % 2 === 0) audio.sfx("fireworks");
      }
    }
    if (beacon.active) {
      hud.setStory(beacon.label());
      storyArrow(beacon.target());
    } else if (storm.active || stormPending) {
      hud.setStory(null);
      storyArrow(null);
    } else {
      hud.setStory(story.label(now));
      storyArrow(story.target(now));
    }
    if (storyQueue.length && elapsed >= storyQueueAt && sm.is("playing") && !partyOn() && !selfie && !photo.open && !paint.open && !beacon.active && !storm.active && !stormPending) openStory(storyQueue.shift()!);
  }

  // ── Shine the Light ──────────────────────────────────────────────────────
  /** Keeper's milestones: every boat ever guided home counts (no time limits, nothing to lose). */
  const BEACON_MILESTONES = [
    { n: 10, text: "Keeper Kai says you're a natural!" },
    { n: 25, text: "You're a real lighthouse keeper now!" },
    { n: 50, text: "Every sailor knows your light!" },
    { n: 100, text: "\"Ye are the light of the world.\" (Matthew 5:14)" },
  ];
  /** This level's lighthouse, when it stands by the sea. */
  function beaconHouse(): { x: number; z: number; h: number } | null {
    if (world.def.sea === undefined) return null;
    return (world.def.buildings ?? []).find((b) => b.lighthouse) ?? null;
  }

  /** A sky for a while: colours, how far you can see, how bright the sun and sky light are (times the real ones). */
  /**
   * A sky for a while: how far you can see (metres, or times the real distances with `rel`), how
   * bright the sun, sky light and reflections are (times the real ones). While a mood shows, the sky
   * dome and the sun fade away and the sky is the fog's own colour, so the horizon melts into it.
   */
  type SkyMood = { fog: number | "grey"; near: number; far: number; rel?: boolean; sun: number; hemi: number; env: number };
  /** The misty dusk while the lighthouse lamp is worked. */
  const FOGGY: SkyMood = { fog: 0x7f8ba3, near: 6, far: 58, sun: 0.4, hemi: 0.6, env: 0.55 };
  /** The night of the big storm: dark, wet and windy. */
  const STORMY: SkyMood = { fog: 0x2e384b, near: 8, far: 80, sun: 0.22, hemi: 0.45, env: 0.4 };
  /** A passing shower: the world's own sky gone soft grey (so a night shower stays dark), and you can still see a fair way. */
  const SHOWERY: SkyMood = { fog: "grey", near: 0.45, far: 0.7, rel: true, sun: 0.28, hemi: 0.9, env: 0.7 };

  /**
   * Show a mood, `k` of the way there from the real sky (0..1; the real sky is kept the first time),
   * or null to put the real sky back.
   */
  function skyMood(m: SkyMood | null, k = 1): void {
    const fog = scene.fog instanceof THREE.Fog ? scene.fog : null;
    const dome = world.skyDome;
    const see = (on: boolean): void => {
      // (fading the dome means drawing it see-through: a different shader, so it's rebuilt when that changes)
      if (dome && dome.material.transparent !== on) {
        dome.material.transparent = on;
        dome.material.needsUpdate = true;
      }
    };
    if (!m) {
      if (!moodSave.on) return;
      moodSave.on = false;
      scene.background = moodSave.bg;
      if (dome) {
        see(false);
        dome.material.opacity = 1;
        dome.visible = true;
      }
      for (const o of world.sunParts) o.visible = true;
      sun.intensity = moodSave.sun;
      hemi.intensity = moodSave.hemi;
      scene.environmentIntensity = moodSave.env;
      if (fog) {
        fog.color.copy(moodSave.fog);
        fog.near = moodSave.near;
        fog.far = moodSave.far;
      }
      return;
    }
    if (!moodSave.on) {
      moodSave.on = true;
      moodSave.bg = scene.background;
      moodSave.sun = sun.intensity;
      moodSave.hemi = hemi.intensity;
      moodSave.env = scene.environmentIntensity;
      if (fog) {
        moodSave.fog.copy(fog.color);
        moodSave.near = fog.near;
        moodSave.far = fog.far;
      }
    }
    const L = THREE.MathUtils.lerp;
    if (m.fog === "grey") {
      moodSky.copy(moodSave.fog);
      const l = moodSky.r * 0.3 + moodSky.g * 0.59 + moodSky.b * 0.11;
      moodSky.lerp(moodGrey.setRGB(l, l, l), 0.7).multiplyScalar(0.7);
    } else moodSky.setHex(m.fog);
    scene.background = moodSky;
    if (dome) {
      dome.visible = k < 1;
      see(k > 0);
      dome.material.opacity = 1 - k;
    }
    for (const o of world.sunParts) o.visible = k < 0.5;
    sun.intensity = L(moodSave.sun, moodSave.sun * m.sun, k);
    hemi.intensity = L(moodSave.hemi, moodSave.hemi * m.hemi, k);
    scene.environmentIntensity = L(moodSave.env, moodSave.env * m.env, k);
    if (fog) {
      fog.color.copy(moodSave.fog).lerp(moodSky, k);
      fog.near = L(moodSave.near, m.rel ? moodSave.near * m.near : m.near, k);
      fog.far = L(moodSave.far, m.rel ? moodSave.far * m.far : m.far, k);
    }
  }

  /** The camera's right, flat on the ground. */
  function flatRight(): THREE.Vector3 {
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion).setY(0);
    return camRight.lengthSq() > 1e-6 ? camRight.normalize() : camRight.set(1, 0, 0);
  }

  // ── Rain showers and rainbows (weather.ts) ───────────────────────────────
  /** How long a shower rains, the sky greying over and clearing again, and how long a rainbow stays (s). */
  const SHOWER_LEN = 24, SKY_IN = 4, SKY_OUT = 5, RAINBOW_LIFE = 90;
  const UMBRELLAS = [0xff5a5a, 0xffc93d, 0x3fa9f5, 0xff7eb6, 0x55c76a, 0x9b6bff, 0xff9142];
  const RAINBOW_VERSE = `"I do set my bow in the cloud, and it shall be for a token of a covenant between me and the earth." (Genesis 9:13)`;

  /** Showers come by themselves for players; in an automated test only when it asks (?weather=1), so tests stay predictable. */
  const autoShowers = !navigator.webdriver || new URLSearchParams(location.search).has("weather");

  /** The next shower: a few minutes into a world, then a few minutes after each one. */
  function scheduleShower(first: boolean): void {
    showerAt = world.def.showers && autoShowers ? elapsed + (first ? 150 + Math.random() * 60 : 240 + Math.random() * 120) : -1;
  }

  /** Can a shower start now? Not in the storm or the lighthouse game, not indoors or on a page, not while the last one's rainbow is out. */
  function showerOk(): boolean {
    return !!world.def.showers && sm.is("playing") && showerT < 0 && clearT <= 0 && rainbowAt < 0 && !rainbow.active
      && !beacon.active && !storm.active && !stormPending && !world.isInside(players[0].pos);
  }

  function startShower(): void {
    showerT = 0;
    showerAt = -1;
    showerNo++;
    rainK0 = cloudK;
    cloudK = 0;
    audio.rain(true);
    puddles.lay(puddleSpots());
    puddleDryAt = -1;
    puddleDry = 1 / 20;
    hud.showToast("🌧️ Pitter-patter! A little rain shower. Up go the umbrellas! ☂️ Keep watching the sky for a rainbow afterwards! 🌈");
    // the villagers put their umbrellas up, a moment apart
    for (const n of npcs.items) if (!n.fallen) umbrellaAt.set(n.p, { at: elapsed + 0.4 + Math.random() * 2.2, up: true });
  }

  /** The rain stops; the sky clears and a rainbow comes out. */
  function endShower(): void {
    if (showerT < 0) return;
    showerT = -1;
    audio.rain(false);
    clearT = SKY_OUT;
    for (const n of npcs.items) umbrellaAt.set(n.p, { at: elapsed + 0.3 + Math.random() * 2.4, up: false });
    rainbowAt = elapsed + 2.5;
    puddleDryAt = elapsed + 75; // (a minute or so to splash in, then they dry up over 20 s)
    scheduleShower(false);
  }

  /** No rain and no rainbow, at once (a new world; the lighthouse game wants the sky). */
  function clearWeather(): void {
    if (showerT >= 0 || clearT > 0 || cloudK > 0) skyMood(null);
    cloudK = 0;
    for (const p of players) if (p.underUmbrella) p.setUmbrella(false);
    showerT = -1;
    clearT = 0;
    rainbowAt = -1;
    rainbowEnd = -1;
    glanceT = -1;
    audio.rain(false);
    showerRain.mesh.visible = false;
    rainbow.clear();
    puddles.clear();
    puddleDryAt = -1;
    umbrellaAt.clear();
    for (const n of npcs.items) if (n.p.underUmbrella) umbrella(n, false);
  }

  /** A villager's umbrella up or down (their name tag rises above it). */
  function umbrella(n: (typeof npcs.items)[number], up: boolean): void {
    const i = npcs.items.indexOf(n);
    n.p.setUmbrella(up, UMBRELLAS[(i < 0 ? 0 : i) % UMBRELLAS.length]);
    n.tag.userData.y ??= n.tag.position.y;
    n.tag.position.y = up ? n.tag.userData.y + 0.85 : n.tag.userData.y;
  }

  /** Somewhere a kid can stand: flat open ground (not a ledge or a fence top), clear of walls and people. */
  function standable(v: THREE.Vector3): boolean {
    const t = STAND_V.set(v.x, v.y + 0.1, v.z);
    world.resolveSolids(t, 0.8);
    if (Math.hypot(t.x - v.x, t.z - v.z) > 0.01) return false;
    for (const [dx, dz] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) {
      const g = world.groundAt(v.x + dx, v.z + dz, v.y + 1);
      if (!g || Math.abs(g.y - v.y) > 0.3) return false;
    }
    return !npcs.items.some((n) => n.p.pos.distanceTo(v) < 1.8);
  }
  const STAND_V = new THREE.Vector3();

  // ── Villagers who answer the kid's stickers ──────────────────────────
  /** A villager answers in a sticker bubble over their head (lifted above an umbrella). */
  /** The last few things villagers said in their bubbles (for tests). */
  const saidLog: string[] = [];
  function npcSay(n: Npc, text: string): void {
    let e = npcBubbles.get(n);
    if (!e || e.g !== n.p.group) {
      e?.b.clear();
      e = { b: new Bubble(n.p.group, 2.85), g: n.p.group };
      npcBubbles.set(n, e);
    }
    e.b.y = n.p.underUmbrella ? 3.75 : n === birthday ? 3.35 : 2.85;
    e.b.say(text);
    // (their mouth moves while they say it)
    n.p.feel("talk", THREE.MathUtils.clamp(text.length * 0.05, 1.2, 3.5));
    saidLog.push(`${n.def.name}: ${text}`);
    if (saidLog.length > 30) saidLog.shift();
  }

  function later(s: number, fn: () => void): void {
    queued.push({ at: elapsed + s, fn });
  }

  /** The nearest villager within `reach` of a point who's standing (and passes `ok`). */
  function villagerNear(at: THREE.Vector3, reach: number, ok: (n: Npc) => boolean = () => true): Npc | null {
    let best: Npc | null = null, bd = reach * reach;
    for (const n of npcs.items) {
      const d = n.p.pos.distanceToSquared(at);
      if (d < bd && !n.fallen && Math.abs(n.p.pos.y - at.y) < 3 && ok(n)) { bd = d; best = n; }
    }
    return best;
  }

  const groundOrNull = (x: number, z: number, y: number): number | null => world.groundAt(x, z, y)?.y ?? null;
  /** Can a villager walk from a to b: no wall, no drop, not into deep water? */
  function stepOk(a: THREE.Vector3, b: THREE.Vector3): boolean {
    if (Math.abs(b.y - a.y) > 0.75) return false;
    const sea = world.def.sea;
    if (sea !== undefined && b.y < sea - 0.35) return false;
    const t = PARADE_V.set(b.x, b.y + 0.1, b.z);
    world.resolveSolids(t, 0.3);
    return Math.hypot(t.x - b.x, t.z - b.z) < 0.01;
  }

  /** Room to stand at p, beside the kid's path: ground within a step of p's height, no wall, not in deep water. */
  function placeBeside(p: THREE.Vector3): boolean {
    const g = world.groundAt(p.x, p.z, p.y + 0.6)?.y;
    const sea = world.def.sea;
    if (g === undefined || Math.abs(g - p.y) > 0.35 || (sea !== undefined && g < sea - 0.35)) return false;
    const t = PARADE_V.set(p.x, g + 0.1, p.z);
    world.resolveSolids(t, 0.3);
    if (Math.hypot(t.x - p.x, t.z - p.z) > 0.01) return false;
    p.y = g;
    return true;
  }

  /** Why a villager can't leave their spot (a few words), or null if they can come along. */
  function staysPut(n: Npc): string | null {
    const d = n.def;
    if (d.scale) return "😊 I'll stay here!";
    if (d.boat) return "⛵ I must mind my boat!";
    if (d.sells || d.job) return "💼 Sorry, I'm working!";
    if (d.quest || story.needs(d.name)) return "😊 I'll stay here!";
    return null;
  }

  /** 👉 Follow me! The nearest villager comes along (up to five make a parade). */
  function followMe(): void {
    const k = players[0];
    if (k.riding || k.seated) return;
    const n = villagerNear(k.pos, 8, (v) => !parade.isAway(v) || visiting.has(v));
    if (!n) return;
    const pals = new Set(visiting.values());
    const why = parade.followers >= PARADE_MAX ? "🎉 Next time!" : visiting.has(n) ? "😊 I'm visiting a friend!" : pals.has(n) ? "😊 My friend is visiting!" : staysPut(n);
    const line = why ? null : lineOver(n.p.pos.clone(), k.pos.clone(), groundOrNull, stepOk);
    if (!line) {
      npcSay(n, why ?? "😊 I'll wait here!");
      return;
    }
    parade.follow(n, line);
    n.away = parade.walkOf(n);
    npcSay(n, "👍 OK!");
    audio.sfx("buddy");
    const f = parade.followers;
    if (f >= 3 && !paradeTold.has("parade")) {
      paradeTold.add("parade");
      audio.sfx("win");
      particles.burst(k.pos.x, k.pos.y + 1.8, k.pos.z, 0xffd93d, 30, 4, 1, 5);
      hud.showToast(`🎉 A parade! ${f} friends are following you! "Behold, how good and how pleasant it is for brethren to dwell together in unity!" (Psalm 133:1)`);
    } else if (!paradeTold.has("follow")) {
      paradeTold.add("follow");
      hud.showToast(`👉 ${n.def.name} is coming with you! Show them round, or ${onTouch() ? "tap 🙌" : "press E"} to play a game together. Say 👉 near someone else to start a parade!`);
    } else if (f === 2 && !paradeTold.has("seekTip")) {
      paradeTold.add("seekTip");
      hud.showToast(`👉 ${n.def.name} is coming too! With two friends following you can play 🙈 Hide and seek: ${onTouch() ? "tap the 🙈 button" : "press E"}!`);
    } else hud.showToast(f > 1 ? `👉 ${n.def.name} is coming too! ${f} friends are following you.` : `👉 ${n.def.name} is coming with you!`);
  }

  /** 🆘 Help! Someone close by runs over to check the kid is all right (a heart too, now and then). */
  function helpMe(): void {
    const k = players[0];
    const near = npcs.items
      .filter((n) => !n.fallen && !n.def.scale && !parade.isAway(n) && Math.abs(n.p.pos.y - k.pos.y) < 3 && n.p.pos.distanceTo(k.pos) < 15)
      .sort((a, b) => a.p.pos.distanceToSquared(k.pos) - b.p.pos.distanceToSquared(k.pos));
    for (const n of near.slice(0, 4)) {
      const dir = PARADE_V.subVectors(n.p.pos, k.pos).setY(0);
      if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
      dir.normalize();
      const spot = k.pos.clone().addScaledVector(dir, 1.2);
      const line = lineOver(n.p.pos.clone(), spot, groundOrNull, stepOk);
      if (!line) continue;
      parade.help(n, line);
      n.away = parade.walkOf(n);
      npcSay(n, "💛 Coming!");
      return;
    }
    const n = villagerNear(k.pos, 25);
    if (n) npcSay(n, "💛 Are you OK?");
  }

  /** Someone who came running has reached the kid: a pat on the shoulder, kind words, maybe a heart. */
  function helpArrived(n: Npc): void {
    const k = players[0];
    n.p.reach(PARADE_V.set(k.pos.x, k.pos.y + 1.25 * k.group.scale.y, k.pos.z), "pat");
    const give = hearts < maxHearts && elapsed - heartGiftAt > 60;
    if (give) {
      heartGiftAt = elapsed;
      hearts++;
      hud.setHearts(hearts, maxHearts);
      audio.sfx("powerup");
      particles.burst(k.pos.x, k.pos.y + 1.6, k.pos.z, 0xff6b9d, 14, 2.4, 0.8, 4);
    } else audio.sfx("talk");
    hud.showDialog(n.def.name, give
      ? "Are you all right? There, there. Here's a big hug, and a heart to keep you going! ❤️"
      : "Are you all right? There, there, I'm here. You're never on your own! 💛");
    if (!paradeTold.has("help")) {
      paradeTold.add("help");
      hud.showToast(`🆘 ${n.def.name} came running to help! "Bear ye one another's burdens, and so fulfil the law of Christ." (Galatians 6:2)`);
    }
  }

  /** ❤️ Friends! The nearest villager is the kid's friend (counted on this device). */
  function befriend(): void {
    const k = players[0];
    const n = villagerNear(k.pos, 6);
    if (!n) return;
    npcSay(n, "❤️ Friends!");
    n.p.dance();
    particles.burst(n.p.pos.x, n.p.pos.y + 2.2, n.p.pos.z, 0xff6b9d, 12, 2, 0.8, 4);
    greeted.add(n.def.name);
    const friends = new Set(storage.get<string[]>("friends", []));
    if (friends.has(n.def.name)) return;
    friends.add(n.def.name);
    storage.set("friends", [...friends].slice(-400));
    npcs.markFriend(n.def.name);
    queueLetter(n.def.name, "friend");
    noteHome(n.def.name);
    const c = friends.size;
    audio.sfx("buddy");
    if (c === 5 || c === 10 || c === 25 || c === 50) {
      earn(5);
      hud.setCoins(bank);
      hud.showToast(`❤️ ${c} friends! ${c >= 25 ? "Everyone loves you!" : "What a friendly kid!"} +5`);
    } else if (c === 1) hud.showToast(`❤️ You and ${n.def.name} are friends now! "A friend loveth at all times." (Proverbs 17:17)`);
    else hud.showToast(`❤️ You and ${n.def.name} are friends now! That's ${c} friends.`);
  }

  /** The kid waved, cheered or said wow: the villagers close by answer. */
  function villagersAnswer(i: number): void {
    const k = players[0];
    const em = STICKERS[i].emoji;
    const near = npcs.items
      .filter((n) => !n.fallen && n.p.pos.distanceToSquared(k.pos) < 81 && Math.abs(n.p.pos.y - k.pos.y) < 3)
      .sort((a, b) => a.p.pos.distanceToSquared(k.pos) - b.p.pos.distanceToSquared(k.pos));
    const friends = new Set(storage.get<string[]>("friends", []));
    const forPet = em === "⭐" && trickAt === elapsed; // (the pet just did a trick)
    near.forEach((n, j) => later(0.25 + j * 0.18, () => {
      if (em === "👋") {
        n.p.reach(null, "wave");
        if (j < 2) npcSay(n, friends.has(n.def.name) ? `👋 Hi, ${kidName()}!` : "👋 Hi!");
      } else if (em === "🎉") {
        n.p.dance();
        if (n === birthday) birthdayParty(n);
        else if (j < 3) npcSay(n, "🎉 Yay!");
      } else if (em === "⭐" && j < 2) {
        npcSay(n, j ? "😮 Ooh!" : forPet ? `🐾 What a clever ${PET_NAMES[profile.pet] || "pet"}!` : "⭐ Wow!");
      }
    }));
  }

  /** The kid danced: everyone close by joins in, and three or more make a dance party. */
  function danceAlong(): void {
    const k = players[0];
    let n = 0;
    for (const v of npcs.items) {
      if (v.fallen || v.p.pos.distanceToSquared(k.pos) > 100 || Math.abs(v.p.pos.y - k.pos.y) > 3) continue;
      n++;
      later(0.3 + Math.random() * 0.5, () => v.p.dance());
    }
    if (n < 3) return;
    later(0.6, () => {
      audio.sfx("win");
      particles.burst(k.pos.x, k.pos.y + 2, k.pos.z, 0xff6b9d, 20, 4, 1.1, 5);
      particles.burst(k.pos.x, k.pos.y + 2, k.pos.z, 0x7ad0ff, 20, 4, 1.1, 5);
      if (!paradeTold.has("party")) {
        paradeTold.add("party");
        hud.showToast(`💃 A dance party! Everyone's dancing with you! "Let them praise his name in the dance." (Psalm 149:3)`);
      }
    });
  }

  /**
   * Village life, far from the kid (9–30 m, so it's seen from a distance and never gets in the way):
   * now and then someone has a snack, waves across the field at a kid they know, or turns to a
   * neighbour for a little chat in sticker bubbles.
   */
  function updateVillageLife(dt: number): void {
    if ((lifeT -= dt) > 0) return;
    lifeT = 1.5 + Math.random() * 2;
    if (!sm.is("playing") || storm.active || beacon.active || seek) return;
    const k = players[0].pos;
    const busy = new Set(visiting.values());
    const idle = (n: Npc) => !n.sad && !n.away && !n.fallen && !n.p.underUmbrella && n.p.group.visible && n.p.debugGesture() === "" && !n.def.boat && !busy.has(n);
    const far = npcs.items.filter((n) => { const d = n.p.pos.distanceTo(k); return d > 9 && d < 30 && idle(n); });
    if (!far.length) return;
    // now and then someone strolls over to visit a neighbour (two at a time at most)
    if ((forceVisit || (!visitsOff && Math.random() < 0.16)) && visiting.size < 2) {
      for (const v of [...far].sort(() => Math.random() - 0.5)) {
        if (staysPut(v) || (!forceVisit && elapsed - (visitedAt.get(v.def.name) ?? -999) < 75)) continue;
        const near = (o: Npc, most: number) => {
          if (o === v || !idle(o) || Math.abs(o.p.pos.y - v.p.pos.y) > 1.2 || o.p.pos.distanceTo(k) < 9) return false;
          const d = o.p.pos.distanceTo(v.p.pos);
          return d > 5 && d < most;
        };
        // (on someone's birthday, the neighbours drop round to see them)
        const pal = (birthday && near(birthday, 24) ? birthday : null) ?? npcs.items.find((o) => near(o, 16));
        if (!pal) continue;
        // (to just short of them, as people stand to talk)
        const to = pal.p.pos.clone().sub(v.p.pos);
        to.multiplyScalar((to.length() - 1.3) / to.length()).add(v.p.pos);
        const line = lineOver(v.p.pos.clone(), to, groundOrNull, stepOk);
        if (!line || line.length < 4) continue;
        parade.visit(v, line);
        v.away = parade.walkOf(v);
        visiting.set(v, pal);
        visitedAt.set(v.def.name, elapsed);
        forceVisit = false;
        return;
      }
      if (forceVisit) { lifeT = 0.2; return; }
    }
    const n = far[Math.floor(Math.random() * far.length)];
    const r = Math.random();
    const friends = storage.get<string[]>("friends", []);
    const pal = npcs.items.find((o) => o !== n && idle(o) && o.p.pos.distanceTo(n.p.pos) < 5 && Math.abs(o.p.pos.y - n.p.pos.y) < 1.2 && o.p.pos.distanceTo(k) > 9);
    if (r < 0.3 && (n.met || friends.includes(n.def.name))) {
      // hello from across the field
      n.turnTo = Math.atan2(k.x - n.p.pos.x, k.z - n.p.pos.z);
      later(0.8, () => { n.p.reach(null, "wave"); npcSay(n, "👋"); });
    } else if (r < 0.65 && pal) {
      n.turnTo = Math.atan2(pal.p.pos.x - n.p.pos.x, pal.p.pos.z - n.p.pos.z);
      pal.turnTo = Math.atan2(n.p.pos.x - pal.p.pos.x, n.p.pos.z - pal.p.pos.z);
      const a = CHAT[Math.floor(Math.random() * CHAT.length)];
      let b = CHAT[Math.floor(Math.random() * CHAT.length)];
      if (b === a) b = "😄 Ha ha!";
      later(0.7, () => npcSay(n, a));
      later(2.2, () => npcSay(pal, b));
    } else n.p.eat(); // a snack or a drink
  }

  /** One villager a day, on each level with a few people about, has a birthday (picked from the date). */
  function pickBirthday(): void {
    balloons?.traverse((o) => { if (o instanceof THREE.Line) o.geometry.dispose(); });
    birthday = null;
    balloons = null;
    birthdayArmed = true;
    birthdayThanked = false;
    const who = npcs.items.filter((n) => !n.def.boat && !n.def.scale && !n.def.job && !n.def.sells && !n.def.quest);
    if (who.length < 3) return;
    const n = who[(dayNumber() * 7 + levelIdx * 13) % who.length];
    birthday = n;
    npcs.markBirthday(n.def.name);
    balloons = makeBalloons();
    n.p.group.add(balloons);
  }

  /** Three balloons on strings, held at the side (they bob about in the breeze). */
  function makeBalloons(): THREE.Group {
    balloonKit ??= {
      geo: new THREE.SphereGeometry(0.2, 16, 12),
      mats: [0xff6b9d, 0xffd93d, 0x4dabf7].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.05 })),
      string: new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
    };
    const kit = balloonKit;
    const g = new THREE.Group();
    g.userData.shared = true; // (the villagers' clean-up leaves the shared balloon parts alone)
    const knot = new THREE.Vector3(0.42, 0.95, 0.08);
    [[0.6, 2.05, -0.12], [0.86, 2.25, 0.1], [0.58, 2.4, 0.14]].forEach((t, i) => {
      const b = new THREE.Mesh(kit.geo, kit.mats[i]);
      b.scale.set(1, 1.18, 1);
      b.position.set(t[0], t[1], t[2]);
      b.castShadow = true;
      b.userData.base = b.position.clone();
      b.userData.phase = i * 2.1;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([knot, new THREE.Vector3(t[0], t[1] - 0.24, t[2])]), kit.string);
      b.userData.line = line;
      g.add(b, line);
    });
    return g;
  }

  function updateBalloons(): void {
    if (!balloons || !birthday) return;
    balloons.visible = !birthday.fallen;
    if (!birthday.p.group.visible || !birthday.p.near) return;
    for (const o of balloons.children) {
      const base = o.userData.base as THREE.Vector3 | undefined;
      if (!base) continue;
      const ph = o.userData.phase as number;
      o.position.set(base.x + Math.sin(elapsed * 0.9 + ph) * 0.05, base.y + Math.sin(elapsed * 1.4 + ph) * 0.04, base.z + Math.cos(elapsed * 0.8 + ph) * 0.05);
      const pos = (o.userData.line as THREE.Line).geometry.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(1, o.position.x, o.position.y - 0.24, o.position.z);
      pos.needsUpdate = true;
    }
  }

  function wishedToday(name: string): boolean {
    const w = storage.get<{ day: number; names: string[] }>("birthdayWished", { day: -1, names: [] });
    return w.day === dayNumber() && Array.isArray(w.names) && w.names.includes(name);
  }

  /** What the pet can learn, and after how many goes of practice (each pet learns for itself). */
  const TRICKS: { kind: PetTrick; name: string; at: number }[] = [
    { kind: "spin", name: "Spin", at: 3 },
    { kind: "hop", name: "Bunny hops", at: 6 },
    { kind: "roll", name: "Roll over", at: 10 },
    { kind: "beg", name: "Dance on two legs", at: 15 },
  ];
  let trickAt = -9;
  const practice = (): Record<string, number> => { const r = storage.get<Record<string, number>>("petPractice", {}); return r && typeof r === "object" ? r : {}; };
  const tricksKnown = (): number => { const n = practice()[String(profile.pet)] ?? 0; return TRICKS.filter((t) => n >= t.at).length; };

  /** ⭐ near the pet: it has a go at a trick. Practice makes perfect: a new trick at 3, 6, 10 and 15 goes. */
  function petStar(): boolean {
    const k = players[0];
    if (!pet.active || k.riding || seek || tag || copy || petVisit || (sniff && elapsed < sniff.until) || elapsed - trickAt < 1.2) return false;
    if (pet.group.position.distanceTo(k.pos) > 5) return false;
    if (pet.napOn) {
      idleT = 0; // (awake again: the trick can wait for the next ⭐)
      return false;
    }
    trickAt = elapsed;
    const all = practice();
    const key = String(profile.pet);
    const goes = (all[key] ?? 0) + 1;
    all[key] = goes;
    storage.set("petPractice", all);
    const known = TRICKS.filter((t) => goes >= t.at);
    const learned = TRICKS.find((t) => t.at === goes);
    const next = TRICKS.find((t) => goes < t.at);
    // the one it just learned; or, now and then, a wobbly try at the next; or one it knows
    const kind = learned ? learned.kind : next && (!known.length || goes % 3 === 0) ? next.kind : known[goes % known.length].kind;
    pet.group.rotation.y = Math.atan2(k.pos.x - pet.group.position.x, k.pos.z - pet.group.position.z);
    pet.trick(kind, !learned && !known.some((t) => t.kind === kind));
    dailyNote({ e: "trick" });
    audio.sfx("pet");
    if (learned) {
      const name = PET_NAMES[profile.pet] || "pet";
      earn(2);
      hud.setCoins(bank);
      later(0.9, () => audio.sfx("win"));
      hud.showToast(`🐾 Your ${name} learned a new trick: ${learned.name}! +2 "A righteous man regardeth the life of his beast." (Proverbs 12:10)`);
    } else if (goes === 1) hud.showToast("🐾 Your pet is trying a trick! Say ⭐ again to practise: practice makes perfect.");
    return true;
  }

  // ── thank-you letters: a kindness brings a letter from that villager a few minutes later (or next time) ──
  type LetterKind = "flowers" | "birthday" | "pet" | "friend" | "best" | "cheer";
  interface Letter { from: string; kind: LetterKind; pet: number; at: number; read: boolean; told: boolean; reply?: string; thanked?: boolean }
  /** Fixed letters (the kid's game nickname, the villager's name, the pet): nothing typed by anyone. */
  const LETTER_TEXT: Record<LetterKind, (kid: string, pet: string) => string> = {
    flowers: (kid) => `Dear ${kid}, thank you for the lovely flowers! I put them in a vase by my window, and they make me smile every morning.`,
    birthday: (kid) => `Dear ${kid}, thank you for wishing me a happy birthday! Your kind wishes made it a wonderful day.`,
    pet: (kid, pet) => `Dear ${kid}, your ${pet} came to say hello today! What a sweet friend you have. Please bring them to visit again soon.`,
    friend: (kid) => `Dear ${kid}, I'm so glad we're friends! Come and wave hello whenever you pass by.`,
    best: (kid) => `Dear ${kid}, you're my best friend! Thank you for all the games we've played together.`,
    cheer: (kid) => `Dear ${kid}, thank you for cheering me up when I was feeling sad. You turned my rainy day into a sunny one!`,
  };
  const LETTER_SIGN: Record<LetterKind, string> = { flowers: "Love", birthday: "Love", pet: "Your friend", friend: "Your friend", best: "Your best friend", cheer: "Your friend" };
  const LETTER_VERSE: Record<LetterKind, string> = {
    flowers: `"A merry heart maketh a cheerful countenance." (Proverbs 15:13)`,
    birthday: `"Rejoice evermore." (1 Thessalonians 5:16)`,
    pet: `"The LORD is good to all: and his tender mercies are over all his works." (Psalm 145:9)`,
    friend: `"A friend loveth at all times." (Proverbs 17:17)`,
    best: `"I thank my God upon every remembrance of you." (Philippians 1:3)`,
    cheer: `"Wherefore comfort yourselves together, and edify one another, even as also ye do." (1 Thessalonians 5:11)`,
  };
  /**
   * How long a letter takes to come (real time; it waits for the next game if the kid has gone). In an
   * automated test, only when the test asks (so a letter never pops up in the middle of another check).
   */
  const LETTER_DELAY = navigator.webdriver ? 1e12 : 3 * 60 * 1000;
  const loadLetters = (): Letter[] => {
    const v = storage.get<Letter[]>("letters", []);
    return Array.isArray(v) ? v.filter((l) => l && typeof l.from === "string" && LETTER_TEXT[l.kind] !== undefined && typeof l.at === "number") : [];
  };
  const letters = loadLetters();
  let mailAt = 0;
  const letterText = (l: Letter) => `${LETTER_TEXT[l.kind](kidName(), PET_NAMES[l.pet] || "pet")} ${LETTER_SIGN[l.kind]}, ${l.from}. ${LETTER_VERSE[l.kind]}`;

  /** A villager will write to say thank you (each kind once a day from each, four a day at most). */
  function queueLetter(from: string, kind: LetterKind): void {
    const day = dayNumber();
    const log = storage.get<{ day: number; keys: string[] }>("lettersDay", { day: -1, keys: [] });
    const today = log && log.day === day && Array.isArray(log.keys) ? log : { day, keys: [] as string[] };
    const key = `${from}|${kind}`;
    if (today.keys.includes(key) || today.keys.length >= 4) return;
    today.keys.push(key);
    storage.set("lettersDay", today);
    letters.push({ from, kind, pet: profile.pet, at: Date.now() + LETTER_DELAY, read: false, told: false });
    while (letters.length > 40) { const i = letters.findIndex((l) => l.read); letters.splice(i >= 0 ? i : 0, 1); }
    storage.set("letters", letters);
  }

  /** Letters that have come: the 📬 shows, and a new one is announced (once). */
  function updateMail(): void {
    if (elapsed < mailAt) return;
    mailAt = elapsed + 1;
    const now = Date.now();
    const come = letters.filter((l) => l.at <= now);
    const fresh = come.filter((l) => !l.told);
    if (fresh.length && sm.is("playing") && !hud.toastShowing) {
      for (const l of fresh) l.told = true;
      storage.set("letters", letters);
      audio.sfx("pop");
      hud.showToast(fresh.length === 1 ? `📬 A letter from ${fresh[0].from}! Tap 📬 to read it.` : `📬 ${fresh.length} letters for you! Tap 📬 to read them.`);
    }
    hud.setMail(come.filter((l) => !l.read).length, come.length);
  }
  hud.onMail(() => {
    const now = Date.now();
    const come = letters.filter((l) => l.at <= now).reverse();
    hud.openMail(come.map((l) => ({ from: l.from, text: letterText(l), isNew: !l.read, reply: l.reply ?? null })), (i, em) => {
      const l = come[i];
      if (!l || l.reply) return;
      l.reply = em;
      storage.set("letters", letters);
      audio.sfx("pop");
      hud.showToast(`💌 Your ${em} is on its way to ${l.from}!`);
    });
    for (const l of come) { l.read = true; l.told = true; }
    storage.set("letters", letters);
    hud.setMail(0, come.length);
  });

  /** Someone who got the kid's reply to their letter says thank you (once, however many replies). */
  function replyThanks(name: string): string | null {
    const got = letters.filter((l) => l.from === name && l.reply && !l.thanked);
    if (!got.length) return null;
    for (const l of got) l.thanked = true;
    storage.set("letters", letters);
    const em = got[got.length - 1].reply;
    return em === "❤️" ? `💌 I got your ❤️, ${kidName()}! It made my heart so happy!`
      : em === "😊" ? `💌 I got your 😊, ${kidName()}! It made me smile all day!`
      : `💌 I got your 🌟, ${kidName()}! You're a star too!`;
  }

  /** A friend's hello by the device's clock: good morning, good afternoon or good evening. */
  const timeHello = (): string => {
    const h = new Date().getHours();
    if (h < 5) return `🌙 Hello, ${kidName()}! It's very late. Sleep well soon!`;
    if (h < 12) return `☀️ Good morning, ${kidName()}!`;
    if (h < 17) return `👋 Good afternoon, ${kidName()}!`;
    return `🌙 Good evening, ${kidName()}!`;
  };

  // ── the pet has a nap when the kid stands still a long while, and wakes as soon as they move ──
  let napZ: THREE.Sprite | null = null, napHush = false;
  const NAP_V = new THREE.Vector3();
  function updatePetNap(fetching: boolean): void {
    const k = players[0];
    const want = pet.active && !fetching && idleT >= 20 && !k.riding && !seek && !tag && !copy && !petVisit && !(sniff && elapsed < sniff.until) && sm.is("playing");
    if (want !== pet.napOn) {
      pet.nap(want);
      if (want) napHush = false;
    }
    if (pet.asleep) {
      // 💤 drifting up from the pet
      if (!napZ) {
        napZ = makeTextSprite("💤", { bg: "rgba(0,0,0,0)", fg: "#ffffff", size: 44, height: 0.42 });
        scene.add(napZ);
      }
      const h = pet.headAt(NAP_V), c = (elapsed % 2.4) / 2.4;
      napZ.position.set(h.x + 0.08 + c * 0.16, h.y + 0.22 + c * 0.42, h.z);
      napZ.material.opacity = Math.sin(c * Math.PI);
      // someone close by whispers
      if (!napHush) {
        const n = villagerNear(k.pos, 6);
        if (n) {
          napHush = true;
          npcSay(n, `🤫 Shh… your ${PET_NAMES[profile.pet] || "pet"} is having a nap!`);
        }
      }
    } else if (napZ) {
      disposeSprite(napZ);
      napZ = null;
    }
  }

  // ── now and then someone feels a little sad; a kind word, a wave or a silly dance cheers them up ──
  const SAD_WHY = [
    "My kite blew away in the wind…",
    "I tried to bake a cake, and it went all flat…",
    "My best friend moved far away, and I miss them…",
    "I fell over and scraped my knee…",
    "It's been a long day, and I feel a bit lonely…",
    "I dropped my ice cream on the ground…",
    "My little tomato plant got squashed…",
    "I couldn't find anyone to play with today…",
  ];
  /** The kind things that cheer someone up (a sticker, or 💃 a dance). */
  const KIND_ACTS = new Set(["❤️", "🎉", "👋", "⭐", "👉", "💃"]);
  /** Sadness comes by itself for players; in an automated test only when it asks, so tests stay predictable. */
  const autoSad = !navigator.webdriver;
  let sad: { n: Npc; why: string; told: boolean; until: number; cloud: THREE.Sprite } | null = null;
  let sadAt = -1;
  let sadRainbow: { s: THREE.Sprite; until: number } | null = null;
  const cloudY = (n: Npc) => (n.p.underUmbrella ? 4.35 : 3.45) * (n.def.scale ?? 1);

  /** Someone feels sad: near `near` (a test), or anyone a little way off. */
  function startSad(near: THREE.Vector3 | null): boolean {
    const k = players[0];
    const ok = npcs.items.filter((n) => !n.away && !n.fallen && n.p.group.visible && !n.def.boat && !n.def.job && !n.def.quest && !n.def.sells
      && n !== birthday && (n.def.scale ?? 1) < 1.5 && !n.p.underUmbrella);
    let pick: Npc | null = null;
    if (near) {
      let bd = 900;
      for (const n of ok) { const d = n.p.pos.distanceToSquared(near); if (d < bd) { bd = d; pick = n; } }
    } else {
      const far = ok.filter((n) => { const d = n.p.pos.distanceToSquared(k.pos); return d > 64 && d < 1600; });
      pick = far.length ? far[Math.floor(Math.random() * far.length)] : null;
    }
    if (!pick || ok.length < 3) {
      sadAt = elapsed + 60;
      return false;
    }
    const cloud = makeTextSprite("🌧️", { bg: "rgba(0,0,0,0)", fg: "#ffffff", size: 64, height: 0.85 });
    scene.add(cloud);
    pick.sad = true;
    pick.p.feel("sad");
    sad = { n: pick, why: SAD_WHY[Math.floor(Math.random() * SAD_WHY.length)], told: false, until: elapsed + 240, cloud };
    if (!near) hud.showToast("🌧️ Someone on the island looks a little sad. Can you find the little rain cloud, and cheer them up?");
    return true;
  }

  /** No longer sad: cheered up (the cloud turns into a rainbow), or feeling better by themselves in time. */
  function endSad(happy: boolean): void {
    if (!sad) return;
    const s = sad;
    sad = null;
    s.n.sad = false;
    s.n.p.feel("calm");
    if (happy) s.n.p.feel("happy", 6);
    sadAt = elapsed + 420 + Math.random() * 240;
    if (happy) {
      if (sadRainbow) disposeSprite(sadRainbow.s);
      const rb = makeTextSprite("🌈", { bg: "rgba(0,0,0,0)", fg: "#ffffff", size: 56, height: 0.62 });
      rb.position.copy(s.cloud.position);
      scene.add(rb);
      sadRainbow = { s: rb, until: elapsed + 3 };
    } else if (s.told && !s.n.fallen) npcSay(s.n, "🙂 I feel a little better now.");
    disposeSprite(s.cloud);
  }

  /** A new world: nobody sad yet (and the first time someone is, a few minutes in). */
  function clearSad(): void {
    if (sad) {
      sad.n.sad = false;
      sad.n.p.feel("calm");
      disposeSprite(sad.cloud);
      sad = null;
    }
    if (sadRainbow) {
      disposeSprite(sadRainbow.s);
      sadRainbow = null;
    }
    sadAt = elapsed + 240 + Math.random() * 120;
  }

  /** A kind sticker (or a dance) close to someone sad cheers them up. */
  function cheerSad(em: string): boolean {
    if (!sad || !KIND_ACTS.has(em)) return false;
    const k = players[0], n = sad.n;
    if (n.p.pos.distanceToSquared(k.pos) > 4.5 * 4.5) return false;
    endSad(true);
    n.turnTo = Math.atan2(k.pos.x - n.p.pos.x, k.pos.z - n.p.pos.z);
    later(0.4, () => { if (!n.fallen) n.p.dance(); });
    npcSay(n, `😊 Thank you, ${kidName()}! You've cheered me right up!`);
    earn(5);
    hud.setCoins(bank);
    audio.sfx("win");
    particles.burst(n.p.pos.x, n.p.pos.y + 2.2, n.p.pos.z, 0xffd93d, 20, 3, 0.9, 4);
    storage.set("cheeredUp", storage.get("cheeredUp", 0) + 1);
    queueLetter(n.def.name, "cheer");
    dailyNote({ e: "cheer" });
    hud.showToast(`🌈 You cheered ${n.def.name} up! +5 "A merry heart doeth good like a medicine." (Proverbs 17:22)`);
    return true;
  }

  function updateSad(dt: number): void {
    if (sadRainbow) {
      const r = sadRainbow, left = r.until - elapsed;
      r.s.position.y += dt * 0.35;
      r.s.material.opacity = Math.max(0, Math.min(1, left / 1.5));
      if (left <= 0) {
        disposeSprite(r.s);
        sadRainbow = null;
      }
    }
    if (sad) {
      const n = sad.n;
      // (gone, or off with the kid, or a game or the storm has begun: playing together cheers anyone up)
      if (n.fallen || !n.p.group.visible || !npcs.items.includes(n) || n.away || seek || tag || copy || storm.active || beacon.active) {
        endSad(false);
        return;
      }
      sad.cloud.position.set(n.p.pos.x, n.p.pos.y + cloudY(n) + Math.sin(elapsed * 1.6) * 0.05, n.p.pos.z);
      const k = players[0];
      if (!sad.told && sm.is("playing") && n.p.pos.distanceToSquared(k.pos) < 30) {
        sad.told = true;
        npcSay(n, `😢 ${sad.why}`);
        hud.showToast(`😢 ${n.def.name} is feeling sad. A kind word can help! Say ❤️ or 🎉, wave 👋, or do a silly dance 💃.`);
      }
      if (elapsed > sad.until) endSad(false);
      return;
    }
    if (!autoSad || sadAt < 0 || elapsed < sadAt || !sm.is("playing") || storm.active || beacon.active || seek || tag || copy) return;
    startSad(null);
  }

  /** A best friend brings flowers once a day (when the kid's hands are free). */
  const bestGiftReady = () => !flowersHeld && storage.get<number>("bestGiftDay", -1) !== dayNumber();

  /** 🎉 glows for a while: that's how to say happy birthday. */
  function birthdayHint(): void {
    if (copy || tag || seek) return;
    hud.hintButton(4);
    later(10, () => { if (!copy && !tag) hud.hintButton(null); });
  }

  /** The kid said 🎉 to someone on their birthday: a little party (once a day each, +3). */
  function birthdayParty(n: Npc): void {
    if (wishedToday(n.def.name)) {
      later(0.4, () => npcSay(n, "🎈 Thank you for my birthday wishes!"));
      return;
    }
    const d = dayNumber();
    const w = storage.get<{ day: number; names: string[] }>("birthdayWished", { day: -1, names: [] });
    storage.set("birthdayWished", { day: d, names: w.day === d && Array.isArray(w.names) ? [...w.names, n.def.name] : [n.def.name] });
    storage.set("birthdays", storage.get<number>("birthdays", 0) + 1);
    queueLetter(n.def.name, "birthday");
    dailyNote({ e: "birthday" });
    hud.hintButton(null);
    later(0.4, () => npcSay(n, "🎂 Thank you! Hooray!"));
    later(2.4, () => npcSay(n, `😊 You made my birthday so happy, ${kidName()}!`));
    [0xff6b9d, 0xffd93d, 0x4dabf7].forEach((c, j) => later(0.3 + j * 0.35, () => particles.burst(n.p.pos.x, n.p.pos.y + 2.2, n.p.pos.z, c, 18, 3.5, 1.0, 4)));
    earn(3);
    hud.setCoins(bank);
    audio.sfx("win");
    hud.showToast(`🎂 You wished ${n.def.name} a happy birthday! +3 "This is the day which the LORD hath made; we will rejoice and be glad in it." (Psalm 118:24)`);
  }

  /**
   * The kid stands a while with a villager (talking, or just being there): their pet trots over to
   * say hello, and the villager bends down to give it a pat. Once per villager per visit.
   */
  function updatePetVisit(dt: number): void {
    const k = players[0];
    if (!petVisit) {
      if (!pet.active || idleT < 2.5 || seek || copy || tag || (sniff && elapsed < sniff.until)) return;
      const n = npcs.nearest(k.pos);
      if (!n || n.fallen || n.away || n.def.scale || n.def.boat || petHello.has(n.def.name) || Math.abs(n.p.pos.y - k.pos.y) > 1) return;
      petHello.add(n.def.name);
      petVisit = { n, t: 0, patT: -1 };
      return;
    }
    const v = petVisit, n = v.n;
    v.t += dt;
    const gp = pet.group.position;
    if (v.patT < 0 && Math.hypot(gp.x - n.p.pos.x, gp.z - n.p.pos.z) < 1.1) {
      v.patT = v.t;
      n.p.reach(gp.clone().setY(gp.y + 0.45), "pat");
      petPatted.add(n.def.name);
      queueLetter(n.def.name, "pet");
      const pi = profile.pet;
      npcSay(n, `${PETS[pi] ?? "🐾"} Hello, ${PET_NAMES[pi] || "little one"}!`);
      later(1.7, () => npcSay(n, "😊 So sweet!"));
      pet.cheer();
      audio.sfx("pet");
    }
    // back to the kid after the pat (or if it never got there, or the kid's gone off)
    if ((v.patT >= 0 && v.t - v.patT > 2.8) || v.t > 7 || n.away || k.pos.distanceTo(n.p.pos) > 8) petVisit = null;
  }

  /**
   * A kid left standing still comes alive: after a few seconds they look about (at their pet, off into
   * the distance, up at the sky); after 12 s they turn round and give you a little wave; 40 s later a
   * little dance, and so on. Not while talking to someone close by, riding, or in a scene.
   */
  function updateIdle(dt: number): void {
    const k = players[0];
    const quiet = sm.is("playing") && !k.riding && !k.seated && k.onGround && Math.hypot(k.vel.x, k.vel.z) < 0.25
      && !storm.active && !beacon.active && seek?.phase !== "count" && !selfie && !photo.open;
    if (!quiet) {
      idleT = 0;
      idleNext = 12;
      idleCount = 0;
      idleTurn = null;
      return;
    }
    idleT += dt;
    // looking about, when there's nobody close to look at
    if (idleT > 4 && !k.lookTarget) {
      if (elapsed > idleGlance.until) {
        const r = Math.random();
        if (r < 0.35 && pet.active) idleGlance.at = pet.group.position.clone().setY(pet.group.position.y + 0.3);
        else if (r < 0.75) {
          const a = k.facing + (Math.random() - 0.5) * 2.2;
          idleGlance.at = new THREE.Vector3(k.pos.x + Math.sin(a) * 8, k.pos.y + 1 + Math.random() * 3, k.pos.z + Math.cos(a) * 8);
        } else idleGlance.at = null;
        idleGlance.until = elapsed + 1.5 + Math.random() * 2.5;
      }
      if (idleGlance.at) k.lookTarget = IDLE_V.copy(idleGlance.at);
    }
    // a little moment for whoever's playing: turn round, then a wave (or a dance)
    const company = !!npcs.nearest(k.pos) || [...remotes.values()].some((r) => r.level === levelIdx && r.p.pos.distanceToSquared(k.pos) < 16);
    if (idleT > idleNext && !company) {
      idleNext = idleT + 40;
      idleTurn = Math.atan2(camera.position.x - k.pos.x, camera.position.z - k.pos.z);
      const wave = idleCount++ % 2 === 0;
      later(0.55, () => {
        if (idleT <= 0) return;
        if (wave) k.reach(null, "wave");
        else k.dance();
      });
    }
    if (idleTurn !== null) {
      let d = idleTurn - k.facing;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      k.facing += d * Math.min(1, dt * 6);
      k.group.rotation.y = k.facing;
      if (Math.abs(d) < 0.03) idleTurn = null;
    }
  }

  /** Visiting a neighbour: they turn to each other and have a little chat (then it's home again). */
  function visitArrived(n: Npc): void {
    const pal = visiting.get(n);
    if (!pal) return;
    n.turnTo = Math.atan2(pal.p.pos.x - n.p.pos.x, pal.p.pos.z - n.p.pos.z);
    pal.turnTo = Math.atan2(n.p.pos.x - pal.p.pos.x, n.p.pos.z - pal.p.pos.z);
    const a = CHAT[Math.floor(Math.random() * CHAT.length)];
    let b = CHAT[Math.floor(Math.random() * CHAT.length)];
    if (b === a) b = "😄 Ha ha!";
    const bday = pal === birthday;
    npcSay(n, bday ? "🎉 Happy birthday!" : "👋 Hello, neighbour!");
    later(0.6, () => (bday ? pal.p.dance() : pal.p.reach(null, "wave")));
    later(1.6, () => npcSay(pal, bday ? "😄 Thank you! Come in, come in!" : "😄 Come in, come in!"));
    later(3.2, () => npcSay(n, a));
    later(4.8, () => npcSay(pal, b));
  }

  /** The kid's footsteps for the followers, people walking home, hugs and goodbyes. */
  function updateParade(dt: number): void {
    updateVillageLife(dt);
    for (const e of npcBubbles.values()) e.b.update(dt);
    // a friend waves hello the first time the kid comes near (twice a second is plenty to look)
    if ((greetT += dt) > 0.5 && sm.is("playing") && !storm.active && !beacon.active && !seek) {
      greetT = 0;
      const k = players[0].pos;
      const friends = storage.get<string[]>("friends", []);
      // a best friend who spots the kid (up to 17 m off) runs over to say hello, and comes along
      const best = storage.get<string[]>("bestFriends", []);
      const kid = players[0];
      if (best.length && !copy && !tag && !kid.riding && !kid.seated && kid.onGround && parade.followers < PARADE_MAX) {
        const pals = new Set(visiting.values());
        for (const n of npcs.items) {
          if (n.sad) continue;
          if (greeted.has(n.def.name) || n.fallen || n.away || pals.has(n) || !best.includes(n.def.name)) continue;
          if (n.p.pos.distanceToSquared(k) > 17 * 17 || Math.abs(n.p.pos.y - k.y) > 3) continue;
          greeted.add(n.def.name);
          const line = staysPut(n) ? null : lineOver(n.p.pos.clone(), k.clone(), groundOrNull, stepOk);
          if (!line) {
            // (busy at work, or no straight way over: a big wave instead)
            n.turnTo = Math.atan2(k.x - n.p.pos.x, k.z - n.p.pos.z);
            n.p.reach(null, "wave");
            npcSay(n, `💖 Hello, ${kidName()}!`);
            break;
          }
          parade.follow(n, line);
          n.away = parade.walkOf(n);
          if (bestGiftReady() && ![...bestRun].some((r) => r.p.holdingBouquet)) n.p.setBouquet(true);
          bestRun.add(n);
          npcSay(n, `💖 There you are, ${kidName()}!`);
          audio.sfx("buddy");
          break;
        }
      }
      for (const n of bestRun) {
        if (!n.away || n.away.mode !== "follow") { n.p.setBouquet(false); bestRun.delete(n); continue; }
        if (n.p.pos.distanceTo(k) > 2.8) continue;
        bestRun.delete(n);
        n.p.reach(null, "wave");
        const memory = rememberLine(n.def.name);
        if (memory) later(3.2, () => { if (!n.fallen) npcSay(n, memory); });
        const gift = n.p.holdingBouquet && bestGiftReady();
        n.p.setBouquet(false);
        if (gift) {
          // (handed over: the kid holds them now, to give to someone)
          storage.set("bestGiftDay", dayNumber());
          flowersHeld = true;
          players[0].setBouquet(true);
          audio.sfx("pop");
          hud.showDialog(n.def.name, `💖 I missed you, ${kidName()}! I picked these flowers for you. 💐 Give them to someone, to make their day!`);
        } else hud.showDialog(n.def.name, `💖 I missed you, ${kidName()}! I'm so glad you came back. Shall we play a game together?`);
      }
      if (friends.length) {
        for (const n of npcs.items) {
          if (greeted.has(n.def.name) || n.fallen || n.sad || n.p.pos.distanceToSquared(k) > 36 || !friends.includes(n.def.name)) continue;
          greeted.add(n.def.name);
          n.p.reach(null, "wave");
          if (n === birthday && birthdayArmed && !wishedToday(n.def.name)) {
            birthdayArmed = false;
            npcSay(n, `👋 Hi, ${kidName()}! 🎂 It's my birthday today!`);
            birthdayHint();
          } else npcSay(n, replyThanks(n.def.name) ?? timeHello());
          break;
        }
      }
    }
    // the birthday villager tells the kid as they come near (again after the kid has been away)
    if (birthday && greetT === 0) {
      const b = birthday, k = players[0].pos, d2 = b.p.pos.distanceToSquared(k);
      if (d2 > 15 * 15) birthdayArmed = true;
      else if (birthdayArmed && d2 < 36 && Math.abs(b.p.pos.y - k.y) < 3 && !b.fallen && !b.away && !copy && !tag && !seek && sm.is("playing")) {
        birthdayArmed = false;
        const thanks = wishedToday(b.def.name);
        if (!thanks || !birthdayThanked) {
          b.turnTo = Math.atan2(k.x - b.p.pos.x, k.z - b.p.pos.z);
          b.p.reach(null, "wave");
          npcSay(b, thanks ? "🎈 Thank you for my birthday wishes!" : "🎂 It's my birthday today!");
          if (thanks) birthdayThanked = true;
          else birthdayHint();
        }
      }
    }
    for (let i = queued.length - 1; i >= 0; i--) {
      if (elapsed < queued[i].at) continue;
      const f = queued[i].fn;
      queued.splice(i, 1);
      f();
    }
    if (!parade.walks.length) return;
    const k = players[0];
    if (parade.followers) {
      if (k.riding || k.seated) {
        // (they wait a while for a kid on a swing or a ride, but not for one who rides away)
        rideWait += dt;
        const w = parade.walks.find((x) => x.mode === "follow");
        if (rideWait > 25 || (w && w.pos.distanceTo(k.pos) > 16)) parade.allHome();
      } else {
        rideWait = 0;
        const sea = world.def.sea;
        if (k.onGround && (sea === undefined || k.pos.y > sea - 0.35)) parade.step(k.pos);
      }
      // (a kid who has swum, flown or been carried far away: they can't keep up, and turn back)
      if (parade.walks.some((w) => w.mode === "follow" && w.pos.distanceTo(k.pos) > 20)) parade.allHome();
    }
    parade.update(dt, placeBeside);
    // someone walking home, out of sight and well behind the kid, is simply put back
    paradeFrustum.setFromProjectionMatrix(paradeM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const w of [...parade.walks]) {
      if (w.mode === "home" && w.pos.distanceTo(k.pos) > 14 && !paradeFrustum.containsPoint(PARADE_V.copy(w.pos).setY(w.pos.y + 1))) parade.sendHome(w.who);
    }
    for (const e of parade.events) {
      if (e.e === "home") { e.who.away = undefined; visiting.delete(e.who); }
      else if (e.e === "visit") visitArrived(e.who);
      else if (e.e === "hug") helpArrived(e.who);
      else if (e.e === "bye") {
        npcSay(e.who, "👋 Bye!");
        e.who.p.reach(null, "wave");
      }
    }
    parade.events.length = 0;
  }

  // ── Hide and seek ─────────────────────────────────────────────────────
  /** Is the straight line from a to b blocked by a building, wall or hedge that's taller than the line there? */
  function sightBlocked(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const dx = b.x - a.x, dz = b.z - a.z;
    for (const s of world.solids) {
      let t0 = 0, t1 = 1;
      if (Math.abs(dx) < 1e-6) {
        if (a.x < s.minX || a.x > s.maxX) continue;
      } else {
        let u = (s.minX - a.x) / dx, v = (s.maxX - a.x) / dx;
        if (u > v) [u, v] = [v, u];
        t0 = Math.max(t0, u);
        t1 = Math.min(t1, v);
        if (t0 > t1) continue;
      }
      if (Math.abs(dz) < 1e-6) {
        if (a.z < s.minZ || a.z > s.maxZ) continue;
      } else {
        let u = (s.minZ - a.z) / dz, v = (s.maxZ - a.z) / dz;
        if (u > v) [u, v] = [v, u];
        t0 = Math.max(t0, u);
        t1 = Math.min(t1, v);
        if (t0 > t1) continue;
      }
      const y = a.y + (b.y - a.y) * ((t0 + t1) / 2);
      if (y < s.topY && (s.minY === undefined || y > s.minY)) return true;
    }
    return false;
  }

  /** Out of the kid's sight and the camera's: head and knees both behind something. */
  function outOfSight(v: THREE.Vector3): boolean {
    const k = players[0].pos;
    SEEK_EYE.set(k.x, k.y + 1.4, k.z);
    for (const h of [1.5, 0.6]) {
      SEEK_V.set(v.x, v.y + h, v.z);
      if (!sightBlocked(SEEK_EYE, SEEK_V) || !sightBlocked(camera.position, SEEK_V)) return false;
    }
    return true;
  }

  /** Places to hide round the kid: just behind a wall, hedge or building, out of sight, a few metres apart. */
  function hidingSpots(n: number): THREE.Vector3[] {
    const k = players[0].pos, sea = world.def.sea;
    const out: THREE.Vector3[] = [];
    const boxes = world.solids.filter((s) => {
      const d = Math.hypot((s.minX + s.maxX) / 2 - k.x, (s.minZ + s.maxZ) / 2 - k.z);
      return d > 6 && d < 30 && s.topY > k.y + 1.9 && (s.minY === undefined || s.minY < k.y + 0.3);
    });
    for (let i = boxes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [boxes[i], boxes[j]] = [boxes[j], boxes[i]];
    }
    for (const s of boxes) {
      if (out.length >= n) break;
      const cx = (s.minX + s.maxX) / 2, cz = (s.minZ + s.maxZ) / 2;
      const al = Math.hypot(cx - k.x, cz - k.z), ux = (cx - k.x) / al, uz = (cz - k.z) / al;
      // straight behind it as the kid sees it, or a little round to either side
      for (const a of [0, 0.4, -0.4, 0.8, -0.8]) {
        const rx = ux * Math.cos(a) - uz * Math.sin(a), rz = ux * Math.sin(a) + uz * Math.cos(a);
        const ex = rx > 1e-6 ? (s.maxX - cx) / rx : rx < -1e-6 ? (s.minX - cx) / rx : Infinity;
        const ez = rz > 1e-6 ? (s.maxZ - cz) / rz : rz < -1e-6 ? (s.minZ - cz) / rz : Infinity;
        const e = Math.min(ex, ez) + 0.7;
        const x = cx + rx * e, z = cz + rz * e;
        const g = world.groundAt(x, z, k.y + 3);
        if (!g || Math.abs(g.y - k.y) > 3 || (sea !== undefined && g.y < sea + 0.1)) continue;
        const v = new THREE.Vector3(x, g.y, z);
        if (world.isInside(v) || out.some((o) => o.distanceTo(v) < 4) || npcs.items.some((o) => o.p.pos.distanceTo(v) < 1.5)) continue;
        const t = SEEK_V.set(v.x, v.y + 0.1, v.z);
        world.resolveSolids(t, 0.35);
        if (Math.hypot(t.x - v.x, t.z - v.z) > 0.01 || !outOfSight(v)) continue;
        out.push(v);
        break;
      }
    }
    return out;
  }

  /** 🙈 Hide and seek: the kid shuts their eyes and counts, and the villagers following go and hide. */
  function startSeek(): void {
    const fol = parade.following;
    const spots = hidingSpots(fol.length);
    if (spots.length < 1) {
      hud.showToast("🙈 There's nowhere to hide here! Try somewhere with walls, hedges or houses.");
      return;
    }
    seek = { phase: "count", t: 0, hiders: fol.slice(0, spots.length).map((n, i) => ({ n, spot: spots[i], found: false, seen: 0 })), hint: 0, placed: false, sniffAt: -99 };
    lastGame = "seek";
    for (const h of seek.hiders) npcSay(h.n, "🙈 OK!");
    audio.sfx("ui");
    hud.showSeek("🙈 1", "Eyes shut! No peeking!");
  }

  // ── each villager's favourite thing (always the same: chosen from their name), told to a friend ──
  const FAVOURITES = [
    "🦋 butterflies", "🍎 crunchy apples", "🎵 singing songs", "⭐ looking at the stars", "🍰 baking cakes", "🌻 sunflowers",
    "🐟 fishing by the water", "📚 bedtime stories", "🎨 painting pictures", "🚲 riding my bike", "☔ splashing in puddles", "⚽ playing football",
    "🐢 turtles", "🍓 strawberries", "🪁 flying kites", "🐝 busy bees", "🌈 rainbows", "🧁 cupcakes",
    "🎶 whistling tunes", "🌊 the sound of the sea", "🐦 birdsong in the morning", "🌼 picking daisies", "🍪 cookies and milk", "🏰 building sandcastles",
  ];
  const favouriteOf = (name: string): string => {
    let h = 7;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return FAVOURITES[h % FAVOURITES.length];
  };
  /** The friends who have told the kid their favourite thing. */
  const favKnown = (): string[] => {
    const v = storage.get<string[]>("favKnown", []);
    return Array.isArray(v) ? v : [];
  };
  /** Where each friend lives (the world the kid knows them from). */
  const friendHomes = (): Record<string, string> => {
    const v = storage.get<Record<string, string>>("friendHome", {});
    return v && typeof v === "object" ? v : {};
  };
  function noteHome(name: string): void {
    const h = friendHomes();
    if (h[name] === world.def.name) return;
    h[name] = world.def.name;
    storage.set("friendHome", h);
  }

  // ── Best friends ──
  type FriendGame = "seek" | "tag" | "copy";
  const GAME_NAMES: Record<FriendGame, string> = { seek: "hide and seek", tag: "Catch me", copy: "Copy me" };
  /** The last game each villager played with the kid, and on which day. */
  const friendMemory = (): Record<string, { game: FriendGame; day: number }> => {
    const v = storage.get<Record<string, { game: FriendGame; day: number }>>("friendMemory", {});
    return v && typeof v === "object" ? v : {};
  };
  /** A best friend remembers your last game together (from another day). */
  function rememberLine(name: string): string | null {
    const m = friendMemory()[name];
    if (!m || !GAME_NAMES[m.game]) return null;
    const ago = dayNumber() - m.day;
    if (ago < 1) return null;
    return `😄 Remember our game of ${GAME_NAMES[m.game]}${ago === 1 ? " yesterday" : ""}? That was so much fun!`;
  }
  /**
   * A friends' game played to the end with these villagers: each one counts it, and three games
   * together makes a 💖 best friend (a friend first, if they weren't already).
   */
  function playedWith(who: Npc[], game: FriendGame): void {
    // each one remembers the game (a best friend talks about it next time)
    const mem = friendMemory();
    for (const n of who) mem[n.def.name] = { game, day: dayNumber() };
    storage.set("friendMemory", Object.fromEntries(Object.entries(mem).sort((x, y) => y[1].day - x[1].day).slice(0, 300)));
    const plays = storage.get<Record<string, number>>("friendPlays", {});
    const best = new Set(storage.get<string[]>("bestFriends", []));
    const friends = new Set(storage.get<string[]>("friends", []));
    const fresh: Npc[] = [];
    for (const n of who) {
      const name = n.def.name;
      plays[name] = Math.min(999, (plays[name] ?? 0) + 1);
      if (plays[name] >= 3 && !best.has(name)) {
        best.add(name);
        friends.add(name);
        npcs.markFriend(name, true);
        fresh.push(n);
        queueLetter(name, "best");
      }
    }
    // (kept small: the most-played 300)
    storage.set("friendPlays", Object.fromEntries(Object.entries(plays).sort((a, b) => b[1] - a[1]).slice(0, 300)));
    storage.set("bestFriends", [...best].slice(-300));
    storage.set("friends", [...friends].slice(-400));
    if (!fresh.length) return;
    // (after the game's own cheer has had its moment)
    later(2.4, () => {
      for (const n of fresh) {
        n.p.dance();
        npcSay(n, "💖 Best friends!");
        particles.burst(n.p.pos.x, n.p.pos.y + 2.2, n.p.pos.z, 0xc084fc, 18, 3, 1, 4);
      }
      audio.sfx("win");
      earn(5);
      hud.setCoins(bank);
      const names = fresh.map((n) => n.def.name);
      const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
      hud.showToast(`💖 You and ${list} are best friends now! +5 "There is a friend that sticketh closer than a brother." (Proverbs 18:24)`);
    });
  }

  // ── Catch me! ──
  /** Somewhere to run to, away from the kid (but not too far from where the game began), or null. */
  function fleeLine(from: THREE.Vector3, kid: THREE.Vector3, centre: THREE.Vector3): THREE.Vector3[] | null {
    const base = Math.atan2(from.x - kid.x, from.z - kid.z);
    for (const da of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.2, -2.2, 3]) {
      const a = base + da + (Math.random() - 0.5) * 0.4;
      const dist = 6 + Math.random() * 4;
      const to = new THREE.Vector3(from.x + Math.sin(a) * dist, from.y, from.z + Math.cos(a) * dist);
      if (Math.hypot(to.x - centre.x, to.z - centre.z) > TAG_RANGE) continue;
      const line = lineOver(from.clone(), to, groundOrNull, stepOk);
      if (line && line.length > 6 && !world.isInside(line[line.length - 1])) return line;
    }
    return null;
  }

  function startTag(): void {
    const fol = parade.following.slice(0, 3);
    if (!fol.length) return;
    hud.hintButton(null);
    const k = players[0];
    lastGame = "tag";
    tag = { t: 0, centre: k.pos.clone(), runners: fol.map((n) => ({ n, caught: false, chased: 0, puff: false, re: 0, call: 3 })) };
    fol.forEach((n, i) => {
      npcSay(n, i ? "😆 Catch me too!" : "😆 Catch me!");
      const w = parade.walkOf(n);
      const line = w && fleeLine(w.pos, k.pos, tag!.centre);
      if (line) parade.flee(n, line, FLEE);
    });
    audio.sfx("giggle");
    hud.showToast(`😆 Catch me! ${fol.length > 1 ? "Your friends are" : `${fol[0].def.name} is`} running away: run after them and touch ${fol.length > 1 ? "each one" : "them"}!`);
  }

  function caughtRunner(r: { n: Npc; caught: boolean }): void {
    if (!tag) return;
    const k = players[0], w = parade.walkOf(r.n);
    r.caught = true;
    const i = tag.runners.indexOf(r as (typeof tag.runners)[number]);
    npcSay(r.n, ["😆 You got me!", "😄 Caught!", "😅 You're too fast!"][i % 3]);
    r.n.p.dance();
    audio.sfx("buddy");
    particles.burst(r.n.p.pos.x, r.n.p.pos.y + 1.7, r.n.p.pos.z, 0xffd93d, 14, 2.5, 0.8, 4);
    if (w) parade.rejoin(r.n, lineOver(w.pos.clone(), k.pos.clone(), groundOrNull, stepOk) ?? straight(w.pos.clone(), k.pos.clone()));
    const left = tag.runners.filter((x) => !x.caught).length;
    if (left) {
      hud.showToast(`😆 You caught ${r.n.def.name}! ${left} more to catch.`);
      return;
    }
    const caughtAll = tag.runners.map((x) => x.n);
    tag = null;
    earn(3);
    hud.setCoins(bank);
    audio.sfx("win");
    particles.burst(k.pos.x, k.pos.y + 2, k.pos.z, 0xffd93d, 26, 4, 1.1, 5);
    storage.set("tagGames", storage.get("tagGames", 0) + 1);
    playedWith(caughtAll, "tag");
    hud.showToast(`😆 You caught everyone! +3 "So run, that ye may obtain." (1 Corinthians 9:24)`);
  }

  /** Catch me! is over before everyone was caught: they all come back and follow again. */
  function endTag(why: "time" | null): void {
    if (!tag) return;
    const k = players[0], caught = tag.runners.filter((r) => r.caught).length, all = tag.runners.length;
    for (const r of tag.runners) {
      const w = parade.walkOf(r.n);
      if (!r.caught && w) parade.rejoin(r.n, lineOver(w.pos.clone(), k.pos.clone(), groundOrNull, stepOk) ?? straight(w.pos.clone(), k.pos.clone()));
    }
    tag = null;
    if (why === "time") {
      audio.sfx("buddy");
      hud.showToast(`😅 Phew! You caught ${caught} of ${all}. Well run! Play again any time.`);
    }
  }

  function updateTag(dt: number): void {
    if (!tag) return;
    const k = players[0];
    tag.t += dt;
    if (k.riding || storm.active || beacon.active || seek || copy || k.pos.distanceTo(tag.centre) > TAG_RANGE + 12) { endTag(null); return; }
    for (const r of tag.runners) {
      if (r.caught) continue;
      const w = parade.walkOf(r.n);
      if (!w) { r.caught = true; continue; } // (gone home some other way)
      r.re -= dt;
      r.call -= dt;
      const d = Math.hypot(w.pos.x - k.pos.x, w.pos.z - k.pos.z);
      // tag! (after a moment to get going)
      if (tag.t > TAG_GRACE && d < 1.4 && Math.abs(w.pos.y - k.pos.y) < 1.3) { caughtRunner(r); continue; }
      // being chased a while tires them out (and they're easier to catch)
      if (d < 6) r.chased += dt;
      const tired = r.chased > 5;
      if (tired && !r.puff) {
        r.puff = true;
        npcSay(r.n, "😮‍💨 Puff, puff!");
      }
      // off again when the kid comes close, or once they've got where they were going and the kid's near
      const end = w.path[w.path.length - 1];
      const idle = w.mode !== "flee" || w.at >= w.path.length - 1.01;
      const endNearKid = Math.hypot(end.x - k.pos.x, end.z - k.pos.z) < 4.5;
      if (r.re <= 0 && ((d < 5.5 && (idle || endNearKid)) || (idle && d < 9) || w.mode !== "flee")) {
        r.re = 0.5;
        const line = fleeLine(w.pos, k.pos, tag.centre);
        if (line) parade.flee(r.n, line, tired ? FLEE_TIRED : FLEE);
      } else if (idle && d > 9 && r.call <= 0) {
        // standing still, too far away: give the kid a wave
        r.call = 5;
        r.n.p.reach(null, "wave");
        npcSay(r.n, "😆 Over here!");
      }
    }
    // (everyone gone some other way, none left to chase: it's simply over)
    if (tag && tag.runners.every((r) => r.caught)) tag = null;
    else if (tag && tag.t > TAG_LEN) endTag("time");
  }

  // ── Copy me! ──
  function startCopy(): void {
    const fol = parade.following;
    if (!fol.length) return;
    hud.hintButton(null);
    lastGame = "copy";
    copy = { leaders: fol.slice(0, 3), round: -1, move: null, phase: "intro", t: 0, got: 0, miss: 0, again: false, last: null, note: "" };
    npcSay(fol[0], "🙌 Copy me!");
    audio.sfx("ui");
    const keys = onTouch() ? "tap 👋 ⭐ 🎉 💃 or JUMP" : "1 👋 · 2 ⭐ · 5 🎉 · 7 💃 · Space jumps";
    hud.showToast(`🙌 Copy me! Watch ${fol.length > 1 ? "your friends" : fol[0].def.name} and do the same move: ${keys}`);
  }

  /** The leader this round. */
  function copyLeader(): Npc | undefined {
    return copy ? copy.leaders[Math.max(0, copy.round) % copy.leaders.length] : undefined;
  }

  /** A friend does the move: a wave, a dance, or a happy hop with a star or a cheer. */
  function doCopyMove(n: Npc, m: CopyMove, again: boolean): void {
    const mv = COPY_MOVES.find((x) => x.m === m)!;
    if (m === "wave") n.p.reach(null, "wave");
    else if (m === "dance") n.p.dance();
    else n.hop = HOP_TIME;
    npcSay(n, again ? `👀 Like this! ${mv.say}` : mv.say);
    audio.sfx(m === "jump" ? "jump" : "ui");
  }

  function nextCopyRound(): void {
    if (!copy) return;
    copy.round++;
    hud.hintButton(null);
    if (copy.round >= COPY_ROUNDS) { finishCopy(); return; }
    const last = copy.last;
    const opts = COPY_MOVES.filter((x) => x.m !== last);
    const mv = opts[Math.floor(Math.random() * opts.length)];
    copy.move = mv.m;
    copy.last = mv.m;
    copy.phase = "show";
    copy.t = 0;
    copy.again = false;
    doCopyMove(copyLeader()!, mv.m, false);
  }

  /** The kid did a move (a sticker, a dance or a jump): is it the one to copy? */
  function copyDid(m: CopyMove): void {
    if (!copy || !copy.move || copy.phase === "intro" || copy.phase === "cheer") return;
    const lead = copyLeader()!, k = players[0];
    if (m === copy.move) {
      copy.got++;
      copy.phase = "cheer";
      copy.t = 0;
      copy.note = "yes";
      hud.hintButton(null);
      npcSay(lead, ["😄 Yes!", "🙌 Great!", "⭐ Super!", "😆 Just like me!", "👏 Well done!", "🎉 You got it!"][copy.round % 6]);
      audio.sfx("buddy");
      particles.burst(k.pos.x, k.pos.y + 1.9, k.pos.z, 0xffd93d, 10, 2, 0.6, 4);
    } else {
      copy.miss++;
      copy.note = "try";
      npcSay(lead, "🙂 Try again!");
      hud.hintButton(COPY_MOVES.find((x) => x.m === copy!.move)!.btn);
    }
  }

  function finishCopy(): void {
    if (!copy) return;
    const k = players[0], got = copy.got, who = copy.leaders;
    copy = null;
    hud.hintButton(null);
    storage.set("copyGames", storage.get("copyGames", 0) + 1);
    playedWith(who, "copy");
    for (const n of who) later(0.2 + Math.random() * 0.3, () => n.p.dance());
    if (got >= 4) {
      earn(3);
      hud.setCoins(bank);
      audio.sfx("win");
      particles.burst(k.pos.x, k.pos.y + 2, k.pos.z, 0xffd93d, 24, 4, 1.1, 5);
      hud.showToast(`🙌 You copied ${got} of ${COPY_ROUNDS} moves! +3 "Be ye therefore followers of God, as dear children." (Ephesians 5:1)`);
    } else {
      audio.sfx("buddy");
      hud.showToast(`🙌 You copied ${got} of ${COPY_ROUNDS} moves! Well done! Play again any time.`);
    }
  }

  function updateCopy(dt: number): void {
    if (!copy) return;
    const fol = new Set(parade.following);
    copy.leaders = copy.leaders.filter((n) => fol.has(n));
    const k = players[0];
    if (!copy.leaders.length || k.riding || storm.active || beacon.active || seek || tag) {
      copy = null;
      hud.hintButton(null);
      return;
    }
    copy.t += dt;
    if (copy.phase === "intro" && copy.t > 1.5) nextCopyRound();
    else if (copy.phase === "show" && copy.t > 0.9) { copy.phase = "wait"; copy.t = 0; }
    else if (copy.phase === "wait") {
      // a little while and the button to press starts to glow; a while more and they show it again
      if (copy.t > 2.6) hud.hintButton(COPY_MOVES.find((x) => x.m === copy!.move)!.btn);
      if (copy.t > 7) {
        if (!copy.again) { copy.again = true; copy.t = 0; doCopyMove(copyLeader()!, copy.move!, true); }
        else { npcSay(copyLeader()!, "🙂 Next one!"); nextCopyRound(); }
      }
    } else if (copy.phase === "cheer" && copy.t > 1.1) nextCopyRound();
  }

  function foundHider(h: { n: Npc; spot: THREE.Vector3; found: boolean }): void {
    if (!seek) return;
    h.found = true;
    const k = players[0];
    h.n.p.dance();
    npcSay(h.n, ["😄 You found me!", "😆 Found me!", "🙈 Oh no, found!"][seek.hiders.indexOf(h as (typeof seek.hiders)[number]) % 3]);
    audio.sfx("buddy");
    particles.burst(h.spot.x, h.spot.y + 1.6, h.spot.z, 0xffd93d, 14, 2.5, 0.8, 4);
    // out they come, and follow again
    parade.rejoin(h.n, lineOver(h.spot.clone(), k.pos.clone(), groundOrNull, stepOk) ?? straight(h.spot.clone(), k.pos.clone()));
    const left = seek.hiders.filter((x) => !x.found).length;
    if (left) {
      hud.showToast(`🙈 You found ${h.n.def.name}! ${left} more to find.`);
      return;
    }
    // everyone found
    const foundAll = seek.hiders.map((x) => x.n);
    seek = null;
    sniff = null;
    earn(5);
    hud.setCoins(bank);
    audio.sfx("win");
    particles.burst(k.pos.x, k.pos.y + 2, k.pos.z, 0xffd93d, 30, 4, 1.1, 5);
    const won = storage.get("hideSeek", 0) + 1;
    storage.set("hideSeek", won);
    playedWith(foundAll, "seek");
    hud.showToast(`🙈 You found everyone! +5 "Seek, and ye shall find." (Matthew 7:7)${won > 1 ? ` · ${won} games won` : ""}`);
  }

  /** The game's over before everyone was found: the rest come out and go home. */
  function endSeek(why: string | null): void {
    sniff = null;
    if (!seek) return;
    hud.showSeek(null);
    for (const h of seek.hiders) if (!h.found) {
      parade.giveUp(h.n);
      npcSay(h.n, "👋 Here I am!");
    }
    if (why) hud.showToast(why);
    seek = null;
  }

  function updateSeek(dt: number): void {
    if (!seek) return;
    seek.t += dt;
    const k = players[0];
    if (seek.phase === "count") {
      // (they slip away once the eyes are shut)
      if (seek.t > 0.45 && !seek.placed) {
        seek.placed = true;
        for (const h of seek.hiders) parade.hide(h.n, h.spot);
      }
      hud.showSeek(`🙈 ${Math.min(10, 1 + Math.floor((seek.t / SEEK_COUNT) * 10))}`, "Eyes shut! No peeking!");
      if (seek.t >= SEEK_COUNT) {
        seek.phase = "seek";
        seek.t = 0;
        hud.showSeek(null);
        audio.sfx("checkpoint");
        const n = seek.hiders.length;
        hud.showToast(`🙈 Ready or not, here I come! Find ${n === 1 ? "your friend" : `all ${n} of your friends`}. Look behind walls, hedges and houses!`);
      }
      return;
    }
    // looking: someone is found when the kid gets close, or sees them on screen for a moment
    paradeFrustum.setFromProjectionMatrix(paradeM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    SEEK_EYE.set(k.pos.x, k.pos.y + 1.4, k.pos.z);
    let near = Infinity;
    for (const h of seek.hiders) {
      if (h.found) continue;
      const d = h.spot.distanceTo(k.pos);
      near = Math.min(near, d);
      SEEK_V.set(h.spot.x, h.spot.y + 1.3, h.spot.z);
      const seen = d < 2.6 || (d < 12 && paradeFrustum.containsPoint(SEEK_V) && !sightBlocked(camera.position, SEEK_V) && !sightBlocked(SEEK_EYE, SEEK_V));
      h.seen = seen ? h.seen + dt : 0;
      if (h.seen > 0.35) {
        foundHider(h);
        if (!seek) return;
      }
    }
    // a giggle now and then to help (the bubble shows through walls)
    if (seek.t > 25 && elapsed - seek.hint > 9) {
      seek.hint = elapsed;
      for (const h of seek.hiders) if (!h.found) npcSay(h.n, "👀 Hee hee!");
      audio.sfx("giggle");
    }
    // and a little later the kid's pet sniffs one out (it runs there; follow it!)
    if (pet.active && seek.t > 35 && elapsed - seek.sniffAt > 16) {
      seek.sniffAt = elapsed;
      const h = seek.hiders.filter((x) => !x.found).sort((a, b) => a.spot.distanceToSquared(k.pos) - b.spot.distanceToSquared(k.pos))[0];
      if (h) {
        sniff = { x: h.spot.x, z: h.spot.z, until: elapsed + 9, found: false };
        audio.sfx("pet");
        if (!paradeTold.has("sniff")) {
          paradeTold.add("sniff");
          hud.showToast("🐾 Sniff, sniff… your pet has found someone! Follow them!");
        }
      }
    }
    if (seek.t > SEEK_LEN) endSeek("🙈 Time to come out! Hide and seek is over.");
    else if (near > 45 || k.riding) endSeek(null);
  }

  /** Everyone back in their places at once (a new world, the lighthouse game). */
  function paradeHome(): void {
    if (seek) hud.showSeek(null);
    seek = null;
    sniff = null;
    copy = null;
    tag = null;
    hud.hintButton(null);
    newsSaid.clear();
    praiseSaid.clear();
    visiting.clear();
    visitedAt.clear();
    bestRun.clear();
    petVisit = null;
    petHello.clear();
    petPatted.clear();
    forceVisit = false;
    parade.clear();
    for (const e of parade.events) e.who.away = undefined;
    parade.events.length = 0;
    for (const e of npcBubbles.values()) e.b.clear();
    npcBubbles.clear();
    queued.length = 0;
    rideWait = 0;
  }

  /** Something a villager has heard about what the kid's done (once each per visit), or null. */
  function kidNews(name: string): string | null {
    if (newsSaid.has(name)) return null;
    const n = (key: string) => Math.max(0, Math.floor(storage.get<number>(key, 0)) || 0);
    const s = (x: number) => (x === 1 ? "" : "s");
    const rb = n("rainbows"), sp = n("splashes"), hs = n("hideSeek"), bt = n("beaconTotal");
    const fr = storage.get<string[]>("friends", []).length;
    const news: string[] = [];
    if (rb) news.push(`I heard you've found ${rb} rainbow${s(rb)}! God always keeps His promises. 🌈`);
    if (sp >= 5) news.push(`Was that you splashing in all those puddles? ${sp} big splashes! 💦`);
    if (hs) news.push(hs > 1 ? `You've won hide and seek ${hs} times! Nobody can hide from you! 🙈` : "I heard you found everyone at hide and seek! You're a great seeker! 🙈");
    if (bt) news.push(`The sailors say you guided ${bt} boat${s(bt)} home with the Lighthouse light! ⛵`);
    if (fr >= 3) news.push(`Everyone's talking about you: ${fr} friends! You're so kind. ❤️`);
    if (jobsDone >= 3) news.push(`${jobsDone} jobs done! You're such a good helper. 🧰`);
    if (!news.length) return null;
    newsSaid.add(name);
    return news[Math.max(0, npcs.items.findIndex((x) => x.def.name === name)) % news.length];
  }

  /**
   * A kind word about the kid's pet or hat (once a visit, after any news): friends always notice,
   * and about one villager in three; or null.
   */
  function kidPraise(name: string): string | null {
    if (praiseSaid.has(name)) return null;
    const i = Math.max(0, npcs.items.findIndex((x) => x.def.name === name));
    if (i % 3 !== 0 && !storage.get<string[]>("friends", []).includes(name)) return null;
    const lines: string[] = [];
    const pi = profile.pet, hi = profile.hat;
    if (pi > 0 && PET_NAMES[pi] && pet.active) lines.push(i % 2 ? `Is that your ${PET_NAMES[pi]}? ${PETS[pi]} How sweet! God made every creature.` : `What a lovely ${PET_NAMES[pi]}! ${PETS[pi]} I can see they love you.`);
    if (HAT_NAMES[hi]) lines.push(i % 2 ? `What a splendid ${HAT_NAMES[hi]}! ${HATS[hi]}` : `I love your ${HAT_NAMES[hi]}! ${HATS[hi]} You look wonderful.`);
    if (!lines.length) return null;
    praiseSaid.add(name);
    return lines[Math.floor(i / 3) % lines.length];
  }

  /** What a villager says about the weather just now (once each, each time it changes), or null. */
  function weatherLine(name: string): string | null {
    const i = Math.max(0, npcs.items.findIndex((n) => n.def.name === name));
    let phase: string, lines: string[];
    if (rainbow.out && !rainbow.found) {
      phase = "rainbow";
      lines = [
        "Look, a rainbow! 🌈 They say there's a treasure where it touches the ground. Run and see!",
        "A rainbow! God put it in the sky as a promise. Can you find where it touches the ground?",
        "Ooh, all seven colours! Red, orange, yellow, green, blue, indigo, violet. 🌈",
      ];
    } else if (showerT >= 0) {
      phase = "rain";
      lines = [
        "Lovely rain! ☔ The flowers and the frogs are so happy.",
        "\"Who giveth rain upon the earth, and sendeth waters upon the fields.\" (Job 5:10) ☔",
        "Splish splash! Have you jumped in a puddle yet? 💦",
        "I love the sound of rain on my umbrella. Pitter, patter, pitter, patter!",
      ];
    } else if (puddles.count) {
      phase = "puddles";
      lines = ["Have you jumped in a puddle yet? SPLASH! 💦", "Everything smells so fresh after the rain!"];
    } else if (cloudK > 0) {
      phase = "clouds";
      lines = [
        "Look at those clouds! I think it's going to rain soon. ☁️",
        "My knees say rain is coming! They're never wrong.",
        "Can you smell that? Rain's on the way! Better find an umbrella. ☂️",
      ];
    } else return null;
    const key = `${showerNo}:${phase}`;
    if (weatherSaid.get(name) === key) return null;
    weatherSaid.set(name, key);
    return lines[(i + showerNo) % lines.length];
  }

  /** A dozen spots for puddles round the kid: open, flat ground, not in the water, a little apart. */
  function puddleSpots(): THREE.Vector3[] {
    const k = players[0].pos, sea = world.def.sea;
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < 160 && out.length < 12; i++) {
      const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 22;
      const x = k.x + Math.cos(a) * r, z = k.z + Math.sin(a) * r;
      const g = world.groundAt(x, z, k.y + 3);
      if (!g || (sea !== undefined && g.y < sea + 0.25) || Math.abs(g.y - k.y) > 3) continue;
      const v = new THREE.Vector3(x, g.y, z);
      if (world.isInside(v) || !standable(v) || out.some((o) => o.distanceTo(v) < 3)) continue;
      out.push(v);
    }
    return out;
  }

  /** Into a puddle with a jump: a big splash (a little cheer every so often), or a little one running through. */
  function splash(p: Player, i: number, big: boolean): void {
    const at = p.pos;
    if (big) {
      particles.burst(at.x, at.y + 0.1, at.z, 0xcfe9ff, 26, 4.2, 0.7, 4);
      particles.burst(at.x, at.y + 0.1, at.z, 0xffffff, 10, 3, 0.5, 5);
      puddles.ripple(i, at.x, at.z, 1.6, 0.9);
      puddles.ripple(i, at.x, at.z, 0.9, 0.65);
      audio.sfx("splash");
      audio.sfx("plop");
      if (p !== players[0]) return;
      const n = storage.get("splashes", 0) + 1;
      storage.set("splashes", n);
      if (n === 1) hud.showToast("💦 SPLASH! Jumping in puddles is the best!");
      else if (n === 10 || n === 25 || n === 50 || n === 100) {
        earn(5);
        hud.setCoins(bank);
        hud.showToast(`💦 ${n} big splashes! ${n >= 50 ? "You're the puddle champion!" : "Splish, splash!"} +5`);
      }
    } else {
      particles.burst(at.x, at.y + 0.05, at.z, 0xdff6ff, 4, 1.6, 0.4, 3);
      puddles.ripple(i, at.x, at.z, 0.6, 0.5, 0.5);
      audio.sfx("splash");
    }
  }

  /** Where the rainbow can touch the ground: open land ahead of the camera, 16–32 m from the kid. */
  function rainbowFoot(): THREE.Vector3 | null {
    const k = players[0].pos, sea = world.def.sea;
    const ahead = Math.atan2(camTarget.x - camera.position.x, camTarget.z - camera.position.z);
    const v = new THREE.Vector3();
    for (let i = 0; i < 120; i++) {
      const a = ahead + (Math.random() - 0.5) * (i < 60 ? 1.4 : 3.6);
      const r = 16 + Math.random() * 16;
      const x = k.x + Math.sin(a) * r, z = k.z + Math.cos(a) * r;
      const g = world.groundAt(x, z, k.y + 5);
      if (!g) continue;
      if (sea !== undefined && g.y < sea + 0.25) continue; // (not in the water)
      if (Math.abs(g.y - k.y) > 6) continue; // (not up on a roof, or down a cliff)
      v.set(x, g.y, z);
      if (world.isInside(v) || !standable(v)) continue;
      return v;
    }
    return null;
  }

  function showRainbow(): void {
    rainbowAt = -1;
    const foot = rainbowFoot();
    if (!foot) return;
    // the arc stands across the line from the kid, so it faces them, and reaches away to one side
    const k = players[0].pos;
    const to = new THREE.Vector3(foot.x - k.x, 0, foot.z - k.z).normalize();
    const side = new THREE.Vector3(-to.z, 0, to.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
    rainbow.show(foot, side);
    rainbowEnd = elapsed + RAINBOW_LIFE;
    // a kid on foot glances up at it for a moment (the controls don't change)
    if (!players[0].riding) {
      glanceT = 0;
      rainbow.lookPoint(glanceAt);
    }
    audio.sfx("unlock");
    hud.showToast("🌈 A rainbow! Can you run to where it touches the ground?");
  }

  function foundRainbow(): void {
    const f = rainbow.foot;
    audio.sfx("chest");
    [0xff4b4b, 0xff9a3d, 0xffe14d, 0x55c76a, 0x3fa9f5, 0x9a5cf0].forEach((c, i) => particles.burst(f.x, f.y + 0.6, f.z, c, 10, 3 + i * 0.3, 1, 3));
    earn(12);
    hud.setCoins(bank);
    cheerNear(players[0].pos, 14);
    const n = storage.get("rainbows", 0) + 1;
    storage.set("rainbows", n);
    const noah = world.def.name === "Noah's Ark" ? " God's promise to Noah, and to you!" : "";
    hud.showToast(`🌈 You found the end of the rainbow! +12 coins${n > 1 ? ` · That's ${n} rainbows!` : ""}${noah} ${RAINBOW_VERSE}`);
    rainbowEnd = elapsed + 7;
  }

  function updateShowers(dt: number): void {
    if (showerAt >= 0 && elapsed >= showerAt && showerOk()) startShower();
    if (showerT >= 0) {
      showerT += dt;
      if (showerT >= SHOWER_LEN) endShower();
    }
    const raining = showerT >= 0;
    // clouds gather in the half minute before it rains (a little grey), then it greys over and clears again
    const gathering = showerAt >= 0 && showerAt - elapsed < 25 && !raining && clearT <= 0 && sm.is("playing")
      && !beacon.active && !storm.active && !stormPending;
    if (gathering) {
      cloudK = 0.25 * THREE.MathUtils.clamp(1 - (showerAt - elapsed) / 25, 0, 1);
      skyMood(SHOWERY, cloudK);
    } else if (cloudK > 0 && !raining && clearT <= 0 && !beacon.active && !storm.active) {
      cloudK = 0;
      skyMood(null);
    }
    if (raining) skyMood(SHOWERY, rainK0 + (1 - rainK0) * Math.min(1, showerT / SKY_IN));
    else if (clearT > 0) {
      clearT = Math.max(0, clearT - dt);
      if (clearT > 0) skyMood(SHOWERY, clearT / SKY_OUT);
      else skyMood(null);
    }
    // the rain itself: thickening, thinning out, and never indoors
    const amt = raining ? Math.min(1, showerT / 2.5) : Math.max(0, (clearT / SKY_OUT - 0.6) / 0.4);
    showerRain.mesh.material.opacity = 0.5 * amt;
    showerRain.mesh.visible = amt > 0.01 && !world.isInside(players[0].pos) && camera.position.y > (world.def.sea ?? -1e9);
    if (showerRain.mesh.visible) showerRain.update(dt, camera.position, flatRight());
    // the kid gets an umbrella too (put away to ride or sit on anything)
    players.forEach((p, k) => {
      const want = raining && !p.riding && !p.seated;
      if (p.underUmbrella !== want) p.setUmbrella(want, k === 0 ? 0xffd93d : 0x7ad0ff);
    });
    // the villagers' umbrellas
    for (const [p, u] of umbrellaAt) {
      if (elapsed < u.at) continue;
      umbrellaAt.delete(p);
      const n = npcs.items.find((x) => x.p === p);
      if (!n || (u.up && !raining)) continue;
      umbrella(n, u.up);
      if (u.up && p.pos.distanceTo(players[0].pos) < 9) audio.sfx("pop");
    }
    // the puddles: filling, drying up, and splashing
    if (puddles.count) {
      puddles.update(dt, raining, !raining && puddleDryAt >= 0 && elapsed >= puddleDryAt ? puddleDry : 0);
      for (const p of players) {
        const i = puddles.under(p.pos);
        if (i < 0) continue;
        if (p.events.landed) splash(p, i, true);
        else if (p.onGround && Math.hypot(p.vel.x, p.vel.z) > 2 && elapsed - (splashAt.get(p) ?? -1) > 0.3) {
          splashAt.set(p, elapsed);
          splash(p, i, false);
        }
      }
    }
    // the rainbow, and the chest where it touches the ground
    if (rainbowAt >= 0 && elapsed >= rainbowAt) showRainbow();
    if (rainbow.active) {
      const f = rainbow.foot;
      const kid = players.reduce((a, b) => (b.pos.distanceToSquared(f) < a.pos.distanceToSquared(f) ? b : a));
      if (rainbow.update(dt, kid.pos)) foundRainbow();
      if (rainbowEnd >= 0 && elapsed >= rainbowEnd) {
        rainbowEnd = -1;
        rainbow.hide();
      }
    }
  }

  function startBeacon(): void {
    paradeHome();
    const lh = beaconHouse(), sea = world.def.sea;
    if (!lh || sea === undefined || beacon.active || !sm.is("playing")) return;
    beacon.start(new THREE.Vector3(lh.x, lh.h + 0.85, lh.z), sea, (x, z) => {
      const g = world.groundAt(x, z, 60);
      return !g || g.y < sea - 0.15;
    });
    beaconEndAt = -1;
    beacon.total = storage.get("beaconTotal", 0);
    clearWeather();
    skyMood(FOGGY);
    story.showBeams(false);
    rings.group.visible = false; // (the hoops to fly through: one hangs right where the camera stands)
    audio.sfx("powerup");
    hud.showToast(`🔦 Fog! ${BEACON_BOATS} little boats are lost. Turn the light with ◀ ▶ (or drag) and shine it on each ❓`);
  }

  function stopBeacon(): void {
    if (!beacon.active) return;
    beacon.stop();
    beaconEndAt = -1;
    skyMood(null);
    story.showBeams(true);
    rings.group.visible = true;
    audio.sfx("ui");
  }

  function updateBeacon(dt: number): void {
    if (!beacon.active) return;
    const steer = sm.is("playing") ? THREE.MathUtils.clamp(input.moveX + input.move2X, -1, 1) : 0;
    for (const e of beacon.update(dt, steer)) {
      if (e.e === "found") {
        earn(3);
        score += 50;
        beacon.total++;
        storage.set("beaconTotal", beacon.total);
        audio.sfx("honk");
        audio.sfx("star");
        particles.burst(e.x, e.y, e.z, 0xffe27a, 26, 4, 1, 4);
        // now and then, a keeper's milestone (all boats ever, on this device)
        const mile = BEACON_MILESTONES.find((m) => m.n === beacon.total);
        if (mile) {
          earn(10);
          audio.sfx("win");
          hud.showToast(`🗼 ${mile.n} boats guided home! ${mile.text} +10`);
        } else hud.showToast(`⛵ Toot toot! "Thank you!" That boat can see the way home! ${e.n} of ${BEACON_BOATS} · +3`);
        hud.setCoins(bank);
        hud.setScore(score);
      } else {
        const secs = Math.max(1, Math.round(e.secs));
        const best = storage.get("beaconBest", 0);
        if (!best || secs < best) storage.set("beaconBest", secs);
        earn(10);
        score += 300;
        hud.setCoins(bank);
        hud.setScore(score);
        audio.sfx("win");
        cheerNear(players[0].pos, 30);
        const note = !best ? "" : secs < best ? " That's your best yet!" : ` (Your best: ${best} s)`;
        hud.showToast(`⛵ All ${BEACON_BOATS} boats are home safe in ${secs} seconds!${note} +10 · "Let your light so shine before men." (Matthew 5:16)`);
        beaconEndAt = elapsed + 4.5;
      }
    }
    // the kid turns with the light
    const p = players[0];
    p.facing = beacon.angle;
    p.group.rotation.y = beacon.angle;
    if (beaconEndAt > 0 && elapsed >= beaconEndAt) stopBeacon();
  }

  // ── The Night of the Big Storm ───────────────────────────────────────────
  function startStorm(): void {
    const lh = beaconHouse();
    if (!lh || storm.active) return;
    storm.start(new THREE.Vector3(lh.x, lh.h + 0.85, lh.z));
    stormGusted = false;
    rings.group.visible = false;
    skyMood(STORMY);
    audio.sfx("storm");
    document.body.classList.add("cinema");
    hud.showToast("🌩️ One dark and stormy night, the wind blew and blew…");
    // any key or a tap skips it
    window.addEventListener("keydown", skipStorm);
    renderer.domElement.addEventListener("pointerdown", skipStorm);
  }

  function skipStorm(): void {
    if (storm.active) storm.t = STORM_LEN;
  }

  function stopStorm(): void {
    if (!storm.active) return;
    storm.stop();
    skyMood(null);
    rings.group.visible = true;
    document.body.classList.remove("cinema");
    window.removeEventListener("keydown", skipStorm);
    renderer.domElement.removeEventListener("pointerdown", skipStorm);
  }

  function updateStorm(dt: number): void {
    if (stormPending && sm.is("playing")) {
      stormPending = false;
      startStorm();
    }
    if (!storm.active) return;
    storm.update(dt, camera.position, flatRight());
    if (!stormGusted && storm.t >= STORM_GUST) {
      stormGusted = true;
      audio.sfx("whoosh");
      hud.showToast("💨 WHOOSH! The wind blew the Lighthouse's nine lamps far away!");
    }
    if (storm.t >= STORM_LEN) stopStorm(); // (and the story's first page opens)
  }

  /** Out over the island, drifting in toward the Lighthouse; after the gust, following the lamps up and away. */
  function stormCamera(): void {
    const lh = beaconHouse();
    if (!lh) return;
    const k = Math.min(1, storm.t / STORM_LEN);
    camDesired.set(lh.x + 22 - k * 6, lh.h + 7 - k * 2, lh.z + 30 - k * 10);
    const g = THREE.MathUtils.clamp((storm.t - STORM_GUST) / 2, 0, 1);
    camTarget.set(lh.x, lh.h + 1, lh.z).lerp(storm.centre, g * 0.55);
    if (storm.t < 0.05) camera.position.copy(camDesired); // (a cut, not a long swoop across the island)
  }

  /** High behind the lamp, looking down past it along the beam (so the lamp room never hides the boat in the light). */
  function beaconCamera(): void {
    const o = beacon.origin, dx = Math.sin(beacon.angle), dz = Math.cos(beacon.angle);
    camDesired.set(o.x - dx * 7, o.y + 8.5, o.z - dz * 7);
    camTarget.set(o.x + dx * 22, (world.def.sea ?? 0) + 1, o.z + dz * 22);
  }

  /** Skipper Sue's news: lost (and how the lamps are doing), sailing home, or home (thanks, once with a gift). */
  function skipperKey(): string {
    return `${lostBoat.state}:${story.lit}:${storage.get("skipperThanks", false)}`;
  }
  function skipperSays(): string {
    const lit = story.lit;
    if (lostBoat.state === "lost") {
      if (lit >= 9) return "All the lamps are home? Then go and see Keeper Kai at the Lighthouse, and its light will show me the way!";
      return `Ahoy! I'm Skipper Sue. The storm blew out the Lighthouse, and now I can't find my way into the harbour! ${lit === 0 ? "Please help Keeper Kai find the lamps!" : `${lit} of the 9 lamps are back. I can see them twinkling. Keep going!`}`;
    }
    if (lostBoat.state === "coming") return "Hooray! I can see the Lighthouse shining! I'm sailing home!";
    if (story.enabled && !storage.get("skipperThanks", false)) {
      storage.set("skipperThanks", true);
      earn(20);
      hud.setCoins(bank);
      audio.sfx("win");
      particles.burst(lostBoat.deck.x, lostBoat.deck.y + 1.6, lostBoat.deck.z, 0x5cb8ff, 28, 4, 1, 4);
      hud.showToast("🐟 Skipper Sue gave you 20 coins from her catch! +20");
      return "Ahoy, helper! The Lighthouse showed me the way home. Thank you! Here's something from my catch.";
    }
    return "Ahoy, helper! Every night the Lighthouse shines, and every boat comes home safe. Thank you!";
  }

  /** The lost boat drifts (or sails home) with Skipper Sue aboard, and she calls out to a kid who comes close. */
  function updateLostBoat(dt: number): void {
    if (!lostBoat.active) return;
    lostBoat.update(dt);
    const sue = npcs.items.find((n) => n.def.boat);
    if (sue) {
      sue.def.x = lostBoat.deck.x;
      sue.def.y = lostBoat.deck.y;
      sue.def.z = lostBoat.deck.z;
    }
    if (boatToastAt > 0 && elapsed >= boatToastAt && sm.is("playing") && !storyOpen) {
      boatToastAt = -1;
      hud.showToast("⛵ Look! Skipper Sue can see the Lighthouse. Her boat is sailing home!");
    }
    // sailing or wading up close (talking needs feet on the ground, so he calls out instead)
    const at = rideOf(players[0])?.pos ?? players[0].pos;
    if (sue && sm.is("playing") && Math.hypot(at.x - lostBoat.deck.x, at.z - lostBoat.deck.z) < 7.5 && skipperKey() !== skipperSaid) {
      const line = skipperSays(); // (may hand over her thank-you gift, which is news too)
      skipperSaid = skipperKey();
      hud.showDialog("Skipper Sue", line);
      audio.sfx("talk");
    }
  }

  /** Off screen (or behind): an arrow at the edge points the way. On screen, the beam shows it. */
  function storyArrow(tg: THREE.Vector3 | null): void {
    if (!tg) { hud.setStoryArrow(null); return; }
    arrowV.set(tg.x, tg.y + 1.2, tg.z).project(camera);
    const behind = arrowV.z > 1;
    const sx = behind ? -arrowV.x : arrowV.x, sy = behind ? -arrowV.y : arrowV.y;
    if (!behind && Math.abs(sx) < 0.9 && Math.abs(sy) < 0.86) { hud.setStoryArrow(null); return; }
    const W = window.innerWidth, H = window.innerHeight;
    let dx = (sx * W) / 2, dy = (-sy * H) / 2;
    if (Math.hypot(dx, dy) < 1) { dx = 0; dy = 1; }
    const ang = Math.atan2(dy, dx);
    const rx = W / 2 - 46, ry = H / 2 - 58;
    const k = 1 / Math.sqrt((Math.cos(ang) / rx) ** 2 + (Math.sin(ang) / ry) ** 2);
    hud.setStoryArrow(W / 2 + Math.cos(ang) * k, H / 2 + Math.sin(ang) * k, ang);
  }

  function openStory(q: { card: StoryCard; seen?: string }): void {
    if (!sm.is("playing")) return;
    if (q.seen) story.markSeen(q.seen);
    sm.transition("paused");
    ads.gameplayStop();
    hud.setPlayingUi(false);
    storyOpen = true;
    storyOpenAt = performance.now();
    hud.showStory(q.card);
    hud.showOverlay("story");
    audio.sfx("ui");
  }

  /** Close the page (a jump still held from play doesn't skip it straight away). */
  function closeStory(force = false): void {
    if (!storyOpen || (!force && performance.now() - storyOpenAt < 700)) return;
    storyOpen = false;
    resumePlay();
    storyQueueAt = Math.max(storyQueueAt, elapsed + 0.6);
  }

  // ── Photo mode ───────────────────────────────────────────────────────────
  function startSelfie(): void {
    if (!sm.is("playing") || selfie || photo.open || upThere()) return; // (on the hilltops the game holds the camera)
    selfie = { t: 0, snap: false };
    const kid = players[0];
    if (!kid.riding) kid.dance();
    pet.cheer();
    cheerNear(kid.pos, 8); // villagers nearby wave for the photo
    audio.sfx("ui");
    photo.count("3");
  }

  /** Count down; on "📸" the next rendered frame becomes the photo (see the render callback). */
  function updateSelfie(dt: number): void {
    if (!selfie || selfie.snap) return;
    const before = Math.floor(selfie.t / SELFIE_BEAT);
    selfie.t += dt;
    const beat = Math.floor(selfie.t / SELFIE_BEAT);
    if (beat === before) return;
    if (beat < 3) {
      photo.count(String(3 - beat));
      audio.sfx("ui");
    } else {
      photo.count("📸");
      selfie.snap = true;
    }
  }

  /** The selfie camera: in front of the kid, a little to one side, looking back at them. */
  function selfieCamera(): void {
    const kid = players[0];
    if (sightsee) {
      // a tourist photo: the camera stands in front of the kid, the sight rises up behind them
      const L = sightsee.look;
      const dx = kid.pos.x - L.x, dz = kid.pos.z - L.z, len = Math.hypot(dx, dz) || 1;
      const ux = dx / len, uz = dz / len;
      const back = 4.2 + Math.min(4, len * 0.12);
      camDesired.set(kid.pos.x + ux * back - uz * 0.8, kid.pos.y + 1.7, kid.pos.z + uz * back + ux * 0.8);
      camTarget.set(kid.pos.x + (L.x - kid.pos.x) * 0.3, kid.pos.y + 1.2 + (L.y - kid.pos.y) * 0.3, kid.pos.z + (L.z - kid.pos.z) * 0.3);
      return;
    }
    const ride = rideOf(kid);
    const d = ride ? (ride.flies ? 9 : 6) : kid.riding ? 4.6 : 2.9; // (riding a horse: rideOf is null)
    const a = kid.facing + 0.4;
    camTarget.set(kid.pos.x, kid.pos.y + (ride ? 1.2 : 0.85), kid.pos.z);
    camDesired.set(camTarget.x + Math.sin(a) * d, camTarget.y + 0.25 + d * 0.1, camTarget.z + Math.cos(a) * d);
    if (!world.isInside(kid.pos)) world.clipCamera(camTarget, camDesired);
  }

  // ── Stickers & dancing ───────────────────────────────────────────────────
  function danceNow(): void {
    if (!sm.is("playing") || players[0].riding) return;
    players[0].dance();
    players[0].feel("happy", 3.5);
    pet.cheer();
    audio.sfx("buddy");
    if (pet.active) audio.sfx("pet");
    if (copy) copyDid("dance");
    else if (!storm.active && !beacon.active && cheerSad("💃")) { /* (a silly dance cheered someone up) */ }
    else if (!storm.active) danceAlong();
    net?.send({ t: "d" });
  }

  function sendSticker(i: number): void {
    if (!sm.is("playing") || !STICKERS[i]) return;
    bubbles[0]?.show(i);
    const em = STICKERS[i].emoji;
    players[0].feel(em === "🆘" ? "sad" : "happy", 2.5);
    if (em === "👋" && !players[0].riding) players[0].reach(null, "wave");
    // (playing Copy me!: a wave, a star or a cheer is a move)
    const cm: CopyMove | null = em === "👋" ? "wave" : em === "⭐" ? "star" : em === "🎉" ? "yay" : null;
    if (copy && cm) {
      copyDid(cm);
      audio.sfx("ui");
      net?.send({ t: "e", k: i });
      return;
    }
    // someone sad close by: any kind sticker cheers them up
    if (!storm.active && !beacon.active && cheerSad(em)) {
      audio.sfx("ui");
      net?.send({ t: "e", k: i });
      return;
    }
    // ⭐ with the pet close by: a trick (and anyone near says wow)
    if (em === "⭐") petStar();
    // the villagers answer: wave back, come along, run to help, cheer, make friends
    if (!storm.active && !beacon.active) {
      if (em === "👉") followMe();
      else if (em === "🆘") helpMe();
      else if (em === "❤️") befriend();
      else villagersAnswer(i);
    }
    if (em === "❤️" && pet.active) {
      pet.cheer();
      audio.sfx("pet");
    }
    audio.sfx("ui");
    net?.send({ t: "e", k: i });
  }

  // ── Online: rooms, friends' kids, shared stars and levels ───────────────
  function roomPill(): void {
    if (!net) hud.setRoom(null);
    else hud.setRoom(`${roomPicks ? "🏫" : "🌐"} ${net.code} · ${remotes.size + 1} kid${remotes.size ? "s" : ""}`);
  }

  function removeRemote(id: string): void {
    const r = remotes.get(id);
    if (!r) return;
    disposeSprite(r.tag);
    r.bubble.clear();
    if (r.car) scene.remove(r.car.group);
    scene.remove(r.pet.group);
    scene.remove(r.trail.points);
    r.trail.dispose();
    scene.remove(r.p.group);
    remotes.delete(id);
    const row = board.get(id);
    if (row) {
      row.here = false;
      if (bookOpen && !verseNow) showBook();
    }
    roomPill();
  }

  function leaveOnline(): void {
    net?.dispose();
    net = null;
    for (const id of [...remotes.keys()]) removeRemote(id);
    roomPicks = null;
    roomOwn = [];
    classHost = false;
    board.clear();
    refreshBook();
    hud.setRoom(null);
  }

  function takenStarIndices(): number[] {
    return stars.items.flatMap((st, i) => (st.taken ? [i] : []));
  }

  function onNetMessage(m: NetMsg): void {
    const from = typeof m.id === "string" ? m.id : "";
    switch (m.t) {
      case "s": {
        let r = remotes.get(from);
        if (!r) {
          if (remotes.size >= CLASS_MAX_KIDS - 1 || !from) return; // (the host decides how many may join)
          const p = new Player(lookOf(safeLook({ body: m.bd, outfit: m.o, skin: m.sk, hair: m.hs, hairColor: m.hc, glasses: m.gs, clothes: m.cs })));
          p.setHat(safeHat(m.h));
          const name = nameText(safeName(m.n));
          const tag = makeTextSprite(name, { bg: "rgba(108,92,231,0.88)", fg: "#ffffff", size: 44, height: 0.4 });
          tag.position.y = 2.25;
          p.group.add(tag);
          p.pos.set(num(m.x), num(m.y), num(m.z));
          scene.add(p.group);
          r = { p, name, tag, bubble: new Bubble(p.group, 2.75), seen: elapsed, level: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: true, gl: false, r: false, f: 0, fl: false, bg: false, car: null, rk: "", a: 0, st: false, sr: false, shownA: 0, yayAt: -100, pet: new Pet(), trail: new Trail() };
          scene.add(r.pet.group, r.trail.points);
          remotes.set(from, r);
          if (classHost) {
            // the teacher's scoreboard gets a row for every kid, even before their first verse
            const row = board.get(from);
            if (row) {
              row.name = name;
              row.here = true;
            } else board.set(from, { name, done: new Set(), here: true });
            if (bookOpen && !verseNow) showBook();
          }
          roomPill();
          hud.showToast(`${name} is here! 👋`);
        }
        r.seen = elapsed;
        r.level = num(m.L);
        r.x = num(m.x); r.y = num(m.y); r.z = num(m.z);
        r.vx = num(m.vx, 40); r.vy = num(m.vy, 40); r.vz = num(m.vz, 40);
        r.g = m.g === true; r.gl = m.gl === true; r.r = m.r === true; r.f = num(m.f, 100); r.fl = m.fl === true; r.bg = m.bg === true;
        r.rk = m.rk === "car" || m.rk === "boat" || m.rk === "heli" || m.rk === "jet" ? m.rk : "";
        const a = num(m.a);
        r.a = Number.isInteger(a) && a > 0 && a < ACTS.length ? a : 0;
        r.st = m.st === true; r.sr = m.sr === true;
        r.p.setHat(safeHat(m.h));
        r.pet.setKind(safePet(m.pt));
        r.trail.setKind(safeTrail(m.tr));
        break;
      }
      case "d": {
        const r = remotes.get(from);
        r?.p.dance();
        r?.pet.cheer();
        break;
      }
      case "yay": {
        // a friend finished something (found the eggs, made a pot, caught a fish...): they cheer
        const r = remotes.get(from);
        if (!r || num(m.L) !== levelIdx || !sm.is("playing") || elapsed - r.yayAt < 4) return;
        r.yayAt = elapsed;
        r.bubble.show(4);
        r.p.dance();
        particles.burst(r.p.pos.x, r.p.pos.y + 1.6, r.p.pos.z, 0xffd93d, 12, 3, 0.7, 6);
        if (r.p.pos.distanceToSquared(players[0].pos) < 20 * 20) audio.sfx("star");
        break;
      }
      case "hk":
        if (num(m.L) === levelIdx && sm.is("playing") && remotes.has(from)) audio.sfx("honk");
        break;
      case "e": {
        const k = num(m.k);
        if (Number.isInteger(k)) {
          const r = remotes.get(from);
          r?.bubble.show(k);
          if (r && STICKERS[k]?.emoji === "👋") r.p.reach(null, "wave");
        }
        break;
      }
      case "star": {
        if (num(m.L) !== levelIdx || !sm.is("playing", "paused")) return;
        const got = stars.takeIndex(num(m.i));
        if (!got) return;
        hud.setStars(stars.takenCount, stars.total);
        audio.sfx("star");
        particles.burst(got.x, got.y, got.z, 0xffd93d, 18, 4, 0.8, 6);
        if (stars.allCollected) {
          world.setPortalUnlocked(true);
          audio.sfx("unlock");
          hud.showToast("Your team opened the portal! ✨");
        }
        break;
      }
      case "level": {
        const i = num(m.i);
        if (!Number.isInteger(i) || i < 0 || i >= LEVELS.length) return;
        // a class: the teacher's verses come with the welcome (as library positions, never text)
        const isClass = net !== null && !net.isHost && m.cls !== undefined;
        const cls = isClass ? safePicks(m.cls) : [];
        // typed-in verses never come through the room: a kid has them only from the teacher's class link
        const wantOwn = isClass ? num(m.on) : 0;
        const haveOwn = wantOwn > 0 && linkPlan !== null && ownHash(linkPlan.own) === m.oh;
        if (isClass && (cls.length || wantOwn > 0)) {
          roomPicks = cls;
          roomOwn = haveOwn ? linkPlan.own : [];
          for (const v of lessonVerses()) if (doneNow.has(v.ref)) net?.send({ t: "vd", k: classNumber(v) }); // (after a reconnect)
          refreshBook();
        }
        const count = cls.length + roomOwn.length;
        if (sm.is("title", "win")) {
          // just joined (or the host pressed Play again): start on the room's level
          startRun(i, false);
          roomPill();
          hud.showToast(wantOwn > 0 && !haveOwn
            ? "Joined the class! Open your teacher's class link to get every verse"
            : count
              ? `Joined the class! 📖 Tap the book to learn ${count === 1 ? "the verse" : `${count} verses`}`
              : `Joined room ${net?.code ?? ""}! Say hi with the 👋 sticker`);
        } else if (i !== levelIdx) {
          if (sm.is("paused")) resumePlay();
          if (sm.is("levelclear")) {
            // a friend finished their verse first: go along with them
            verseNow = null;
            backToPlay();
          }
          if (sm.is("playing")) friendsGoTo(i, `🎉 A friend opened the portal! On to ${LEVELS[i].name}!`);
        }
        if (Array.isArray(m.taken)) {
          for (const idx of m.taken) stars.takeIndex(num(idx));
          hud.setStars(stars.takenCount, stars.total);
          if (stars.allCollected) world.setPortalUnlocked(true);
        }
        break;
      }
      case "vd": {
        // a classmate typed a class verse from memory
        const k = num(m.k);
        if (!roomPicks || !Number.isInteger(k) || !classNumbers().includes(k) || !from) return;
        const r = remotes.get(from);
        if (classHost) {
          const row = board.get(from) ?? { name: r?.name ?? "A friend", done: new Set<number>(), here: true };
          if (row.done.has(k)) return;
          row.done.add(k);
          board.set(from, row);
          if (bookOpen && !verseNow) showBook();
        }
        if (r && sm.is("playing")) hud.showToast(`${r.name} memorized ${(LIBRARY[k] ?? roomOwn[k - LIBRARY.length]).ref}! 🎉`);
        break;
      }
      case "win":
        if (sm.is("playing", "paused")) showWin();
        break;
      case "bye":
        if (typeof m.who === "string") removeRemote(m.who);
        break;
    }
  }

  function wireNet(n: Net): void {
    n.onMessage = onNetMessage;
    n.onPeerJoined = (id) => n.sendTo(id, { t: "level", i: levelIdx, taken: takenStarIndices(), ...(roomPicks ? { cls: roomPicks, on: roomOwn.length, oh: ownHash(roomOwn) } : {}) });
    n.onPeerLeft = (id) => removeRemote(id);
    n.onHostLost = () => {
      leaveOnline();
      hud.showToast("The room closed — you can keep playing on your own!");
    };
  }

  /** Make a room for friends, or (asClass) a class room that hands out the teacher's verses. */
  function hostRoom(asClass = false): void {
    if (connecting || net || !sm.is("title")) return;
    connecting = true;
    const say = asClass ? setTeachStatus : (t: string) => hud.setOnlineStatus(t);
    say("Making a room…");
    Net.host(asClass ? CLASS_MAX_KIDS : MAX_KIDS).then((n) => {
      connecting = false;
      if (disposed || !(asClass ? teachOpen : onlineMenuOpen)) { n.dispose(); return; }
      net = n;
      wireNet(n);
      if (asClass) {
        roomPicks = plan.picks.slice();
        roomOwn = plan.own.slice();
        classHost = true;
      }
      // friends meet on the big island unless the link asks for a level
      startRun(new URLSearchParams(location.search).has("level") ? requestedStartLevel() : islandLevel(), false);
      roomPill();
      hud.showToast(asClass
        ? `Class code: ${n.code} — kids press "Play with friends" and type it`
        : `Your room code is ${n.code} — tell your friends!`);
    }, (err: Error) => {
      connecting = false;
      say(err.message);
    });
  }

  function joinRoom(): void {
    if (connecting || net || !sm.is("title")) return;
    connecting = true;
    hud.setOnlineStatus("Looking for the room…");
    Net.join(hud.joinCode()).then((n) => {
      connecting = false;
      if (disposed || !onlineMenuOpen) { n.dispose(); return; }
      net = n;
      wireNet(n);
      hud.setOnlineStatus("Found it! Getting ready…"); // the host answers with the level to start on
    }, (err: Error) => {
      connecting = false;
      hud.setOnlineStatus(err.message);
    });
  }

  function sendState(): void {
    if (!net) return;
    const p = players[0];
    net.send({
      t: "s", L: levelIdx, n: profile.name, o: profile.outfit, bd: profile.body, sk: profile.skin, hs: profile.hair, hc: profile.hairColor, gs: profile.glasses, cs: profile.clothes, pt: profile.pet, tr: profile.trail, rk: rideOf(p)?.kind ?? "",
      x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: p.vel.x, vy: p.vel.y, vz: p.vel.z,
      g: p.onGround, gl: p.glideActive, r: p.riding, f: p.facing, fl: p.floatT > 0, bg: p.bigT > 0, h: profile.hat,
      a: actOf(p), st: p.seated, sr: p.standRide,
    });
  }

  /** What the kid is sitting on or riding, other than a car (see ACTS). */
  function actOf(p: Player): number {
    const m = mounts.get(p);
    if (m === undefined) return 0;
    if (typeof m === "object") return 14;
    if (m === "animal") {
      const k = herds.ridden(p);
      return k === "donkey" ? 2 : k === "alpaca" ? 3 : 1;
    }
    return ({ dragon: 4, balloon: 5, throne: 6, slide: 7, swing: 8, roundabout: 9, seesaw: 10, zip: 11, pole: 12, carousel: 13, train: 15 } as const)[m] ?? 0;
  }

  function updateRemotes(dt: number): void {
    for (const [id, r] of remotes) {
      if (elapsed - r.seen > REMOTE_TIMEOUT) {
        removeRemote(id);
        continue;
      }
      r.p.group.visible = r.level === levelIdx && sm.is("playing", "paused");
      // a driving / sailing friend gets a car or boat under them
      // (a friend on a horse, swing or throne is "riding" too, but brings no car)
      const driving = r.p.group.visible && r.r && r.rk !== "";
      const kind = r.rk || "car";
      r.p.seated = r.r && r.rk === "" && r.st;
      r.p.standRide = r.r && r.rk === "" && r.sr;
      if (r.shownA !== r.a) {
        r.shownA = r.a;
        disposeSprite(r.tag);
        r.p.group.remove(r.tag);
        r.tag = makeTextSprite(r.a ? `${ACTS[r.a]} ${r.name}` : r.name, { bg: "rgba(108,92,231,0.88)", fg: "#ffffff", size: 44, height: 0.4 });
        r.tag.position.y = 2.25;
        r.p.group.add(r.tag);
      }
      if (driving && r.car?.kind !== kind) {
        if (r.car) scene.remove(r.car.group);
        r.car = new Car(kind);
        scene.add(r.car.group);
      }
      if (r.car) {
        r.car.group.visible = driving;
        if (driving) {
          // inverse of Car.seat(): the driver sits seatZ ahead of and seatY above the ride's origin
          r.car.pos.set(
            r.p.pos.x - Math.sin(r.f) * r.car.seatZ, r.p.pos.y - r.car.seatY, r.p.pos.z - Math.cos(r.f) * r.car.seatZ);
          r.car.group.rotation.y = r.f;
        }
      }
      r.pet.group.visible = r.p.group.visible;
      if (r.pet.group.visible) {
        r.pet.update(dt, elapsed, r.p.pos.x, petGroundY(r.pet.group.position.x, r.pet.group.position.z, r.p.pos.y), r.p.pos.z);
      }
      r.trail.update(dt, r.p.pos.x, r.p.pos.y, r.p.pos.z, r.p.group.visible);
      r.p.near = r.p.pos.distanceToSquared(players[0].pos) < 45 * 45; // far-away friends animate less often
      if (r.p.group.visible) r.p.applyRemote(dt, r.x, r.y, r.z, r.vx, r.vy, r.vz, r.g, r.gl, r.r, r.f, r.fl, r.bg);
      r.bubble.update(dt);
    }
  }

  const onBlur = () => { if (sm.is("playing")) togglePause(); };
  window.addEventListener("blur", onBlur);

  // ── Initial: title screen over level 1 (single preview player) ──────────
  makePlayers(false);
  loadLevel(0);
  hud.setTitleStory(story.enabled ? story.titleLine() : "");
  audio.setSong("title");
  audio.autoStart = true; // the title song starts on the first tap / key press
  hud.showOverlay("title");
  hud.setPlayingUi(false);
  hud.showContinue(false, ""); // (Play itself carries on from the last place)

  /** Is this player's jump held down (to glide): a key, the button on the screen, or a controller? */
  const jumpHeld = (k: 0 | 1): boolean => input.padJump(k) || (k ? input.isHeld(P2_JUMP) || hud.jump2Held : input.isHeld("Space") || hud.jumpHeld);

  const pads = new Pads({
    input,
    two: () => players.length > 1,
    playing: () => sm.is("playing"),
    paused: () => sm.is("paused"),
    jump2: P2_JUMP,
    dance: DANCE_KEY,
    lost: () => { if (sm.is("playing")) togglePause(); },
  });

  // "back" (B on a console, the button on a phone) pauses instead of throwing the child out (tv.ts)
  let backAt = -1e9;
  const backGuard = guardBack(() => {
    if (sm.is("playing")) { togglePause(); return true; }
    if (!sm.is("title")) return true;
    if (!onXbox || performance.now() - backAt < 4000) return false;
    backAt = performance.now();
    hud.showToast("👋 Press back again to leave the game.");
    return true;
  });
  { const said = blackBox(() => `${sm.is("title") ? "title screen" : world.def.name}, ${gfxTier}`), e = document.getElementById("title-best"); if (said && e) { const p = document.createElement("p"); p.className = "best"; p.id = "blackbox"; p.textContent = said; e.after(p); } }
  const armBack = () => { if (onXbox || !sm.is("title")) backGuard.arm(); };
  window.addEventListener("pointerup", armBack);
  window.addEventListener("keyup", armBack);

  function activeP2(): Player | null {
    return players.length > 1 ? players[1] : null;
  }

  /** Trampoline effects, shared by top landings (ev.sprung) and side touches. */
  function springFx(p: Player): void {
    audio.sfx("boing");
    shake = Math.max(shake, 0.25);
    particles.burst(p.pos.x, p.pos.y, p.pos.z, 0xffe27a, 14, 3.5, 0.6, 8);
  }

  // ── Fixed-step update ────────────────────────────────────────────────────
  function step(dt: number): void {
    pads.poll(dt);
    // camera look is always drained so menu drags can't snap the camera when play starts
    const look = input.consumeLook();

    // global keys, valid in every state
    if (input.consumeAction("Space")) primaryAction();
    if (input.consumeAction(P2_JUMP)) {
      if (sm.is("playing")) pendingJump2 = true;
      else primaryAction();
    }
    if (input.consumeAction("Escape") || input.consumeAction("KeyP")) togglePause();
    if (input.consumeAction("KeyM")) hud.setMuted(audio.toggleMute());
    for (let k = 0; k < STICKERS.length; k++) {
      if (input.consumeAction(`Digit${k + 1}`)) sendSticker(k);
    }
    if (input.consumeAction(DANCE_KEY)) danceNow();
    if (input.consumeAction("KeyE")) toggleCar();
    if (input.consumeAction("KeyH")) honk();
    if (input.consumeAction("KeyF")) talk();
    if (input.consumeAction("KeyC")) startSelfie();

    if (sm.is("paused")) {
      // a kid reading the verse book (or paused) stays in the room: friends see them standing still
      if (net && ++sendTick % (NET_SEND_EVERY * 4) === 0) sendState();
      return;
    }

    // the world stays alive on every screen (title orbit, overlays, gameplay)
    elapsed += dt;
    world.update(dt);
    stars.update(elapsed);
    slimes.update(dt, elapsed);
    birds.update(dt, elapsed);
    hedgehogs.update(dt, elapsed);
    pickups.update(elapsed, dt);
    chests.update(dt);
    particles.update(dt);
    dust.update(dt);
    prints.update(dt);
    buddies.update(dt, elapsed, players[0].pos, players[0].facing);
    for (const b of bubbles) b.update(dt);
    updateRemotes(dt);
    npcs.update(dt, players[0].pos);
    // each kid glances at whoever is close by: a villager, a friend, or an animal
    for (const k of players) {
      const n = npcs.nearest(k.pos);
      let target: THREE.Vector3 | null = null;
      if (n) target = (k.lookTarget ?? new THREE.Vector3()).set(n.p.pos.x, n.p.pos.y + 1.4 * (n.def.scale ?? 1), n.p.pos.z);
      else {
        for (const o of [...players, ...[...remotes.values()].filter((r) => r.level === levelIdx).map((r) => r.p)]) {
          if (o !== k && o.pos.distanceToSquared(k.pos) < 16) { target = (k.lookTarget ?? new THREE.Vector3()).set(o.pos.x, o.pos.y + 1.35, o.pos.z); break; }
        }
        if (!target && herds.count) target = herds.nearestHead(k.pos, 5, k.lookTarget ?? new THREE.Vector3());
      }
      k.lookTarget = target;
    }
    updateIdle(dt);
    updateBalloons();
    updateMail();
    updateSad(dt);
    sports?.update(dt);
    if (sm.is("playing")) { starTrail?.update(dt); derby?.update(dt); }
    hud.setQuiet(partyOn());
    updateNature(dt);
    { const h = derby?.active ? derby : starTrail?.active ? starTrail : null; world.skyHole = h ? { x: h.x, z: h.z, r: h === derby ? 78 : 40 } : null; }
    if (shineLater && !partyOn() && sm.is("playing")) { const u = shineLater; shineLater = null; shineUp(u); }
    // time played (kept every 20 s; a long pause between frames counts as one second at most)
    playSecs += Math.min(dt, 1);
    if ((playSaveT += dt) >= 20) { playSaveT = 0; storage.set("playSecs", Math.round(playSecs)); }
    // the cloud backup, if a grown-up turned it on: every few minutes, when something changed
    if ((cloudT += dt) >= 180) { cloudT = 0; if (cloud.on) void cloud.push().catch(() => {}); }
    if (traffic.cars.length) {
      // city cars wait for kids and rides in front of them
      const blockers = players.map((p) => (p.riding ? (rideOf(p)?.pos ?? p.pos) : p.pos));
      for (const v of rides) if (v.group.visible && !v.occupied) blockers.push(v.pos);
      for (const r of remotes.values()) if (r.level === levelIdx) blockers.push(r.p.pos);
      traffic.update(dt, blockers);
    }
    if (herds.count) {
      const kids = players.map((p) => p.pos);
      for (const r of remotes.values()) if (r.level === levelIdx) kids.push(r.p.pos);
      herds.update(dt, kids, camera, creation.calm ? players[0].pos : null);
    }
    {
      const kids = players.map((p) => p.pos);
      const flew = pigeons.update(dt, elapsed, kids);
      if (flew && elapsed - rustleAt > 1.5) { rustleAt = elapsed; audio.sfx("rustle"); }
      if (pigeons.near(players[0].pos, 6) && elapsed - cooAt > 9) { cooAt = elapsed; audio.sfx("coo"); }
      // the Town Hall clock strikes the hour (when you're in the city)
      const hall = world.shops.find((o) => o.sign === "🏛️ Town Hall");
      if (hall && sm.is("playing")) {
        const now = new Date();
        const near = Math.hypot(players[0].pos.x - hall.at.x, players[0].pos.z - hall.at.z) < 70;
        if (now.getMinutes() === 0 && now.getHours() !== chimeHour) {
          chimeHour = now.getHours();
          if (near) {
            chimesLeft = now.getHours() % 12 || 12;
            chimeAt = elapsed;
            hud.showToast(`🔔 Bong! The Town Hall clock strikes ${chimesLeft} o'clock.`);
          }
        }
        if (chimesLeft > 0 && elapsed >= chimeAt) { audio.sfx("bell"); chimesLeft--; chimeAt = elapsed + 1.1; }
      }
    }
    if (quests.isActive) {
      questEvents(quests.update(dt, players.map((p) => p.pos)));
      const ql = jobs.id ? "#job" : quests.label() ?? ""; // a job's own line wins while it runs
      if (ql !== questLabel) {
        questLabel = ql;
        if (!jobs.id) hud.setJob(ql || null);
      }
    }
    world.updateCutaway(players.map((p) => p.pos));
    {
      const k = players[0];
      // fetch: whoever's playing (your pet, or Biscuit) runs after the stick and brings it back
      const dog = pet.active ? pet : biscuit;
      const ft = fetchStick.update(dt, dog.group, k.pos);
      if (ft?.event === "picked") audio.sfx("woof");
      if (ft?.event === "brought") {
        fetches++;
        dailyNote({ e: "fetch" });
        friendOf("dog");
        dog.cheer();
        audio.sfx("pet");
        const name = pet.active ? "your pet" : "Biscuit";
        if (fetches >= 3 && !fetchDone) {
          fetchDone = true;
          earn(10);
          hud.setCoins(bank);
          audio.sfx("win");
          particles.burst(dog.group.position.x, dog.group.position.y + 0.8, dog.group.position.z, 0xffd93d, 18, 2, 0.8, 4);
          hud.showToast(`🐶 Good dog! Three fetches with ${name}! +10 coins "A righteous man regardeth the life of his beast." (Proverbs 12:10)`);
        } else if (!fetchDone) hud.showToast(`🐶 Good dog! ${name === "Biscuit" ? "Biscuit" : "Your pet"} brought it back! (${fetches} of 3)`);
        else hud.showToast(`🐶 Good dog! Fetch number ${fetches}!`);
      }
      const mine = ft && dog === pet;
      trail.update(dt, k.pos.x, k.pos.y, k.pos.z, k.group.visible);
      // (sniffing out a hider: run toward them a few metres at a time, so the pet never jumps there)
      let px = k.pos.x, pz = k.pos.z;
      if (petVisit && !mine && !(sniff && elapsed < sniff.until)) {
        // (to just in front of the villager, on the kid's side)
        const n = petVisit.n, dx = k.pos.x - n.p.pos.x, dz = k.pos.z - n.p.pos.z, dl = Math.hypot(dx, dz) || 1;
        px = n.p.pos.x + (dx / dl) * 0.75;
        pz = n.p.pos.z + (dz / dl) * 0.75;
      }
      if (sniff && elapsed < sniff.until && !mine) {
        const gp = pet.group.position, dx = sniff.x - gp.x, dz = sniff.z - gp.z, dl = Math.hypot(dx, dz) || 1;
        const m = Math.min(dl, 8) / dl;
        px = gp.x + dx * m;
        pz = gp.z + dz * m;
        if (dl < 1.6 && !sniff.found) {
          sniff.found = true;
          pet.cheer();
          audio.sfx("pet");
        }
      }
      pet.update(dt, elapsed, mine ? ft.x : px, petGroundY(pet.group.position.x, pet.group.position.z, k.pos.y), mine ? ft.z : pz, mine ? ft.reach : sniff && elapsed < sniff.until ? 1.2 : petVisit ? 0.15 : undefined);
      if (stageOn && stage) {
        const gp = pet.group.position;
        gp.set(stage.stand.x + 0.72, stage.stand.y - 0.01, stage.stand.z + 0.42);
        pet.group.rotation.y = -0.35 + Math.sin(elapsed * 0.4) * 0.15;
      }
      if (!mine) updatePetVisit(dt);
      updatePetNap(!!mine);
      const kn = world.kennels[0];
      if (kn) {
        const bis = ft && dog === biscuit;
        biscuit.update(dt, elapsed, bis ? ft.x : kn.door.x, petGroundY(biscuit.group.position.x, biscuit.group.position.z, kn.door.y), bis ? ft.z : kn.door.z, bis ? ft.reach : 0.35);
        // home again: sit looking out of the door
        if (!bis && Math.hypot(biscuit.group.position.x - kn.door.x, biscuit.group.position.z - kn.door.z) < 0.4) biscuit.group.rotation.y = -Math.PI / 2;
      }
      // paw prints in the sand
      for (const dg of kn ? [pet, biscuit] : [pet]) {
        if (!dg.active || !dg.group.visible) continue;
        const gp = dg.group.position;
        const pg = pawGap.get(dg);
        if (!pg) { pawGap.set(dg, { x: gp.x, z: gp.z, left: false }); continue; }
        const moved = Math.hypot(gp.x - pg.x, gp.z - pg.z);
        if (moved > 3) { pg.x = gp.x; pg.z = gp.z; continue; }
        if (moved < 0.32) continue;
        const f = Math.atan2(gp.x - pg.x, gp.z - pg.z);
        pg.x = gp.x; pg.z = gp.z; pg.left = !pg.left;
        const dc = world.dustAt(gp.x, gp.y, gp.z);
        if (dc === null || (world.def.sea !== undefined && gp.y < world.def.sea + 0.02)) continue;
        const side = pg.left ? 0.07 : -0.07;
        prints.add(gp.x + Math.cos(f) * side, gp.y, gp.z - Math.sin(f) * side, f, dc, true, 0.9);
      }
    }
    // skipping stones: plip, plip, plip… plop
    for (const sk of world.skippers) {
      for (const e of sk.update(dt)) {
        const sea = world.def.sea ?? 0;
        if (e.kind === "skip") {
          audio.sfx("plip");
          particles.burst(e.x, sea + 0.05, e.z, 0xe8f7ff, 5, 1.2, 0.35, 5);
        } else {
          audio.sfx("plop");
          particles.burst(e.x, sea + 0.05, e.z, 0xe8f7ff, 12, 1.8, 0.6, 5);
          const n = sk.touches;
          skipBest = Math.max(skipBest, n);
          dailyNote({ e: "skip", n });
          if (n >= 5 && !skipDone) {
            skipDone = true;
            earn(10);
            hud.setCoins(bank);
            audio.sfx("win");
            cheerNear(sk.pile, 14);
            hud.showToast(`🪨 ${n} skips! Amazing! +10 coins "Thou wilt cast all their sins into the depths of the sea." (Micah 7:19)`);
          } else hud.showToast(n === 0 ? "🪨 Plop! Try again, nice and flat!" : `🪨 ${n} skip${n === 1 ? "" : "s"}!${n >= skipBest && n > 1 ? " Your best yet!" : ""}`);
        }
      }
    }
    // the rock pool: crabs scuttle, and dash off and dig in if you run at them
    for (const rp of world.rockPools) {
      const k = players[0];
      const near = Math.hypot(k.pos.x - rp.centre.x, k.pos.z - rp.centre.z) < 30;
      if (!near) continue;
      const evs = rp.update(dt, k.riding ? null : k.pos);
      crabToast -= dt;
      if (evs.includes("dash")) {
        dailyNote({ e: "crab" });
        audio.sfx("click");
        if (crabToast <= 0) { crabToast = 20; hud.showToast("🦀 Scuttle, scuttle! Crabs run sideways, and dig into the sand to hide."); }
      }
    }
    // butterflies flutter, paper boats sail, fireflies blink
    for (const bm of world.meadows) if (Math.hypot(players[0].pos.x - bm.centre.x, players[0].pos.z - bm.centre.z) < 45) bm.update(dt);
    for (const pb of world.paperBoats) {
      const ev = pb.update(dt);
      if (ev === "arrived") {
        dailyNote({ e: "boat" });
        audio.sfx("splash");
        particles.burst(pb.flag.x, pb.flag.y + 0.1, pb.flag.z, 0xe8f7ff, 8, 1, 0.4, 4);
        if (!boatDone) {
          boatDone = true;
          earn(10);
          hud.setCoins(bank);
          audio.sfx("win");
          cheerNear(pb.flag, 12);
          hud.showToast(`⛵ Your boat reached the flag! +10 coins "What manner of man is this, that even the winds and the sea obey him!" (Matthew 8:27)`);
        } else hud.showToast("⛵ Right to the flag! Well blown!");
      } else if (ev === "sunk") hud.showToast("⛵ Glub… paper gets soggy! Fold another one.");
    }
    fireflies?.update(dt);
    for (const ph of world.potteries) {
      if (ph.update(dt) !== "fired") continue;
      audio.sfx("chest");
      particles.burst(ph.wheel.x, ph.wheel.y + 0.5, ph.wheel.z, 0xffd93d, 18, 2, 0.8, 4);
      dailyNote({ e: "pot" });
      const last = ph.made[ph.made.length - 1];
      if (!potDone) {
        potDone = true;
        earn(10);
        hud.setCoins(bank);
        audio.sfx("win");
        cheerNear(ph.centre, 12);
        hud.showToast(`🏺 Out of the kiln: your ${last.glaze} ${last.shape}, on the shelf for everyone to see! +10 coins "As the clay is in the potter's hand, so are ye in mine hand." (Jeremiah 18:6)`);
      } else hud.showToast(`🏺 Out of the kiln: your ${last.glaze} ${last.shape}! It's on the shelf.`);
    }
    for (const hh of world.henHouses) {
      const dk = Math.hypot(players[0].pos.x - hh.centre.x, players[0].pos.z - hh.centre.z);
      if (dk > 40) continue;
      const r = hh.update(dt, players.map((k) => k.pos));
      if (r.cluck && dk < 8) audio.sfx("cluck");
      if (r.peep && dk < 6) audio.sfx("peep");
      if (r.laid && dk < 12) hud.showToast("🐔 Bok bok! The hens have laid some more eggs. Can you find them?");
    }
    for (const gd of world.plots) {
      const grew = gd.update(dt);
      const near = Math.hypot(players[0].pos.x - gd.centre.x, players[0].pos.z - gd.centre.z) < 9 && sm.is("playing");
      if (near) gd.saw();
      for (const i of grew) {
        const b = gd.beds[i], inf = gd.info(i);
        particles.burst(b.x, b.y + 0.3, b.z, 0x9fe07a, 12, 1.4, 0.7, 2);
        if (!near || inf.kind === null) continue;
        const pl = PLANTS[inf.kind];
        audio.sfx("pop");
        hud.showToast([
          "", `🌱 Look! Your ${pl.name} sprouted!`,
          `🌿 Your ${pl.name} ${pl.plural ? "are" : "is"} growing bigger!`,
          `🌷 A bud! Your ${pl.name} will ${inf.kind === 2 ? "flower and fruit" : "open"} ${soon(inf.nextIn)}.`,
          `✨ Your ${pl.name} ${pl.plural ? "are" : "is"} ready! Go and pick ${pl.plural ? "them" : "it"}!`,
        ][inf.stage] || "🌱 Your garden is growing!");
      }
    }
    if (gardenNewsAt && elapsed > gardenNewsAt && sm.is("playing")) {
      gardenNewsAt = 0;
      const gn = gardenNews();
      if (gn && world.plots.length) {
        hud.showToast(gn.blooming
          ? `🌻 Welcome back! ${gn.blooming === 1 ? "Something is" : `${gn.blooming} things are`} ready to pick in your garden by the house. Go and see!`
          : "🌱 Welcome back! Your garden grew while you were away. Go and see!");
      }
    }
    if (sm.is("title") && (titleGardenT -= dt) <= 0) {
      titleGardenT = 2;
      const gn = gardenNews();
      hud.titleGarden(gn ? (gn.blooming ? `🌻 ${gn.blooming === 1 ? "Something is" : `${gn.blooming} things are`} ready to pick in your garden!` : `🌱 Your garden is growing (${gn.growing} planted)`) : "");
    }
    for (const tn of world.turtleNests) {
      const dk = Math.hypot(players[0].pos.x - tn.centre.x, players[0].pos.z - tn.centre.z);
      if (dk > 60) continue;
      const ev = tn.update(dt, players.map((k) => k.pos));
      if (ev.hatched) {
        audio.sfx("peep");
        hud.showToast(`🐢 Crack, crack! ${tn.total} baby turtles! They're heading for the sea. Help any that get stuck!`);
      }
      if (ev.splash) {
        particles.burst(ev.splash.x, ev.splash.y + 0.05, ev.splash.z, 0xcdefff, 8, 1.2, 0.4, 4);
        if (dk < 12) audio.sfx("plip");
      }
      if (ev.gull && dk < 14) audio.sfx("squawk");
      if (ev.gull === "land" && !gullTold && dk < 14) { gullTold = true; hud.showToast("🐦 A seagull is watching a little turtle! Walk over and it'll fly away."); }
      if (ev.allSafe) {
        dailyNote({ e: "turtles" });
        friendOf("turtle");
        audio.sfx("win");
        if (!turtlesDone) {
          turtlesDone = true;
          earn(10);
          hud.setCoins(bank);
          cheerNear(tn.centre, 12);
          hud.showToast(`🌊 All ${tn.total} baby turtles made it to the sea! +10 coins "It is not the will of your Father which is in heaven, that one of these little ones should perish." (Matthew 18:14)`);
        } else hud.showToast(`🌊 All ${tn.total} baby turtles are swimming in the sea!`);
      }
    }
    for (const dp of world.dolphinPods) {
      const ev = dp.update(dt);
      for (const sp of ev.splash) {
        const d = Math.hypot(players[0].pos.x - sp.x, players[0].pos.z - sp.z);
        if (d < 45) particles.burst(sp.x, sp.y + 0.1, sp.z, 0xe6f7ff, 14, 2.2, 0.6, 5);
      }
      if (ev.leapAt) {
        const d = Math.hypot(players[0].pos.x - ev.leapAt.x, players[0].pos.z - ev.leapAt.z);
        if (d < 24) audio.sfx("dolphin");
        if (d < 22 && !dolphinsSeen && sm.is("playing")) {
          dolphinsSeen = true;
          dailyNote({ e: "dolphins" });
          earn(5);
          hud.setCoins(bank);
          hud.showToast(`🐬 Look! Dolphins jumping out of the sea! +5 coins "So is this great and wide sea, wherein are things creeping innumerable, both small and great beasts." (Psalm 104:25)`);
        }
      }
    }
    for (const tr of world.trains) {
      const ev = tr.update(dt);
      const dk = players[0].pos.distanceTo(tr.engine);
      if (ev.whistle && dk < 40) audio.sfx("whistle");
      if (ev.chuff && dk < 16) audio.sfx("chuff");
      // nobody gets run over: the train nudges walking kids off the track
      for (const k of players) if (!k.riding && tr.pushOut(k.pos)) k.vel.set(0, k.vel.y, 0);
      if (ev.arrived >= 0) {
        const aboard = [...trainRiding.entries()];
        if (aboard.length && ev.arrived !== aboard[0][1].from) {
          const st = tr.stations[ev.arrived];
          for (const [, r] of aboard) r.from = ev.arrived;
          dailyNote({ e: "train" });
          if (ev.arrived === 1 && !trainDone) {
            trainDone = true;
            earn(10);
            hud.setCoins(bank);
            audio.sfx("win");
            hud.showToast(`🌅 ${st.name}! You rode the train all the way over the sea! +10 coins "The LORD shall preserve thy going out and thy coming in from this time forth, and even for evermore." (Psalm 121:8)`);
          } else hud.showToast(`${st.icon} ${st.name}! Hop off here, or stay on for the ride back.`);
        }
      }
    }
    for (const gp of world.goatPens) {
      const dk = Math.hypot(players[0].pos.x - gp.centre.x, players[0].pos.z - gp.centre.z);
      if (dk > 40) continue;
      const r = gp.update(dt, players.map((k) => k.pos));
      if (r.maa && dk < 9) audio.sfx("maa");
      if (!r.allThree) continue;
      dailyNote({ e: "goat" });
      friendOf("goat");
      if (!goatDone) {
        goatDone = true;
        earn(10);
        hud.setCoins(bank);
        audio.sfx("win");
        cheerNear(gp.centre, 12);
        hud.showToast(`🐐 Poppy had hay, a brush and a game. She's a happy goat! +10 coins "The high hills are a refuge for the wild goats." (Psalm 104:18)`);
      } else hud.showToast("🐐 Poppy's happy! Maa!");
    }
    for (const ap of world.apiaries) {
      const dk = Math.hypot(players[0].pos.x - ap.hive.x, players[0].pos.z - ap.hive.z);
      if (dk > 40) continue;
      const r = ap.update(dt);
      if (r.buzz && dk < 7) audio.sfx("buzz");
      if (!r.filled) continue;
      dailyNote({ e: "honey" });
      friendOf("bee");
      if (!honeyDone) {
        honeyDone = true;
        earn(10);
        hud.setCoins(bank);
        audio.sfx("win");
        cheerNear(ap.hive, 12);
        hud.showToast(`🍯 A jar of golden honey, with a checked cloth on the lid! +10 coins "How sweet are thy words unto my taste! yea, sweeter than honey to my mouth!" (Psalm 119:103)`);
      } else hud.showToast(`🍯 Another jar of honey! (${ap.jars} jars)`);
    }
    bottle?.update(dt);
    // the campfire flickers and crackles; a marshmallow toasts over it
    for (const cf of world.campfires) {
      const k = players[0];
      const dk = Math.hypot(k.pos.x - cf.centre.x, k.pos.z - cf.centre.z);
      if (dk > 40) continue;
      if (cf.update(dt) && dk < 8) audio.sfx("crackle");
      if (toaster.active) {
        if (k.riding || dk > 2.6) { toaster.stop(); continue; }
        const f = k.facing;
        const hand = new THREE.Vector3(k.pos.x + Math.sin(f) * 0.25 + Math.cos(f) * 0.15, k.pos.y + 0.95, k.pos.z + Math.cos(f) * 0.25 - Math.sin(f) * 0.15);
        const ev = toaster.update(dt, hand, cf.centre);
        if (ev === "golden") { audio.sfx("pop"); hud.showToast("✨ Golden brown! Eat it now!"); }
        if (ev === "fire") { audio.sfx("crackle"); hud.showToast("🔥 Oh no, it caught fire! Blow it out!"); }
      }
    }
    // the lemonade stand's customers come while you're near
    if (lemonQueue && world.lemonadeStands[0]) {
      const ls = world.lemonadeStands[0];
      const dk = Math.hypot(players[0].pos.x - ls.front.x, players[0].pos.z - ls.front.z);
      const ev = lemonQueue.update(dt, dk < 25);
      if (ev === "arrived" && dk < 12) hud.showToast(`🍋 ${lemonQueue.waiting?.name ?? "A friend"} would love some lemonade!${ls.level < 0.2 ? " Squeeze some lemons!" : ""}`);
    }
    // hopscotch: hop up the squares in order, 1 to 10
    for (const h of world.hopscotches) {
      const k = players[0];
      if (k.riding || !h.near(k.pos.x, k.pos.z)) {
        hopAway += dt;
        if (hopAway > 1.5) hopNext = 0;
        continue;
      }
      hopAway = 0;
      if (k.pos.y - h.centre.y > 0.45) continue; // still in the air: it counts when you land
      const at = h.hopAt(k.pos.x, k.pos.z);
      if (at === 0 && hopNext > 1) hopNext = 0; // back to the start: begin again
      if (at !== hopNext) continue;
      h.glow(at);
      audio.instrument("xylo", at);
      hopNext++;
      if (hopNext >= h.hops) {
        hopNext = 0;
        hopsDone++;
        dailyNote({ e: "hopscotch" });
        h.sparkle();
        audio.sfx("win");
        cheerNear(h.centre, 12);
        particles.burst(k.pos.x, k.pos.y + 1.2, k.pos.z, 0xff6b9d, 22, 3, 1, 5);
        if (!hopDone) {
          hopDone = true;
          earn(10);
          hud.setCoins(bank);
          hud.showToast('🌟 All the way to 10! +10 coins "By my God have I leaped over a wall." (Psalm 18:29)');
        } else hud.showToast("🌟 Hop, hop, hooray! All the way to 10 again!");
      }
    }

    if (sm.is("title") ? modelsSettled : stageOn) {
      if (titleStep(dt)) return;
    }
    if (!sm.is("playing")) {
      // gentle title-screen camera orbit around the first island
      titleOrbit += dt * 0.12;
      const cx = world.spawn.x;
      const cz = world.spawn.z - 6;
      camDesired.set(cx + Math.sin(titleOrbit) * 11, 4.2, cz + Math.cos(titleOrbit) * 11);
      camera.position.lerp(camDesired, Math.min(1, dt * 2.5));
      camTarget.set(cx, 0.8, cz);
      camera.lookAt(camTarget);
      return;
    }

    // ── playing ──
    if (beacon.active) beacon.turn(look.yaw);
    else {
      camYaw += look.yaw;
      camPitch = THREE.MathUtils.clamp(camPitch + look.pitch, -0.1, 1.05);
    }

    // two on one touch screen have no hand free to look round: the camera turns gently the way they are both walking
    if (players.length > 1 && !partyOn() && document.body.classList.contains("touch")) {
      const k = helper ? 1 : 2, vx = (players[0].vel.x + players[1].vel.x) / k, vz = (players[0].vel.z + players[1].vel.z) / k;
      const side = vx * Math.cos(camYaw) - vz * Math.sin(camYaw); // (how fast the pair moves to the right of the picture)
      camYaw -= THREE.MathUtils.clamp(side, -6, 6) * 0.14 * dt;
    }

    // while driving or sailing the camera swings in behind the ride, so "up" is always "go"
    const myRide = players.length === 1 ? rideOf(players[0]) : null;
    if (myRide && myRide.driver === players[0]) {
      let d = myRide.heading + Math.PI - camYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      camYaw += d * Math.min(1, dt * 3);
    }

    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    const p2 = activeP2();

    // per-player axes: in 1P mode arrows merge into P1; in co-op arrows belong to P2
    const axesOf = (idx: number) => {
      if (idx === 0 && (beacon.active || storm.active || seek?.phase === "count")) return { wishX: 0, wishZ: 0 };
      let mx: number, mz: number;
      if (idx === 0) {
        mx = p2 ? input.moveX : input.moveX + input.move2X;
        mz = p2 ? input.moveZ : input.moveZ + input.move2Z;
      } else {
        mx = input.move2X;
        mz = input.move2Z;
      }
      mx = THREE.MathUtils.clamp(mx, -1, 1);
      mz = THREE.MathUtils.clamp(mz, -1, 1);
      let wishX = fx * mz + rx * mx;
      let wishZ = fz * mz + rz * mx;
      const wl = Math.hypot(wishX, wishZ);
      if (wl > 1) { wishX /= wl; wishZ /= wl; }
      return { wishX, wishZ };
    };

    const jumpNow = pendingJump;
    const jump2Now = p2 ? pendingJump2 : false;
    pendingJump = false;
    pendingJump2 = false;

    // rides: driver input, riders skip their own controller
    for (const v of rides) {
      if (!v.group.visible) continue;
      if (!v.driver) {
        v.update(dt, 0, 0, world);
        continue;
      }
      const driverIdx = Math.max(0, players.indexOf(v.driver));
      v.lift = driverIdx === 1 ? jumpHeld(1) : jumpHeld(0);
      // the driver's jump key makes the car hop
      const pressed = driverIdx === 1 ? jump2Now : jumpNow;
      if (pressed && v.jump(7.5)) audio.sfx("jump");
      // the sailboat's jump key fires its cannon
      if (pressed && v.kind === "boat" && fleet.fire(v.pos, v.heading)) {
        audio.sfx("stomp");
        shake = Math.max(shake, 0.2);
        particles.burst(v.pos.x + Math.sin(v.heading) * 2.2, v.pos.y + 1.1, v.pos.z + Math.cos(v.heading) * 2.2, 0xffffff, 8, 3, 0.4, 2);
      }
      const a = axesOf(driverIdx);
      // camera-relative wish → ride-local: forward component accelerates, lateral steers
      const cfX = Math.sin(v.heading), cfZ = Math.cos(v.heading);
      const crX = Math.cos(v.heading), crZ = -Math.sin(v.heading);
      const fwd = a.wishX * cfX + a.wishZ * cfZ;
      const lat = a.wishX * crX + a.wishZ * crZ;
      // pushing sideways also drives forward, so the ride turns toward where the kid points
      // instead of sitting still; only pushing backwards reverses
      const mag = Math.hypot(a.wishX, a.wishZ);
      v.update(dt, -lat, fwd >= -0.5 * mag ? mag : fwd, world);
      if (v.kind === "car" && traffic.cars.length && traffic.pushOut(v.pos, 1.1)) v.speed *= 0.6; // bump!
    }

    if (mounts.size) updateMounts(dt, axesOf, [jumpNow, jump2Now]);
    updateCastle(dt);

    // on the Star Trail nobody walks about: JUMP throws the die, and the game moves the players
    // (and in the derby it hops the cart)
    const onTrail = upThere();
    if (helper && players[1]) {
      const p = players[1], out = starOut();
      if (out && !helper.shown) helper.join(players[0]);
      helper.shown = out;
      if (out) {
        // (the child player 2 would be is put away: nothing can bump it, and it opens no doors)
        p.riding = true;
        p.group.visible = false;
        const a = axesOf(1);
        if (helper.update(dt, players[0], a.wishX, a.wishZ, jump2Now)) {
          audio.sfx("pop");
          particles.burst(helper.pos.x, helper.pos.y - 0.6, helper.pos.z, 0xffffff, 8, 2, 0.5, 3);
        }
        p.pos.set(helper.pos.x, helper.pos.y - 0.8, helper.pos.z);
        p.vel.set(0, 0, 0);
      } else if (p.riding && !upThere()) { p.riding = false; p.group.visible = true; }
    }
    if (starTrail?.here) { if (jumpNow) starTrail.press(0); if (jump2Now) starTrail.press(1); }
    else if (derby?.active) { if (jumpNow) derby.press(0); if (jump2Now) derby.press(1); }
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (onTrail) continue;
      if (p.riding) {
        if (p.group.visible) p.rideTick(dt); // sitting and steering
        continue;
      }
      const a = axesOf(i);
      const wantJump = i === 0 ? jumpNow : jump2Now;
      const glideHeld = jumpHeld(i === 0 ? 0 : 1);
      // wading through the sea is slow (the boat is the fast way across)
      const wading = world.def.sea !== undefined && p.onGround && p.pos.y < world.def.sea - 0.2;
      const pace = wading ? 0.55 : 1;
      const ev = p.update(dt, a.wishX * pace, a.wishZ * pace, wantJump, glideHeld, world);
      npcs.pushOut(p.pos);
      if (traffic.cars.length) traffic.pushOut(p.pos, 0.4);
      if (herds.count) herds.pushOut(p.pos, 0.35);
      if (wading && Math.random() < dt * 5 && Math.hypot(p.vel.x, p.vel.z) > 1) {
        particles.burst(p.pos.x, world.def.sea! + 0.05, p.pos.z, 0xdff6ff, 3, 1.5, 0.4, 3);
        audio.sfx("splash");
      }
      if (ev.jumped) audio.sfx("jump");
      if (ev.jumped && copy && p === players[0]) copyDid("jump");
      if (ev.doubleJumped) {
        audio.sfx("doublejump");
        particles.burst(p.pos.x, p.pos.y + 0.1, p.pos.z, 0xffffff, 10, 2.5, 0.5, 6);
      }
      if (ev.landed) {
        audio.sfx("land");
        // sand or dust puffs out round the feet (more after a big drop); elsewhere a little sparkle
        const dc = world.dustAt(p.pos.x, p.pos.y, p.pos.z);
        if (dc !== null) dust.land(p.pos.x, p.pos.y, p.pos.z, dc, p.landPower);
        else particles.burst(p.pos.x, p.pos.y + 0.05, p.pos.z, 0xfff3d6, 8, 2, 0.4, 7);
      }
      // footsteps on sand kick up little puffs, one foot then the other
      const hs = Math.hypot(p.vel.x, p.vel.z);
      if (p.onGround && !wading && hs > 2.2) {
        const sg = stepGap.get(p) ?? { d: 0, left: false };
        sg.d += hs * dt;
        const stride = 0.55 + hs * 0.08;
        if (sg.d > stride) {
          sg.d = 0;
          sg.left = !sg.left;
          const dc = world.dustAt(p.pos.x, p.pos.y, p.pos.z);
          if (dc !== null) {
            const side = sg.left ? 0.12 : -0.12;
            dust.step(p.pos.x + Math.cos(p.facing) * side, p.pos.y, p.pos.z - Math.sin(p.facing) * side, dc, p.vel.x / hs, p.vel.z / hs);
            prints.add(p.pos.x + Math.cos(p.facing) * side, p.pos.y, p.pos.z - Math.sin(p.facing) * side, Math.atan2(p.vel.x, p.vel.z), dc, false, p.group.scale.x);
          }
        }
        stepGap.set(p, sg);
      }
      if (ev.sprung > 0) springFx(p);
    }

    // trampolines trigger on touch, not just on a top landing
    for (const p of players) {
      if (p.riding || p.vel.y > 0.5) continue;
      for (const plat of world.platforms) {
        if (plat.spring <= 0) continue;
        const dx = plat.x - p.pos.x;
        const dz = plat.z - p.pos.z;
        if (dx * dx + dz * dz > (plat.r + 0.25) * (plat.r + 0.25)) continue;
        if (p.pos.y > plat.topY + 0.25 || p.pos.y < plat.topY - 1.3) continue;
        p.bounce(plat.spring);
        plat.squashT = 1;
        springFx(p);
        break;
      }
    }

    timer += dt;
    const sec = Math.floor(timer);
    if (sec !== lastShownSecond) {
      lastShownSecond = sec;
      hud.setTime(sec);
    }

    // magnet power-up timer
    if (magnetTimer > 0) {
      magnetTimer -= dt;
      const ms = Math.ceil(magnetTimer);
      if (ms !== lastMagnetSecond) {
        lastMagnetSecond = ms;
        hud.setMagnet(ms > 0 ? ms : null);
      }
    }

    // pickups (coins / hearts / magnets): players + the bunny buddy vacuum + the car
    const collectRadius = magnetTimer > 0 ? 5 : 1.5;
    const handlePickupAt = (pos: THREE.Vector3, radius: number, type?: "coin" | "heart" | "magnet" | "balloon", who?: Player) => {
      scratch.copy(pos);
      scratch.y += 0.8;
      const got = pickups.collectNear(scratch, radius, type);
      if (!got) return false;
      if (got.type === "coin") {
        earn(1);
        score += 10;
        hud.setCoins(bank);
        hud.setScore(score);
        audio.sfx("coin");
        particles.burst(got.base.x, got.base.y, got.base.z, 0xffc93c, 8, 2.5, 0.5, 5);
      } else if (got.type === "heart") {
        hearts = Math.min(maxHearts, hearts + 1);
        hud.setHearts(hearts, maxHearts);
        audio.sfx("powerup");
        hud.showToast("+1 ♥");
        particles.burst(got.base.x, got.base.y, got.base.z, 0xff4d6d, 14, 3, 0.7, 5);
      } else if (got.type === "balloon") {
        who?.startFloat(BALLOON_FLOAT);
        audio.sfx("boing");
        hud.showToast("Up, up and away! 🎈");
        particles.burst(got.base.x, got.base.y, got.base.z, 0xff9ecf, 12, 2.5, 0.6, 4);
      } else {
        magnetTimer = 8;
        lastMagnetSecond = -1;
        audio.sfx("powerup");
        hud.showToast("Star magnet! 🧲");
        particles.burst(got.base.x, got.base.y, got.base.z, 0xff4757, 16, 3.5, 0.8, 5);
      }
      return true;
    };
    for (const p of players) {
      if (p.riding) continue;
      handlePickupAt(p.pos, collectRadius);
      handlePickupAt(p.pos, collectRadius); // up to two per frame when crossing a cluster
      if (buddies.has("bunny")) handlePickupAt(p.pos, 3.2, "coin");
      handlePickupAt(p.pos, 1.3, "balloon", p);
    }
    if (starOut()) handlePickupAt(players[1].pos, 1.5); // (the Helper Star gathers things too)
    for (const v of rides) {
      if (!v.group.visible || !v.occupied) continue;
      handlePickupAt(v.pos, 2.0, "coin");
      handlePickupAt(v.pos, 2.0, "coin");
    }

    // stars
    for (const p of players) {
      const got = p.riding
        ? stars.tryCollect((rideOf(p)?.pos ?? p.pos))
        : (magnetTimer > 0 ? stars.tryCollectFar(p.pos, 5) : stars.tryCollect(p.pos));
      if (got) {
        score += 100;
        hud.setScore(score);
        hud.setStars(stars.takenCount, stars.total);
        net?.send({ t: "star", L: levelIdx, i: stars.indexOf(got) });
        audio.sfx("star");
        particles.burst(got.x, got.y, got.z, 0xffd93d, 18, 4, 0.8, 6);
        if (stars.allCollected) {
          world.setPortalUnlocked(true);
          audio.sfx("unlock");
          hud.showToast("Portal unlocked! ✨");
        }
        break; // one star per frame is plenty
      }
    }

    // treasure chests (riders too: bump one with the car)
    for (const p of players) {
      const chest = chests.tryOpen(p.pos);
      if (chest) {
        score += 150;
        hud.setScore(score);
        audio.sfx("chest");
        hud.showToast("Treasure! +150 🎁");
        particles.burst(chest.pos.x, chest.pos.y + 0.8, chest.pos.z, 0xffc93c, 26, 4.5, 1.0, 6);
        break;
      }
    }

    // animal buddies: adopt on touch
    for (const p of players) {
      if (p.riding) continue;
      const adopted = buddies.tryAdopt(p.pos);
      if (adopted) {
        audio.sfx("buddy");
        particles.burst(p.pos.x, p.pos.y + 1, p.pos.z, 0xff9ecf, 22, 4, 0.9, 5);
        if (adopted === "birdie") {
          for (const pl of players) pl.glideEnabled = true;
          hud.showToast("🐦 Pip joined! Hold jump to glide!");
        } else if (adopted === "bunny") {
          hud.showToast("🐰 Hops joined! It vacuums up coins!");
        } else {
          maxHearts = computeMaxHearts();
          hearts = Math.min(maxHearts, hearts + 1);
          hud.setHearts(hearts, maxHearts);
          hud.showToast("🐢 Shelly joined! +1 max heart!");
        }
        hud.setBuddies(buddies.active.map((b) => BUDDY_EMOJI[b.type]).join(" "));
        break;
      }
    }

    // enemies: stomp from above, hurt from the side (spiked hedgehogs always hurt)
    const touchEnemy = (ex: number, ey: number, ez: number, spiky: boolean, stompFn: () => void): void => {
      if (!sm.is("playing")) return; // the run ended on an earlier hit this step
      for (const p of players) {
        if (p.riding) continue;
        const dx = ex - p.pos.x;
        const dz = ez - p.pos.z;
        if (dx * dx + dz * dz > 0.85 * 0.85) continue;
        const dy = p.pos.y - ey;
        if (!spiky && dy > 0.5 && p.vel.y < -0.5) {
          stompFn();
          p.vel.y = 9.5;
          score += 50;
          hud.setScore(score);
          audio.sfx("stomp");
          shake = Math.max(shake, 0.3);
          particles.burst(ex, ey + 0.4, ez, 0x66d94e, 20, 4, 0.8, 8);
        } else if (Math.abs(dy) < 1.1 && p.invuln <= 0 && !(p === players[0] && creation.peaceful)) {
          loseHeart("enemy", p, scratch.set(ex, ey, ez));
        }
      }
      // the car squishes anything it hits at speed
      if (car.group.visible && car.occupied && Math.abs(car.speed) > 2) {
        const cdx = ex - car.pos.x;
        const cdz = ez - car.pos.z;
        const cdy = ey - car.pos.y;
        if (cdx * cdx + cdz * cdz < 2.1 && Math.abs(cdy) < 1.4) {
          stompFn();
          score += 50;
          hud.setScore(score);
          audio.sfx("stomp");
          shake = Math.max(shake, 0.35);
          particles.burst(ex, ey + 0.4, ez, 0xffd93d, 20, 4, 0.8, 8);
        }
      }
    };
    for (const s of slimes.items) {
      if (!s.alive) continue;
      touchEnemy(s.group.position.x, s.group.position.y, s.group.position.z, false, () => slimes.stomp(s));
    }
    for (const h of hedgehogs.items) {
      if (!h.alive) continue;
      touchEnemy(h.group.position.x, h.group.position.y, h.group.position.z, h.spikesOut, () => hedgehogs.stomp(h));
    }
    for (const b of birds.items) {
      if (!b.alive) continue;
      touchEnemy(b.group.position.x, b.group.position.y, b.group.position.z, false, () => birds.stomp(b));
    }
    if (!sm.is("playing")) return;

    // checkpoints
    for (const cp of world.checkpoints) {
      if (cp.taken) continue;
      const near = players.some((p) => cp.pos.distanceToSquared(p.pos) < 1.8); // riders count: drive through a flag
      if (near) {
        cp.taken = true;
        respawn.copy(cp.pos);
        (cp.flag.material as THREE.MeshStandardMaterial).color.set(0xffa94d);
        audio.sfx("checkpoint");
        hud.showToast("Checkpoint! 🚩");
        particles.burst(cp.pos.x, cp.pos.y + 1.5, cp.pos.z, 0xffa94d, 14, 3, 0.7, 6);
      }
    }

    // things to bump into (cones, gift boxes, balls) and car boost pads / ramps
    for (const e of props.update(dt, world, players, car.group.visible ? car : null)) {
      if (e.type === "cone") {
        score += 5;
        hud.setScore(score);
        audio.sfx("stomp");
        particles.burst(e.x, e.y, e.z, 0xff7a1a, 8, 3, 0.5, 6);
      } else if (e.type === "box") {
        score += 20;
        earn(1);
        hud.setScore(score);
        hud.setCoins(bank);
        audio.sfx("chest");
        particles.burst(e.x, e.y, e.z, 0xff9ecf, 24, 5, 0.9, 6);
      } else if (e.type === "ball") {
        audio.sfx("land");
      } else if (e.type === "boost") {
        audio.sfx("powerup");
        shake = Math.max(shake, 0.3);
        hud.showToast("Zoom! 💨");
        particles.burst(e.x, e.y + 0.3, e.z, 0x29d3a2, 18, 5, 0.7, 2);
      } else {
        audio.sfx("doublejump");
        hud.showToast("Wheee! 🚗");
      }
    }

    // car: buttons, engine sound, falling off the world
    const inRide = rides.find((v) => v.group.visible && v.occupied);
    const byRide = inRide ? undefined : rideInReach()?.ride;
    const ride = inRide ?? byRide;
    const mounted = mounts.get(players[0]) ?? [...mounts.values()][0];
    const canMount = !ride && !mounted ? mountInReach() : null;
    const useNow = !ride && !mounted ? useInReach() : null;
    if (launchT >= 0) hud.setCarUi(null);
    else if (beacon.active) hud.setCarUi("out", "🚪", "Stop");
    else if (ride) hud.setCarUi(inRide ? "out" : "in", RIDE_ICON[ride.kind]);
    else if (mounted === "slide" || mounted === "zip" || mounted === "pole") hud.setCarUi(null);
    else if (mounted === "train") {
      // on the move the button blows the whistle; at a station it hops off
      const moving = (world.trains[0]?.stoppedAt() ?? -1) < 0;
      hud.setCarUi("out", moving ? "🚂" : "🚪", moving ? "Toot toot!" : "Hop off");
    } else if (mounted) hud.setCarUi("out", mounted === "animal" ? "🐴" : mounted === "dragon" ? "🐉" : mounted === "balloon" ? "🎈" : mounted === "throne" ? "👑" : mounted === "swing" ? (swinging.get(players[0])?.sw.play ? "😄" : "🌳") : mounted === "roundabout" ? "🎠" : mounted === "seesaw" ? "🧸" : mounted === "carousel" ? "🎠" : "🎡");
    else if (canMount && canMount.what !== "ferris") hud.setCarUi("in", canMount.icon);
    else if (useNow) hud.setCarUi("in", useNow.icon, useNow.label);
    else if (canMount) hud.setCarUi("in", canMount.icon);
    else hud.setCarUi(nearRocket() ? "in" : null, "🚀");
    {
      const e = engineRide();
      if (e) audio.engineSet(Math.abs(e.speed) / (e.kind === "jet" ? 26 : 13) + (e.flies && e.inAir ? 0.5 : 0));
    }

    // sea battles: cannonballs, hits and sinking pirate ships
    for (const e of fleet.update(dt, elapsed)) {
      if (e.type === "splash") {
        particles.burst(e.x, e.y + 0.1, e.z, 0xdff6ff, 10, 4, 0.6, 6);
        audio.sfx("splash");
      } else if (e.type === "hit") {
        score += 20;
        hud.setScore(score);
        audio.sfx("stomp");
        shake = Math.max(shake, 0.25);
        hud.showToast("💥 Hit! Keep firing!");
        particles.burst(e.x, e.y, e.z, 0xffa94d, 18, 5, 0.7, 6);
      } else {
        score += 100;
        earn(5);
        hud.setScore(score);
        hud.setCoins(bank);
        audio.sfx("chest");
        shake = Math.max(shake, 0.5);
        hud.showToast("🏴‍☠️ You sank a pirate ship! +100 and 5 coins");
        particles.burst(e.x, e.y, e.z, 0xffd93d, 40, 7, 1.2, 5);
      }
    }

    updateJobs(dt);
    updateStory(dt);
    updateBeacon(dt);
    updateStorm(dt);
    updateShowers(dt);
    updateParade(dt);
    updateSeek(dt);
    updateCopy(dt);
    updateTag(dt);

    // the travel gate: walk into it to choose where to go next
    if (world.stationPos) {
      const d2 = players[0].riding ? Infinity : players[0].pos.distanceToSquared(world.stationPos);
      if (d2 > 3.2 * 3.2) stationArmed = true;
      else if (stationArmed && d2 < 1.4 * 1.4) {
        stationArmed = false;
        openTravel();
        return;
      }
    }

    // scripture scrolls: walk into one to read its verse
    scrolls.update(dt, elapsed);
    for (const p of players) {
      const sc = scrolls.readNear(p.riding ? (rideOf(p)?.pos ?? p.pos) : p.pos);
      if (!sc) continue;
      const verse = LIBRARY[sc.verse];
      const key = `${world.def.name}:${verse.ref}`;
      hud.showDialog(`📜 ${verse.ref}`, verse.text, 9000);
      audio.sfx("checkpoint");
      particles.burst(sc.pos.x, sc.pos.y, sc.pos.z, 0xffe9a8, 18, 3, 1, 2);
      if (!scrollsFound.has(key)) {
        scrollsFound.add(key);
        storage.set("scrolls", [...scrollsFound]);
        earn(5);
        score += 50;
        hud.setCoins(bank);
        hud.setScore(score);
        hud.showToast(`📜 You found a scroll! +5 coins · it's in your 📖 verse book now`);
        refreshBook();
      } else if (!memorized.has(verse.ref)) {
        hud.showToast(`📖 Type it from memory in your verse book for ${VERSE_PAY} coins!`);
      }
    }

    // kites: fly on their strings from the kid's hand; back to the stall if they get in something or wander off
    for (const p of players) {
      if (!kites.has(p)) continue;
      if (p.riding || (kites.stall && Math.hypot(p.pos.x - kites.stall.x, p.pos.z - kites.stall.z) > 75)) {
        kites.giveBack(p);
        p.holdAt = null;
        if (p === players[0]) hud.showToast("🪁 The kite went back to the kite stall. Come and fly it again!");
        continue;
      }
      const hand = p.handWorld() ?? KITE_HAND.set(p.pos.x, p.pos.y + 1, p.pos.z);
      kites.fly(p, hand, Math.hypot(p.vel.x, p.vel.z), dt);
      if (!p.onGround && p.vel.y > 4) kites.trick(p);
      const kp = kites.kitePos(p);
      p.holdAt = kp;
      if (kp) p.lookTarget = kp;
    }

    // the splash pad: run through the jets and get splashed
    for (const sp of world.splashPads) {
      for (const p of players) {
        if (p.riding || Math.hypot(p.pos.x - sp.centre.x, p.pos.z - sp.centre.z) > sp.r + 0.3) continue;
        const hit = sp.jets.find((j) => j.h > 0.35 && Math.hypot(p.pos.x - j.x, p.pos.z - j.z) < 0.5 && p.pos.y < sp.centre.y + j.h);
        if (!hit || elapsed - wetAt < 0.6) continue;
        wetAt = elapsed;
        wetHits++;
        audio.sfx("splash");
        particles.burst(p.pos.x, p.pos.y + 1.2, p.pos.z, 0x9fdcff, 16, 3, 0.6, 5);
        if (p === players[0] && pet.active && wetHits % 4 === 1) pet.cheer();
        if (!splashFirst) {
          splashFirst = true;
          hud.showToast("💦 Splish splash! \"With joy shall ye draw water out of the wells of salvation.\" (Isaiah 12:3)");
        }
      }
    }

    // the orchard: walk over fallen apples to pick them up
    for (const o of world.orchards) {
      const n = o.pick(players.filter((k) => !k.riding).map((k) => k.pos));
      if (n > 0) {
        applesCarried += n;
        audio.sfx("coin");
        if (elapsed - appleToast > 2.5) {
          appleToast = elapsed;
          hud.showToast(`🍎 You're carrying ${applesCarried} apple${applesCarried === 1 ? "" : "s"}. Take them to the cart!`);
        }
      }
    }
    // football: a ball in the net is a goal (it comes back to the spot after a moment)
    {
      const bl = props.ballList();
      for (const gl of world.goals) {
        bl.forEach((b, i) => {
          if (ballBack.has(i) || !gl.inGoal(b.pos)) return;
          ballBack.set(i, elapsed + 1.8);
          goalsScored++;
          dailyNote({ e: "goal" });
          gl.bulge();
          audio.sfx("win");
          cheerNear(gl.mouth, 16);
          particles.burst(gl.mouth.x - 0.6, gl.mouth.y + 1.4, gl.mouth.z, 0xffd93d, 26, 3.5, 1.1, 5);
          if (goalsScored === 1) {
            earn(10);
            hud.setCoins(bank);
            hud.showToast("⚽ GOAL! +10 coins \"So run, that ye may obtain.\" (1 Corinthians 9:24)");
          } else hud.showToast(`⚽ GOAL! That's ${goalsScored} goals!`);
        });
      }
      for (const [i, at] of ballBack) if (elapsed >= at) { props.homeBall(i); ballBack.delete(i); }
      // skittles: knocked by the ball (or a kid); they stand back up a few seconds after the last one falls
      for (const sk of world.skittleAlleys) {
        let st = alley.get(sk);
        if (!st) { st = { lastFell: 0, rollDown: 0, byKid: false, told: false }; alley.set(sk, st); }
        const r = sk.update(dt, bl, players.filter((k) => !k.riding).map((k) => k.pos));
        if (r.fell > 0) {
          audio.sfx("clatter");
          st.lastFell = elapsed;
          st.rollDown += r.fell;
          if (r.byKid) st.byKid = true; // walking into them doesn't count for the prize
        }
        if (sk.standing() === 0 && !st.told) {
          st.told = true;
          particles.burst(sk.head.x, sk.head.y + 0.8, sk.head.z, 0xe84a5f, 22, 3, 0.9, 5);
          if (!st.byKid) {
            strikes++;
            audio.sfx("win");
            cheerNear(sk.head, 14);
            if (strikes === 1) {
              earn(10);
              hud.setCoins(bank);
              hud.showToast("🎳 All six down! +10 coins \"Be strong and of a good courage… for the LORD thy God is with thee whithersoever thou goest.\" (Joshua 1:9)");
            } else hud.showToast(`🎳 All six down again! (${strikes} times)`);
          }
        }
        if (sk.standing() < 6 && elapsed - st.lastFell > 3.5) {
          if (!st.byKid && !st.told && st.rollDown > 0) hud.showToast(`🎳 ${st.rollDown} down! The skittles stand back up… try again!`);
          bestRoll = Math.max(bestRoll, st.byKid ? 0 : st.rollDown);
          sk.reset();
          audio.sfx("ui");
          // the ball comes back to the start too, if it's wandered off down the lane
          bl.forEach((b, i) => { if (Math.hypot(b.home.x - sk.start.x, b.home.z - sk.start.z) < 0.5 && Math.hypot(b.pos.x - b.home.x, b.pos.z - b.home.z) > 1.5) props.homeBall(i); });
          st.rollDown = 0;
          st.byKid = false;
          st.told = false;
        }
      }
    }
    // the carousel's music box: "Twinkle, Twinkle, Little Star" round and round while anyone rides
    if (world.carousels.some((c) => c.riders > 0) && elapsed >= musicBox.next) {
      const [n, len] = TWINKLE[musicBox.i % TWINKLE.length];
      audio.instrument("musicbox", n);
      musicBox.i++;
      musicBox.next = elapsed + len + (musicBox.i % TWINKLE.length === 0 ? 1.2 : 0);
    }
    // the bandstand: play the tune one note at a time, the kid's hand tapping along
    if (playing) {
      const pl = playing;
      const inst = pl.bs.instruments[pl.k];
      if (elapsed >= pl.next) {
        const [n, len] = inst.tune[pl.i];
        audio.instrument(inst.kind, n);
        pl.bs.hit(pl.k, n);
        if (pl.i % 2 === 0) pl.kid.reach(inst.at, "pat");
        pl.i++;
        pl.next = elapsed + len;
        if (pl.i >= inst.tune.length) {
          playing = null;
          played.add(pl.k);
          if (played.size === pl.bs.instruments.length && !bandDone) {
            bandDone = true;
            earn(10);
            hud.setCoins(bank);
            audio.sfx("win");
            cheerNear(pl.bs.centre, 18);
            particles.burst(pl.bs.centre.x, pl.bs.centre.y + 2.5, pl.bs.centre.z, 0xffd93d, 26, 3.5, 1.1, 5);
            window.setTimeout(() => hud.showToast("🎵 What a band! +10 coins \"Praise him with the sound of the trumpet… praise him with the timbrel and dance.\" (Psalm 150:3-4)"), 700);
          }
        }
      }
    }
    // the treehouse: a hello the first time a kid gets up to the hut
    for (const t of world.treehouses) {
      if (treeTopFirst) break;
      const p = players.find((k) => !k.riding && Math.hypot(k.pos.x - t.deck.x, k.pos.z - t.deck.z) < 1.8 && Math.abs(k.pos.y - t.deck.y) < 0.3);
      if (!p) continue;
      treeTopFirst = true;
      audio.sfx("checkpoint");
      hud.showToast("🌳 You climbed the treehouse! Cross the rope bridge to the lookout, then slide down the fireman's pole!");
    }
    // the hedge maze: reach the bell in the middle
    for (const mz of world.mazes) {
      const p = players.find((k) => !k.riding && mz.inGoal(k.pos.x, k.pos.z));
      if (!p || mazeDone) continue;
      mazeDone = true;
      mz.ring();
      audio.sfx("bell");
      audio.sfx("win");
      particles.burst(mz.goal.x, mz.goal.y + 2, mz.goal.z, 0xffd93d, 30, 4, 1.2, 5);
      particles.burst(mz.goal.x, mz.goal.y + 2, mz.goal.z, 0xff6b9d, 20, 3.5, 1.2, 5);
      earn(15);
      hud.setCoins(bank);
      if (pet.active) pet.cheer();
      hud.showToast("🔔 You found the way! +15 coins \"Trust in the LORD with all thine heart… and he shall direct thy paths.\" (Proverbs 3:5-6)");
    }
    // the duck pond: ducks quack as they hurry over to crumbs
    for (const pd of world.ponds) if (pd.eating() && elapsed - quackAt > 0.9 + Math.random() * 0.8) { quackAt = elapsed; audio.sfx("quack"); }

    // bubbles: run or jump into them to pop them
    soap.update(dt, elapsed, players.filter((p) => !p.riding).map((p) => p.pos), (at, byKid) => {
      particles.burst(at.x, at.y, at.z, byKid ? 0xe8f7ff : 0xffffff, byKid ? 8 : 4, byKid ? 1.6 : 0.8, 0.35, 3);
      if (!byKid) return;
      audio.sfx("pop");
      score += 2;
      hud.setScore(score);
      if (soap.popped === 10 && !bubbleCheer) {
        bubbleCheer = true;
        audio.sfx("star");
        hud.showToast("🫧 Pop, pop, pop! \"Rejoice in the Lord alway: and again I say, Rejoice.\" (Philippians 4:4)");
      }
    });

    // snacks: eat one for a few seconds of something silly
    foods.update(elapsed, dt);
    for (const p of players) {
      if (p.riding) continue;
      const f = foods.eatNear(p.pos);
      if (!f) continue;
      if (world.thrones.some((t) => Math.hypot(f.base.x - t.seat.x, f.base.z - t.seat.z) < 12)) sticker("feast");
      score += 15;
      hud.setScore(score);
      p.eat();
      audio.sfx("munch");
      particles.burst(f.base.x, f.base.y, f.base.z, 0xfff1a8, 12, 3, 0.6, 5);
      if (pet.active) pet.cheer();
      if (f.type === "apple") {
        hearts = Math.min(maxHearts, hearts + 1);
        hud.setHearts(hearts, maxHearts);
        hud.showToast("🍎 Yum! +1 ♥");
      } else if (f.type === "icecream") {
        p.speedT = 8;
        hud.showToast("🍦 Yum! Super speed!");
      } else if (f.type === "cupcake") {
        p.jumpT = 8;
        hud.showToast("🧁 Sugar rush! Mega jumps!");
      } else {
        p.bigT = 8;
        hud.showToast("🍕 So full… you're GIANT!");
      }
    }

    // sky rings: fly (or float) through them
    rings.update(elapsed);
    if (rings.total > 0) {
      const through = (pos: THREE.Vector3) => {
        const hit = rings.tryPass(pos);
        if (!hit) return;
        score += 50;
        hud.setScore(score);
        audio.sfx("checkpoint");
        particles.burst(hit.x, hit.y, hit.z, 0xffd93d, 24, 6, 0.9, 2);
        if (rings.passed === rings.total) {
          score += 300;
          hud.setScore(score);
          audio.sfx("win");
          hud.showToast("All the sky rings! You're an ace pilot! 🏆 +300");
        } else {
          hud.showToast(`Ring ${rings.passed}/${rings.total}! 💫`);
        }
      };
      for (const v of rides) if (v.group.visible && v.occupied) through(v.pos);
      for (const p of players) if (!p.riding) through(p.pos);
    }

    // rocket: rumble on the pad, rise faster and faster, then arrive in the next world
    if (launchT >= 0) {
      launchT += dt;
      const up = Math.max(0, launchT - 1);
      rocket.position.set(rocketBase.x + (Math.random() - 0.5) * 0.06, rocketBase.y + 4 * up * up, rocketBase.z);
      for (const p of players) p.pos.set(rocket.position.x, rocket.position.y + 2.4, rocket.position.z);
      shake = Math.max(shake, 0.35);
      particles.burst(rocket.position.x, rocket.position.y + 0.2, rocket.position.z, launchT < 1 ? 0xffffff : 0xffa94d, 6, 4, 0.7, 9);
      if (launchT > 4.4) {
        const moon = LEVELS.findIndex((l) => l.space);
        const to = world.def.space ? islandLevel() : moon;
        storage.set(UNLOCKED_KEY, Math.max(unlockedLevel(), to));
        net?.send({ t: "level", i: to });
        loadLevel(to);
        storage.set("lastPlace", to);
        audio.sfx("win");
        hud.showToast(LEVELS[to].space ? "🌙 Welcome to the Moon! Jump and see how floaty it is!" : "🌍 Back on Adventure Island!");
        return;
      }
    }
    hud.setTalk(!players[0].riding && npcs.nearest(players[0].pos) !== null);
    if (car.group.visible) {
      if (car.fellOff) {
        if (car.driver) car.exit(car.driver);
        if (car.passenger) car.exit(car.passenger);
        car.respawn();
        audio.engineStop();
        loseHeart("fall");
        if (!sm.is("playing")) return;
        for (const p of players) p.respawn(respawn.x, respawn.y, respawn.z);
      }
    }

    // portal
    const pd = world.portalPos;
    let portalDistSq = Infinity;
    let allNear = true;
    for (const p of players) {
      if (helper && p === players[1]) continue; // (the Helper Star goes wherever player 1 goes)
      const ddx = pd.x - p.pos.x;
      const ddy = pd.y - p.pos.y;
      const ddz = pd.z - p.pos.z;
      const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
      portalDistSq = Math.min(portalDistSq, d2);
      if (d2 > 5.3) allNear = false; // co-op: everyone must gather at the portal
    }
    if (world.portalUnlocked) {
      if (allNear && portalDistSq < 5.3) {
        levelComplete();
        return;
      }
      if (Math.random() < dt * 6) {
        particles.burst(pd.x, pd.y + 1.8, pd.z, 0xffe27a, 1, 1.2, 0.9, 1);
      }
      if (players.length > 1 && !allNear && portalDistSq < 5.3) {
        portalHintCooldown -= dt;
        if (portalHintCooldown <= 0) {
          portalHintCooldown = 2.5;
          hud.showToast("Both players to the portal! (T = teleport)");
        }
      }
    } else if (portalDistSq < 9) {
      portalHintCooldown -= dt;
      if (portalHintCooldown <= 0) {
        portalHintCooldown = 2.5;
        hud.showToast(`Collect ${stars.total - stars.takenCount} more ★ to open the portal!`);
      }
    }

    // co-op: stay together — long separation teleports the straggler
    // (not during Sports Day: a race is allowed to spread out)
    if (players.length > 1 && !partyOn() && !helper) {
      const p1 = players[0], q = players[1];
      const sep = Math.hypot(p1.pos.x - q.pos.x, p1.pos.z - q.pos.z);
      if (input.consumeAction("KeyT")) {
        teleportToFriend(q, p1);
        leashTimer = 0;
      } else if (sep > 15) {
        leashTimer += dt;
        if (leashTimer > 2.5) {
          leashTimer = 0;
          teleportToFriend(q, p1);
          hud.showToast("Stay together! 💫");
        }
      } else {
        leashTimer = 0;
      }
    }

    // falling off the world
    for (const p of players) {
      if (!p.riding && p.pos.y < KILL_Y) {
        loseHeart("fall", p);
        if (!sm.is("playing")) return;
      }
    }

    // blob shadows follow the ground under each kid
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const blob = blobs[i];
      const g = world.groundAt(p.pos.x, p.pos.z, p.pos.y + 0.4);
      if (g && !p.riding) {
        blob.visible = true;
        blob.position.set(p.pos.x, g.y + 0.03, p.pos.z);
        const h = THREE.MathUtils.clamp(1 - (p.pos.y - g.y) * 0.07, 0.35, 1);
        blob.scale.setScalar(h);
      } else {
        blob.visible = false;
      }
    }

    // third-person camera (midpoint + separation zoom in co-op; follows the car)
    const focus = scratch.set(0, 0, 0);
    let sep = 0;
    // (taking turns at the long jump, it watches the one who is jumping)
    // (and with a Helper Star, player 1: the star is never far off)
    const only = sports?.star ?? (starOut() ? 0 : null);
    for (const p of players) {
      focus.x += p.pos.x;
      focus.y += p.pos.y;
      focus.z += p.pos.z;
    }
    focus.multiplyScalar(1 / players.length);
    if (only !== null) focus.copy(players[only].pos);
    else if (players.length > 1) {
      sep = Math.hypot(players[0].pos.x - players[1].pos.x, players[0].pos.z - players[1].pos.z);
    }
    camTarget.set(focus.x, focus.y + 1.3, focus.z);
    const flyingRide = rides.find((v) => v.group.visible && v.flies && v.occupied);
    const dist = THREE.MathUtils.clamp(CAM_DIST + sep * 0.55, CAM_DIST, 17) + (flyingRide ? 5 : launchT >= 0 ? 8 : 0);
    const cpv = Math.cos(camPitch), spv = Math.sin(camPitch);
    camDesired.set(
      camTarget.x + Math.sin(camYaw) * cpv * dist,
      camTarget.y + spv * dist,
      camTarget.z + Math.cos(camYaw) * cpv * dist,
    );
    // on a carousel horse: watch from just outside, a little behind, under the canopy's edge
    const onHorse = players.length === 1 ? carouseling.get(players[0]) : undefined;
    if (onHorse) {
      const cs = onHorse.cs, k = players[0].pos;
      const ph = Math.atan2(k.z - cs.centre.z, k.x - cs.centre.x) + 0.45;
      camTarget.set(k.x, k.y + 1.0, k.z);
      camDesired.set(cs.centre.x + Math.cos(ph) * (cs.r + 2.8), cs.centre.y + 2.1, cs.centre.z + Math.sin(ph) * (cs.r + 2.8));
    }
    // never let a building get between the camera and the kid (inside a house, the walls are cut away instead)
    if (!world.isInside(players[0].pos)) world.clipCamera(camTarget, camDesired);
    if (selfie) {
      updateSelfie(dt);
      if (selfie) selfieCamera();
    }
    if (beacon.active) beaconCamera();
    if (storm.active) stormCamera();
    if (starTrail?.here && starTrail.view(camDesired, camTarget)) cutTo = true;
    if (derby?.active) { derby.view(0, camDesired, camTarget); cutTo = true; } // (it keeps its own smoothness)
    if (cutTo) { cutTo = false; camera.position.copy(camDesired); }
    world.balloon?.clearView(camera.position, camTarget, dt);
    if (glanceT >= 0) {
      // up at the rainbow and back again, softly, over three and a half seconds
      glanceT += dt;
      const e = glanceT < 1 ? glanceT : glanceT < 2.5 ? 1 : Math.max(0, 1 - (glanceT - 2.5));
      camTarget.lerp(glanceAt, 0.8 * e * e * (3 - 2 * e));
      if (glanceT >= 3.5 || players[0].riding || !sm.is("playing")) glanceT = -1;
    }
    camera.position.lerp(camDesired, Math.min(1, dt * 9));
    if (shake > 0) {
      shake = Math.max(0, shake - dt * 1.8);
      camera.position.x += (Math.random() - 0.5) * shake * 0.5;
      camera.position.y += (Math.random() - 0.5) * shake * 0.5;
    }
    camera.lookAt(camTarget);

    // the sun follows the action, so there are shadows everywhere in the big worlds
    // (snapped to whole units: sliding it smoothly makes shadow edges shimmer)
    aimSun(camTarget.x, camTarget.y, camTarget.z);

    // a full class sends half as often, so the teacher's device isn't flooded
    if (net && ++sendTick % (remotes.size > 5 ? NET_SEND_EVERY * 2 : NET_SEND_EVERY) === 0) sendState();
  }

  const filmSave = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 60 };
  /** Bring the sunlight (and its shadows) to here, in whole steps so the edges don't shimmer. */
  function aimSun(x: number, y: number, z: number): void {
    const sx = Math.round(x / 4) * 4, sz = Math.round(z / 4) * 4, sy = Math.round(y / 4) * 4;
    sun.target.position.set(sx, sy, sz);
    sun.position.set(sx + 18, sy + 30, sz + 28);
  }

  /** The derby with two children: the screen in two halves, a cart each (player 1 on the left, like their stick). */
  const camTwo = new THREE.PerspectiveCamera(68, 1, 0.1, 800);
  const twoFrom = new THREE.Vector3(), twoAt = new THREE.Vector3(), twoMid = new THREE.Vector3(), twoSize = new THREE.Vector2();
  function drawTwo(): void {
    renderer.getSize(twoSize);
    const w = twoSize.x, h = twoSize.y, half = Math.floor(w / 2);
    camTwo.aspect = half / Math.max(1, h);
    camTwo.fov = camTwo.aspect < 0.8 ? 74 : 64; // (a tall, narrow half needs a wider eye)
    camTwo.updateProjectionMatrix();
    renderer.setScissorTest(true);
    // One set of shadows does for both halves while the carts are near each other (it is centred between
    // them); when they are far apart each half gets its own.
    derby!.view(0, twoFrom, twoAt);
    twoMid.copy(twoAt);
    derby!.view(1, twoFrom, twoAt);
    const far = twoMid.distanceTo(twoAt) > 34;
    if (!far) { twoMid.add(twoAt).multiplyScalar(0.5); aimSun(twoMid.x, twoMid.y, twoMid.z); }
    for (const k of [0, 1]) {
      derby!.view(k, twoFrom, twoAt);
      if (far) aimSun(twoAt.x, twoAt.y, twoAt.z);
      camTwo.position.copy(twoFrom);
      camTwo.lookAt(twoAt);
      renderer.setViewport(k * half, 0, half, h);
      renderer.setScissor(k * half, 0, half, h);
      renderer.shadowMap.autoUpdate = far || k === 0;
      renderer.render(scene, camTwo);
    }
    renderer.shadowMap.autoUpdate = true;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
  }

  const loop = new GameLoop({
    update: (dt) => {
      step(dt);
      input.clearActions(); // presses not consumed this step must not fire later elsewhere
    },
    render: () => {
      watchGraphics();
      if (modelsSettled && batchedFor !== world.version) {
        batchedFor = world.version;
        batcher.start([world.group]);
      }
      batcher.update();
      const film = window.__filmCam;
      if (film) {
        camera.clearViewOffset();
        filmSave.pos.copy(camera.position);
        filmSave.q.copy(camera.quaternion);
        filmSave.fov = camera.fov;
        film(camera, scene, players[0].pos);
        camera.updateProjectionMatrix();
      }
      if (derby?.split && !film && sm.is("playing")) drawTwo();
      else renderer.render(scene, camera);
      if (film) {
        camera.position.copy(filmSave.pos);
        camera.quaternion.copy(filmSave.q);
        camera.fov = filmSave.fov;
        camera.updateProjectionMatrix();
      }
      if (selfie?.snap && sm.is("playing")) {
        // the frame just drawn (no buttons on it: the HUD is HTML on top of the canvas)
        // draw it once more without the floating name tags and signs (they're sprites)
        selfie = null;
        const tags: THREE.Object3D[] = [];
        scene.traverse((o) => { if (o.visible && (((o as THREE.Sprite).isSprite && !o.userData.keepInPhoto) || o.userData.hideInPhoto)) tags.push(o); });
        for (const o of tags) o.visible = false;
        renderer.render(scene, camera);
        photo.take(renderer.domElement, sightsee ? sightsee.name.replace(/^the /, "The ") : world.def.name);
        for (const o of tags) o.visible = true;
        if (sightsee) sawSight(sightsee.name);
        sightsee = null;
      }
      // first rendered frame with the models in = the page is playable
      if (modelsSettled && !window.__GAME_READY__) {
        window.__GAME_READY__ = true;
        window.__splashDone?.();
        ads.loadingFinished();
      }
    },
  });
  loop.start();
  void ads.init(); // only does anything when the site was built with an ad provider

  function teleportToFriend(q: Player, p1: Player): void {
    // q joins p1: into the car as a passenger when p1 is driving, otherwise beside them
    if (car.group.visible && car.has(p1)) {
      if (!car.passenger) {
        car.board(q);
        return;
      }
      q.pos.set(p1.pos.x + 1.2, p1.pos.y + 0.1, p1.pos.z);
    } else if (car.group.visible && car.has(q)) {
      // q is in the car, p1 walks: bring the car-less friend in as passenger instead
      if (!car.passenger) car.board(p1);
      return;
    } else {
      q.pos.set(p1.pos.x + 1.2, p1.pos.y + 0.1, p1.pos.z);
      q.vel.set(0, 0, 0);
    }
  }

  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    fitCanvas();
  };
  window.addEventListener("resize", onResize);

  // self-check probe: scripts/verify-game.mjs uses it for direction assertions
  window.__gameProbe = () => ({ x: players[0].pos.x, y: players[0].pos.y, z: players[0].pos.z });
  // perf probe: draw calls / triangles of the last frame (used by the playtest harness)
  window.__perf = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, batch: batcher.stats(), programs: renderer.info.programs?.length ?? 0 });
  // test hook: remaining stars / portal / state name (drives the full-clear playtest)
  window.__gameDebug = () => ({
    state: sm.state,
    shine: { points: shine.points, level: shine.level, hat: profile.hat, pet: profile.pet, trail: trail.current, sparkles: trail.alive, book: shineUi.isOpen, petAt: pet.group.position.toArray() },
    garden: () => world.plots[0] ? { centre: world.plots[0].centre.toArray(), kinds: world.plots[0].kindsGrown, beds: world.plots[0].beds.map((b, i) => ({ at: b.toArray(), ...world.plots[0].info(i) })) } : null,
    gardenSkip: (ms: number) => { gardenClock.skew += ms; },
    story: () => ({ ...story.debug(storyNow()), open: storyOpen, card: storyOpen ? document.getElementById("story-title")?.textContent ?? null : null, pill: document.getElementById("hud-story")?.style.display === "none" ? null : document.getElementById("hud-story")?.textContent ?? null, arrow: document.getElementById("story-arrow")?.style.display !== "none", queue: storyQueue.length, lit: story.lit }),
    storyStep: () => story.debugStep(),
    /** Where a point `da` round from the beam lands across the screen (-1 left … 1 right). */
    // (tests: villagers who follow, help and make friends; "hurt" takes two hearts away)
    /** Test helper: could a villager walk straight from a to b ([x, y, z])? */
    derby: (k?: number, s?: number, d?: number) => {
      // (tests: put a child's cart somewhere on the track)
      if (k !== undefined && s !== undefined) derby?.put(k, s, d ?? 0);
      return derby?.debug() ?? null;
    },
    creation: () => ({ ...creation.debug(), near: creaturesNear(players[0].pos).sort((a, b) => a.d - b.d).slice(0, 5) }),
    helper: () => helper?.debug() ?? null,
    session: () => askedFor?.name ?? null,
    trail: (cmd?: string, a?: number, b?: string) => {
      // (tests: "ask" the die for a number, "set" what is on a tile)
      if (cmd === "ask" && a !== undefined) starTrail?.ask(a);
      if (cmd === "set" && a !== undefined && b) starTrail?.set(a, b as Tile);
      return starTrail?.debug() ?? null;
    },
    sports: (arg?: number | string) => {
      // (tests: a number is a long jump that has just landed; "dash,jump,stars" starts with those games)
      if (typeof arg === "number") sports?.testLand(arg);
      else if (typeof arg === "string") sports?.start(arg.split(",").filter((g): g is Game => (GAMES as string[]).includes(g)));
      return sports?.debug() ?? null;
    },
    canWalk: (a: number[], b: number[]) => !!lineOver(new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(b[0], b[1], b[2]), groundOrNull, stepOk),
    village: (cmd: string | null) => {
      if (cmd === "hurt") { hearts = Math.max(1, hearts - 2); heartGiftAt = -99; hud.setHearts(hearts, maxHearts); }
      if (cmd === "sniff" && seek?.phase === "seek") { seek.t = 36; seek.sniffAt = -99; }
      if (cmd === "visit" && !visiting.size) { forceVisit = true; lifeT = 0; } // (one already under way will do)
      if (cmd === "visits-off" || cmd === "visits-on") visitsOff = cmd === "visits-off";
      if (cmd === "birthday-rearm") birthdayArmed = true;
      if (cmd === "letters-now") { for (const l of letters) l.at = Math.min(l.at, Date.now()); mailAt = 0; }
      if (cmd === "idle-long") idleT = Math.max(idleT, 25);
      if (cmd === "sad-now") { endSad(false); startSad(players[0].pos); }
      const k = players[0].pos;
      return {
        followers: parade.followers,
        walks: parade.walks.map((w) => ({ name: w.who.def.name, mode: w.mode, at: w.pos.toArray(), home: w.home.toArray(), path: w.path.length, kid: w.pos.distanceTo(k) })),
        friends: storage.get<string[]>("friends", []).length,
        hearts, maxHearts, kidGesture: players[0].debugGesture(), cam: camera.position.toArray(),
        seek: seek ? { phase: seek.phase, t: seek.t, hiders: seek.hiders.map((h) => ({ name: h.n.def.name, spot: h.spot.toArray(), found: h.found, hidden: outOfSight(h.spot), at: h.n.p.pos.toArray() })) } : null,
        hideSeekWon: storage.get("hideSeek", 0), greeted: [...greeted],
        sniff: sniff ? { to: [sniff.x, sniff.z], found: sniff.found, on: elapsed < sniff.until } : null, pet: pet.group.position.toArray(),
        copy: copy ? { phase: copy.phase, round: copy.round, move: copy.move, got: copy.got, miss: copy.miss, note: copy.note, leaders: copy.leaders.map((n) => n.def.name), hint: document.querySelector(".hint")?.textContent ?? null } : null,
        copyGames: storage.get("copyGames", 0), lastGame,
        tag: tag ? { t: tag.t, centre: tag.centre.toArray(), runners: tag.runners.map((r) => ({ name: r.n.def.name, caught: r.caught, mode: parade.walkOf(r.n)?.mode ?? null, at: r.n.p.pos.toArray(), tired: r.chased > 5 })) } : null,
        tagGames: storage.get("tagGames", 0),
        day: dayNumber(), memory: friendMemory(), favKnown: favKnown(), friendHome: friendHomes(),
        sad: sad ? { name: sad.n.def.name, told: sad.told, at: [sad.n.p.pos.x, sad.n.p.pos.y, sad.n.p.pos.z] } : null, cheeredUp: storage.get<number>("cheeredUp", 0), sadRainbow: !!sadRainbow,
        letters: letters.length, lettersIn: letters.filter((l) => l.at <= Date.now()).length, lettersUnread: letters.filter((l) => l.at <= Date.now() && !l.read).length,
        lettersReplied: letters.filter((l) => l.reply).length, lettersThanked: letters.filter((l) => l.thanked).length,
        flowers: flowersHeld, kidBouquet: players[0].holdingBouquet,
        petTrick: pet.trickNow, petTricks: tricksKnown(), petPractice: practice()[String(profile.pet)] ?? 0,
        petNap: pet.napOn, petAsleep: pet.asleep, napZ: !!napZ,
        birthday: birthday?.def.name ?? null, balloons: balloons ? balloons.children.filter((o) => o instanceof THREE.Mesh).length : 0, birthdays: storage.get("birthdays", 0),
        said: saidLog.slice(),
        petVisit: petVisit ? { who: petVisit.n.def.name, patted: petVisit.patT >= 0 } : null, petHello: [...petHello], petPatted: [...petPatted],
        friendPlays: storage.get("friendPlays", {}), bestFriends: storage.get("bestFriends", []),
        visits: [...visiting].map(([a, b]) => ({ who: a.def.name, to: b.def.name, mode: parade.walkOf(a)?.mode ?? null, at: a.p.pos.toArray(), pal: b.p.pos.toArray(), home: [a.def.x, a.def.y, a.def.z] })),
        villagers: npcs.items.map((n) => ({ name: n.def.name, face: n.p.feeling, tag: n.tag.userData.text, at: n.p.pos.toArray(), home: [n.def.x, n.def.y, n.def.z], d: n.p.pos.distanceTo(k), can: staysPut(n) === null, away: !!n.away, gesture: n.p.debugGesture(), bouquet: n.p.holdingBouquet })),
      };
    },
    weather: (cmd: string | null) => {
      if (cmd === "soon" && world.def.showers && showerT < 0) showerAt = elapsed + 0.5;
      if (cmd === "stop") endShower();
      if (cmd === "dry") { puddleDryAt = elapsed; puddleDry = 1; }
      if (cmd?.startsWith("in:") && world.def.showers && showerT < 0) showerAt = elapsed + Number(cmd.slice(3));
      const k = players[0].pos;
      const under = npcs.items.filter((n) => n.p.underUmbrella).sort((a, b) => a.p.pos.distanceTo(k) - b.p.pos.distanceTo(k));
      const f = rainbow.foot, sea = world.def.sea;
      return {
        here: !!world.def.showers, raining: showerT >= 0, t: showerT, showerIn: showerAt >= 0 ? showerAt - elapsed : -1, mood: moodSave.on,
        fog: scene.fog instanceof THREE.Fog ? scene.fog.color.getHexString() : null,
        bg: scene.background instanceof THREE.Color ? scene.background.getHexString() : null, rain: showerRain.mesh.visible,
        villagers: npcs.items.filter((n) => !n.fallen).length, umbrellas: under.length,
        near: under[0] ? { at: under[0].p.pos.toArray(), over: under[0].p.umbrellaOverHead() } : null,
        rainbow: { out: rainbow.out, found: rainbow.found, foot: f.toArray(), land: sea === undefined || f.y > sea + 0.2 },
        puddles: puddles.debug().map((q) => ({ ...q, land: sea === undefined || q.at[1] > sea + 0.2 })),
        kidUmbrella: players[0].underUmbrella, kidUmbrellaOver: players[0].umbrellaOverHead(), clouds: cloudK,
        villager: npcs.items.length ? npcs.items.reduce((a, b) => (b.p.pos.distanceTo(k) < a.p.pos.distanceTo(k) ? b : a)).p.pos.toArray() : null,
      };
    },
    storm: () => ({ active: storm.active, pending: stormPending, t: storm.t, spread: storm.spread(), bg: scene.background instanceof THREE.Color ? scene.background.getHexString() : null }),
    beaconAhead: (da: number) => {
      const o = beacon.origin, a = beacon.angle + da;
      return arrowV.set(o.x + Math.sin(a) * 20, world.def.sea ?? 0, o.z + Math.cos(a) * 20).project(camera).x;
    },
    beacon: () => ({ active: beacon.active, origin: beacon.origin.toArray(), total: storage.get("beaconTotal", 0), home: beacon.home, time: beacon.time, angle: beacon.angle, out: beacon.out, boats: beacon.debug(), fogFar: scene.fog instanceof THREE.Fog ? scene.fog.far : null, best: storage.get("beaconBest", 0), sun: sun.intensity }),
    lostBoat: () => ({ active: lostBoat.active, state: lostBoat.state, at: lostBoat.pos.toArray(), deck: lostBoat.deck.toArray(), skipper: npcs.items.find((n) => n.def.boat)?.p.pos.toArray() ?? null, thanked: storage.get("skipperThanks", false) }),
    storyNote: (e: { e: "job"; id: string } | { e: "quest"; id: string } | { e: "flowers" } | { e: "clear" }) => story.note(e),
    city: () => ({ action: useInReach()?.label ?? null, shops: world.shops.map((o) => ({ sign: o.sign, at: o.at.toArray() })), flights: pigeons.flights, feeding: pigeons.feeding, flowers: flowersHeld, hearts, speedT: players[0].speedT, jumpT: players[0].jumpT, bigT: players[0].bigT, floatT: players[0].floatT }),
    wear: (kind: GiftKind, i: number) => wearGift(shine.gift(kind, i) ?? { kind, index: i, icon: "", name: "" }),
    eyes: { me: players[0].debugEyesShut(), myBlinks: players[0].debugBlinks(), villagers: npcs.items.slice(0, 12).map((n) => ({ name: n.def.name, x: n.p.pos.x, z: n.p.pos.z, shut: n.p.debugEyesShut(), blinks: n.p.debugBlinks() })) },
    levelIdx,
    toasts: hud.toastLog.slice(),
    soundOff: audio.suspended,
    px: players[0].pos.x, py: players[0].pos.y, pz: players[0].pos.z,
    facing: players[0].facing,
    idle: { t: +idleT.toFixed(2), turning: idleTurn !== null, count: idleCount },
    gfx: { pref: gfxPref, tier: gfxTier, simple: gfxTier === "simple", ratio: renderer.getPixelRatio(), shadow: sun.shadow.mapSize.x },
    p2x: players[1]?.pos.x ?? 0, p2y: players[1]?.pos.y ?? 0, p2z: players[1]?.pos.z ?? 0,
    camYaw,
    players: players.length,
    canJump: players[0].canJump,
    stars: stars.items.filter((s) => !s.taken).map((s) => ({ x: s.base.x, y: s.base.y, z: s.base.z })),
    portal: { x: world.portalPos.x, y: world.portalPos.y, z: world.portalPos.z },
    portalUnlocked: world.portalUnlocked,
    hearts,
    coins: coinCount,
    buddies: buddies.active.map((b) => b.type),
    chestsOpened: chests.items.filter((c) => c.opened).length,
    car: car.group.visible
      ? { x: car.pos.x, y: car.pos.y, z: car.pos.z, occupied: car.occupied }
      : null,
    onGround: players[0].onGround,
    slimes: slimes.items.filter((s) => s.alive).map((s) => ({ x: s.group.position.x, z: s.group.position.z })),
    remotes: remotes.size,
    friends: [...remotes.values()].map((r) => ({ act: ACTS[r.a], car: !!r.car?.group.visible, seated: r.p.seated, cheered: r.yayAt > 0, tag: r.shownA })),
    props: { cones: props.conesKnocked, boxes: props.boxesSmashed },
    heli: heli.group.visible ? { x: heli.pos.x, y: heli.pos.y, z: heli.pos.z, occupied: heli.occupied } : null,
    rings: rings.passed,
    food: foods.items.filter((f) => !f.taken).length,
    foodAt: foods.items.filter((f) => !f.taken).map((f) => [+f.base.x.toFixed(2), +f.base.y.toFixed(2), +f.base.z.toFixed(2)]),
    verse: gateVerse(),
    lesson: { refs: lessonVerses().map((v) => v.ref), done: [...doneNow], room: roomPicks !== null, host: classHost, on: plan.on, link: linkPlan !== null },
    board: boardRows(),
    scrolls: scrolls.items.map((sc) => ({ x: sc.pos.x, y: sc.pos.y, z: sc.pos.z, ref: LIBRARY[sc.verse].ref })),
    scrollsFound: scrollsFound.size,
    places: [...places],
    station: world.stationPos ? { x: world.stationPos.x, z: world.stationPos.z } : null,
    unlockPlaces: () => { for (const l of LEVELS) if (l.station) places.add(l.name); },
    song: audio.playingSong,
    bank,
    owned: [...owned],
    jobTarget: jobs.id === "pizza" && jobs.left[0]?.npc ? { name: jobs.left[0].npc, x: jobs.left[0].x, z: jobs.left[0].z } : null,
    job: jobs.id ? {
      id: jobs.id, label: jobs.label(), reporting: jobs.reporting,
      left: jobs.left.map((t) => ({ x: t.x, y: t.y, z: t.z, npc: t.npc, ride: t.ride, hold: t.hold })),
    } : null,
    jobsDone,
    traffic: traffic.cars.map((c) => ({ x: c.group.position.x, z: c.group.position.z, v: c.v })),
    herds: herds.positions(),
    quest: quests.label(),
    use: useInReach()?.label ?? null,
    canMount: mountInReach()?.what ?? null,
    sights: world.photoSpots.map((o) => ({ name: o.name, x: o.at.x, y: o.at.y, z: o.at.z })),
    sightsSeen: [...sights],
    bikes: bikes.filter((c) => c.group.visible).map((c) => ({ x: c.pos.x, y: c.pos.y, z: c.pos.z, speed: c.speed, ridden: c.driver !== null })),
    scooters: scooters.filter((c) => c.group.visible).map((c) => ({ x: c.pos.x, y: c.pos.y, z: c.pos.z, speed: c.speed, ridden: c.driver !== null })),
    questHome: quests.homeCount,
    questTargets: () => quests.debugTargets(),
    questHomeSpot: quests.homeSpot,
    questGiver: quests.giver,
    mounts: [...mounts.values()].map((m) => (typeof m === "string" ? m : `ferris ${m.cab} ${m.turned.toFixed(2)}${m.down ? " down" : ""}`)),
    kid: { x: players[0].pos.x, y: players[0].pos.y, z: players[0].pos.z, riding: players[0].riding },
    gaits: gaitInfo(),
    npcBoxes: () => npcs.items.slice(0, 4).map((n) => {
      const b = new THREE.Box3().setFromObject(n.p.group, true);
      let meshes = 0, skinned = 0;
      const sk: unknown[] = [];
      n.p.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) meshes++;
        const m = o as THREE.SkinnedMesh;
        if (m.isSkinnedMesh) {
          skinned++;
          const bb = new THREE.Box3().setFromObject(m, true);
          const mat = m.material as THREE.MeshStandardMaterial;
          sk.push({ mat: mat.name, vis: m.visible && mat.visible, op: mat.opacity, side: mat.side, color: mat.color.getHexString(), bones: m.skeleton.bones.length,
            ws: m.getWorldScale(new THREE.Vector3()).toArray().map((v) => +v.toExponential(2)), min: bb.min.toArray().map((v) => +v.toFixed(2)), max: bb.max.toArray().map((v) => +v.toFixed(2)), bindMode: m.bindMode });
        }
      });
      const acc = n.p.group.getObjectByName("headAcc");
      const head = n.p.group.getObjectByName("Head");
      if (acc && head) return { name: n.def.name, acc: acc.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)), head: head.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)), hatKids: acc.children.length };
      if (sk.length) return { name: n.def.name, sk: sk.length };
      return { name: n.def.name, min: b.min.toArray().map((v) => +v.toFixed(2)), max: b.max.toArray().map((v) => +v.toFixed(2)), meshes, skinned };
    }),
    gaitTrace,
    levelDef: (i: number) => LEVELS[i],
    heads: () => [...players.map((p) => ['kid', p.debugHeadYaw()] as const), ...npcs.items.map((n) => [n.def.name, n.p.debugHeadYaw()] as const)],
    move: players[0].debugMove(),
    feet: players[0].debugFeet(),
    handOut: players[0].debugHandOut(),
    gesture: players[0].debugGesture(),
    kite: kites.height(players[0], players[0].pos),
    balloonSolid: world.balloon?.solid ?? 1,
    balloon: world.balloon ? { state: world.balloon.state, p: +world.balloon.progress().toFixed(3), x: world.balloon.base.x, z: world.balloon.base.z } : null,
    mounted: mounts.get(players[0]) ?? null,
      play: {
        swings: world.swings.filter((w) => w.play).map((w) => ({ pivot: w.pivot.toArray(), rope: w.rope })),
        slides: world.slides.filter((x) => x.play).map((x) => ({ board: x.board.toArray(), end: x.path.getPointAt(1).toArray() })),
        roundabouts: world.roundabouts.map((r) => ({ centre: r.centre.toArray(), angle: r.angle, spin: r.spin })),
        seesaws: world.seesaws.map((x) => ({ seat: x.seat.toArray(), tilt: x.tilt })),
        laps: spinning.get(players[0])?.laps ?? 0,
        ups: seesawing.get(players[0])?.ups ?? 0,
        zip: { ziplines: world.ziplines.map((z) => ({ board: z.board.toArray(), end: z.path.getPointAt(1).toArray(), ready: z.ready() })), riding: zipping.has(players[0]) ? zipping.get(players[0])!.s / zipping.get(players[0])!.zl.len : null },
        splash: { pads: world.splashPads.map((sp) => ({ centre: sp.centre.toArray(), button: sp.button.toArray(), jets: sp.jets.map((j) => [j.x, j.z, j.h]), boosted: sp.boosted() })), wet: wetHits },
        tree: world.treehouses.map((t) => ({ foot: t.stepsFoot.toArray(), deck: t.deck.toArray(), lookout: t.lookout.toArray(), pole: t.pole.top.toArray(), bottom: t.pole.bottom.toArray() })),
        poling: poling.has(players[0]) ? poling.get(players[0])!.y : null,
        band: world.bandstands.map((b) => ({ centre: b.centre.toArray(), instruments: b.instruments.map((i) => ({ kind: i.kind, at: i.at.toArray(), label: i.label })) })),
        bandPlaying: playing ? playing.k : null, bandPlayed: [...played], bandDone,
        carousel: world.carousels.map((c) => ({ centre: c.centre.toArray(), r: c.r, angle: c.angle, spin: c.spin, riders: c.riders, seats: Array.from({ length: c.horses }, (_, i) => c.seat(i, new THREE.Vector3()).toArray()) })),
        riding: carouseling.has(players[0]) ? { h: carouseling.get(players[0])!.h, laps: carouseling.get(players[0])!.laps } : null,
        carouselStars,
        easel: world.easels.map((e) => ({ spot: e.spot.toArray(), canvas: e.canvasAt.toArray() })),
        painting: { open: paint.open, first: paintedFirst },
        kennel: world.kennels.map((kn) => ({ basket: kn.basket.toArray(), door: kn.door.toArray(), stick: fetchStick.phase, lying: fetchStick.lyingAt?.toArray() ?? null, landing: fetchStick.landing.toArray(), biscuit: biscuit.group.position.toArray(), pet: pet.active ? pet.group.position.toArray() : null, fetches, done: fetchDone })),
        skipping: world.skippers.map((sk) => ({ pile: sk.pile.toArray(), dir: sk.dir, busy: sk.busy, touches: sk.touches, best: skipBest, throws: skipThrows, done: skipDone })),
        daily: daily ? { day: daily.plan.day, tasks: daily.card(), surprise: daily.plan.surprise, found: daily.surpriseFound, complete: daily.complete, stars: daily.stars, kindness: daily.kindness?.id ?? null, kind: daily.kindDone, kindDays: daily.kindDays, bottle: bottle ? { at: bottle.at.toArray(), opened: bottle.opened } : null } : null,
        pottery: world.potteries.map((ph) => ({ seat: ph.seat.toArray(), wheel: ph.wheel.toArray(), next: ph.next, busy: ph.busy, made: ph.made, done: potDone })),
        turtles: world.turtleNests.map((tn) => ({ centre: tn.centre.toArray(), stage: tn.stage, brushed: tn.brushed, saved: tn.saved, total: tn.total, log: tn.log.toArray(), gull: tn.gull.toArray(), turtles: tn.turtles().map((t) => ({ at: t.at.toArray(), state: t.state })), done: turtlesDone }))[0] ?? null,
        dolphins: world.dolphinPods.map((dp) => ({ list: dp.dolphins.map((d) => ({ at: d.at.toArray(), leaping: d.leaping })), seen: dolphinsSeen }))[0] ?? null,
        train: world.trains.map((tr) => ({ stations: tr.stations.map((st) => ({ name: st.name, platform: st.platform.toArray(), board: st.board.toArray(), bell: st.bell.toArray() })), at: tr.stoppedAt(), engine: tr.engine.toArray(), phase: tr.phase(), cycle: tr.cycle, standing: tr.standing, riding: [...trainRiding.values()].map((v) => v.seat), done: trainDone, shift: (sec: number) => { tr.shift += sec; } }))[0] ?? null,
        hens: world.henHouses.map((hh) => ({ centre: hh.centre.toArray(), bucket: hh.bucket.toArray(), nest: hh.nest.toArray(), eggs: hh.eggs.map((e) => e.at.toArray()), found: hh.found, hatchReady: hh.hatchReady, chicks: hh.chicks, grain: hh.grain, hens: hh.hens, done: eggsDone })),
        goat: world.goatPens.map((gp) => ({ centre: gp.centre.toArray(), at: gp.goat.toArray(), next: gp.next, busy: gp.busy, had: gp.had, onTop: gp.onTop, done: goatDone })),
        apiary: world.apiaries.map((ap) => ({ hive: ap.hive.toArray(), stand: ap.stand.toArray(), next: ap.next, calm: ap.calm, jars: ap.jars, bees: ap.bees, done: honeyDone })),
        meadow: world.meadows.map((bm) => ({ centre: bm.centre.toArray(), jar: bm.jar.toArray(), inJar: [...bm.inJar], flies: bm.where, done: flutterDone })),
        boats: world.paperBoats.map((pb) => ({ table: pb.table.toArray(), flag: pb.flag.toArray(), afloat: pb.afloat, boat: pb.boat.toArray(), soggy: pb.soggy, done: boatDone })),
        fireflies: fireflies?.count ?? 0,
        rockPool: world.rockPools.map((rp) => ({ centre: rp.centre.toArray(), peeks: rp.peeks.map((v) => v.toArray()), under: rp.under, found: [...rp.found], up: rp.peeks.map((_, i) => rp.isUp(i)), crabs: rp.crabs, done: poolDone })),
        campfire: world.campfires.map((cf) => ({ centre: cf.centre.toArray(), tin: cf.tin.toArray(), toasting: toaster.active, t: toaster.t, grade: toaster.grade, onFire: toaster.onFire, golden, done: campDone })),
        lemonade: world.lemonadeStands.map((ls) => ({ seller: ls.seller.toArray(), front: ls.front.toArray(), level: ls.level, waiting: lemonQueue?.waiting?.name ?? null, served: lemonQueue?.served ?? 0, kids: lemonQueue?.where ?? [], done: lemonDone })),
        hopscotch: world.hopscotches.map((h) => ({ centre: h.centre.toArray(), start: h.start.toArray(), spots: h.spots.map((v) => v.toArray()), next: hopNext, done: hopDone, times: hopsDone })),
        orchard: world.orchards.map((o) => ({ trees: o.trees.map((t) => t.toArray()), cart: o.cart.toArray(), onTree: o.trees.map((_, i) => o.onTree(i)), fallen: o.fallen(), inCart: o.inCart, carrying: applesCarried, done: orchardDone })),
        goal: world.goals.map((gl) => ({ mouth: gl.mouth.toArray(), spot: gl.spot.toArray(), scored: goalsScored })),
        skittles: world.skittleAlleys.map((sk) => ({ start: sk.start.toArray(), head: sk.head.toArray(), standing: sk.standing(), pins: sk.pins(), strikes, best: bestRoll })),
        balls: props.ballList().map((b) => ({ at: b.pos.toArray(), home: b.home.toArray(), speed: Math.hypot(b.vel.x, b.vel.z) })),
        snow: world.snowCorners.map((sc) => ({ centre: sc.centre.toArray(), spot: sc.spot.toArray(), stage: sc.stage, done: snowDone })),
        maze: world.mazes.map((m) => ({ entrance: m.entrance.toArray(), goal: m.goal.toArray(), route: m.route.map((v) => [v.x, v.z]), done: mazeDone })),
        pond: world.ponds.map((o) => ({ centre: o.centre.toArray(), r: o.r, ducks: o.ducks().map((v) => [v.x, v.z]), eating: o.eating(), feeds: duckFeeds })),
        bubbles: { tubs: world.bubbleTubs.map((b) => b.toArray()), floating: soap.count, popped: soap.popped, at: soap.positions() },
        sliding: sliding.has(players[0]),
        kid: { riding: players[0].riding, seated: players[0].seated, stand: players[0].standRide },
      },
    handHead: players[0].debugHandHead(),
    dust: dust.active(),
    prints: prints.count,
    setBank: (n: number) => {
      bank = n;
      storage.set("bank", bank);
      hud.setCoins(bank);
    },
    shipsSunk: fleet.sunk,
    shipsAfloat: fleet.afloat,
    placeBoat: (x: number, z: number, heading: number) => {
      boat.pos.set(x, boat.seaY, z);
      boat.heading = heading;
      boat.speed = 0;
      camYaw = heading + Math.PI;
    },
    big: players[0].group.scale.x,
    boat: boat.group.visible
      ? { x: boat.pos.x, y: boat.pos.y, z: boat.pos.z, occupied: boat.occupied }
      : null,
    npcsMet: npcs.metCount,
    inside: world.isInside(players[0].pos),
    pet: pet.active ? { x: pet.group.position.x, y: pet.group.position.y, z: pet.group.position.z } : null,
    carSpeed: car.speed,
    carVy: (car as unknown as { vy: number }).vy,
    placeHeli: (x: number, y: number, z: number, heading: number) => {
      heli.pos.set(x, y, z);
      heli.heading = heading;
      heli.speed = 0;
      camYaw = heading + Math.PI;
    },
    /** A finished activity's reward (online friends see a cheer). */
    reward: (n: number) => earn(n),
    warp: (x: number, z: number, near?: number) => {
      const y = world.groundAt(x, z, near ?? 50)?.y ?? 0;
      players[0].respawn(x, y, z);
      players[0].invuln = 0;
    },
    castleFun: () => ({
      thrones: world.thrones.map((t) => ({ seat: t.seat.toArray(), facing: t.facing })),
      rings: world.tilt?.centres ?? [], passed: world.tilt?.passed ?? 0,
      hat: players[0].hat_, seated: players[0].seated, big: players[0].group.scale.x, facing: players[0].facing, horse: herds.nearestRide(players[0].pos)?.toArray() ?? null,
      slides: world.slides.map((sl) => ({ board: sl.board.toArray(), end: sl.path.getPointAt(1).toArray(), len: sl.path.getLength() })),
      sliding: sliding.has(players[0]) ? sliding.get(players[0])!.s / sliding.get(players[0])!.len : null,
      fireworks: world.fireworks.map((f) => f.pos.toArray()),
      armour: world.armours.map((a) => a.pos.toArray()),
      stones: world.chimes[0]?.stones.map((v) => v.toArray()) ?? [],
      songAt,
      keys: world.treasures[0]?.keys.map((k) => k.toArray()) ?? [],
      found: keysFound.size,
      chest: world.treasures[0]?.chest.toArray() ?? null,
      opened: chestOpened,
      peacocks: world.peacocks[0]?.pos.map((q) => q.toArray()) ?? [],
      bouncy: world.bouncies.map((b) => ({ min: b.min.toArray(), max: b.max.toArray() })),
      catapults: world.catapults.map((c) => ({ pos: c.pos.toArray(), raft: c.raft.toArray(), aim: c.aim.toArray() })),
      catHits,
      bounces: bounceRun.get(players[0])?.n ?? 0,
      oven: world.ovens[0] ? { pos: world.ovens[0].pos.toArray(), baking: world.ovens[0].baking(), ready: world.ovens[0].ready() } : null,
      buds: world.gardens[0]?.buds.map((b) => b.toArray()) ?? [],
      bloomed: world.gardens[0]?.bloomed() ?? 0,
      swing: world.swings[0] ? { pivot: world.swings[0].pivot.toArray(), rope: world.swings[0].rope } : null,
      swinging: swinging.has(players[0]),
      guide: guideId,
      season: world.seasonals[0] ? { kind: world.seasonals[0].kind, spot: world.seasonals[0].spot?.toArray() ?? null, eggs: world.seasonals[0].eggs.map((e) => e.toArray()), found: eggsFound.size, lit: treeLit } : null,
      fishing: world.fishings[0] ? { pos: world.fishings[0].pos.toArray(), state: world.fishings[0].state(), kinds: fishKinds.size } : null,
      sandcastle: world.sandcastles[0] ? { pos: world.sandcastles[0].pos.toArray(), stage: world.sandcastles[0].stage(), washing: world.sandcastles[0].washing() } : null,
      theatre: world.theatres[0] ? { pos: world.theatres[0].pos.toArray(), scene: world.theatres[0].scene(), story: world.theatres[0].story() } : null,
    }),
    dragon: () => {
      const d = world.dragon;
      if (!d) return null;
      const p = d.group.position;
      return { state: d.state, x: p.x, y: p.y, z: p.z, perch: d.perch.toArray(), bells: world.bells.map((b) => b.pos.toArray()) };
    },
    viewClear: (from: number[], to: number[]) => {
      const a = new THREE.Vector3().fromArray(from), b = new THREE.Vector3().fromArray(to);
      const dir = b.clone().sub(a);
      const far = dir.length();
      const ray = new THREE.Raycaster(a, dir.normalize(), 0, far);
      // scenery only: people and animals (skinned), sprites and hidden things don't count
      const meshes: THREE.Object3D[] = [];
      scene.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o); });
      const hit = ray.intersectObjects(meshes, false)[0];
      return hit ? hit.distance : Infinity;
    },
    npcPose: (name: string, speed: number, ride = false) => {
      const n = npcs.items.find((i) => i.def.name === name);
      if (!n) return null;
      if (ride) {
        const h = herds.positions().filter((a) => /horse|donkey|alpaca/.test(a.kind)).reduce<{ x: number; z: number } | null>((best, a) =>
          !best || Math.hypot(a.x - n.p.pos.x, a.z - n.p.pos.z) < Math.hypot(best.x - n.p.pos.x, best.z - n.p.pos.z) ? a : best, null);
        if (h) n.p.pos.set(h.x, n.p.pos.y, h.z);
        if (!herds.mount(n.p, 3)) return null;
      }
      npcs.posed.set(name, { speed, ride });
      return { x: n.p.pos.x, y: n.p.pos.y, z: n.p.pos.z };
    },
    placeCar: (x: number, z: number, heading: number) => {
      car.pos.set(x, world.groundAt(x, z, 50)?.y ?? 0, z);
      car.heading = heading;
      car.speed = 0;
      camYaw = heading + Math.PI;
    },
    /** The tallest wall, fence or building at (x, z), or null if it's open (for placing things). */
    solidAt: (x: number, z: number) => {
      let top: number | null = null;
      for (const s of world.solids) if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ && (s.minY ?? 0) < 2) top = Math.max(top ?? -99, s.topY); // (overhead ones leave the ground open)
      return top;
    },
    groundAt: (x: number, z: number) => {
      const g = world.groundAt(x, z, players[0].pos.y + 0.4);
      return g ? g.y : null;
    },
  });

  session = {
    dispose: () => {
      disposed = true;
      leaveOnline();
      for (const b of bubbles) b.clear();
      loop.stop();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", cloudAway);
      input.dispose();
      pads.dispose();
      backGuard.dispose();
      window.removeEventListener("pointerup", armBack);
      window.removeEventListener("keyup", armBack);
      audio.dispose();
      hud.dispose();
      shineUi.dispose();
      trail.dispose();
      particles.dispose();
      stars.dispose();
      pickups.dispose();
      rings.dispose();
      fleet.dispose();
      jobs.dispose();
      traffic.dispose();
      scrolls.dispose();
      skyEnv?.dispose();
      pmrem.dispose();
      blobGeo.dispose();
      blobMat.dispose();
      blobTex.dispose();
      batcher.clear();
      scene.remove(batcher.group);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const m = o.material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else m.dispose();
        }
      });
      renderer.dispose();
      delete window.__gameProbe;
      delete window.__perf;
      delete window.__gameDebug;
      window.__GAME_READY__ = false;
    },
  };
}

export function stopGame(): void {
  session?.dispose();
  session = null;
}
