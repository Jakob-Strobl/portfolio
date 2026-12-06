/**
 * Reindeer Roundup's rules, with no drawing and no clock of their own: `stepRoundup` moves the yard on by one sixtieth
 * of a second from the player's input. The same seed and the same inputs always give the same run, so a run can be
 * tested, replayed or filmed frame by frame.
 *
 * A run is one yard after another (see `level.ts`). Filling the stable clears a level and earns a medal for the time
 * it took; the bell then opens the next yard, and the score carries on.
 *
 * Santa has three hearts. A cookie eaten costs one, and so does being run down by a startled deer; a cookie eaten with
 * a glass of milk in hand gives one back. With none left the run is over. Cookies, carrots and milk all come over the
 * fence. A carrot on the ground draws the deer to it. Presents can hold points, a carrot, milk, a heart, or a string
 * of lights for the one tree in the yard that nobody has dressed.
 *
 * Every yard after the first is wider than the screen, and all are longer; the screen follows Santa about. They have
 * drifts of deep snow, which slow everyone down; ice, which nobody can turn or stop on; a wind that gusts across and
 * pushes whatever is not nailed down, cookies included; and streams, which have to be gone round, or over by a
 * bridge.
 *
 * And they have ledges: raised ground with a rock face. A reindeer can leap up or off one if it is going anywhere in
 * earnest: away from Santa or the bell, or after a carrot. Santa uses the ramps. A ledge with no ramp is small enough
 * for the bell to carry across it from the ground.
 *
 * Every yard of the game has one stable, which holds the herd. A yard made with two or three has none that holds it
 * all: once one is full its gate shuts, and the rest of the herd has to be walked to another. A full stable is as
 * good as banked: the bell cannot empty it, though a belch still may.
 */

import { featById } from "./feats";
import { DEER_KINDS, deerKind, NAMED_KINDS } from "./kinds";
import {
  againstLedge,
  clamp,
  crossesOpenWater,
  deerCanStand,
  distance,
  GATE,
  GATE_MOUTH,
  gateMouth,
  inYard,
  isClearLine,
  isOpenWater,
  LEDGE_FACE,
  ledgeAt,
  type Level,
  makeLevel,
  onLedge,
  sameLevel,
  type Pen,
  penAt,
  type Point,
  type Prop,
  STABLE,
  type Stables,
  STALLS,
  stallsOf,
  STEP_SECONDS,
  surfaceAt,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  YARD_TOP,
} from "./level";
import { PortableMath } from "./portable-math";

export { GATE, GATE_MOUTH, type Level, type Point, STABLE, STALLS, STEP_SECONDS, YARD_TOP };

/** Tuning. Speeds are pixels a second; the screen is 160 pixels wide, and a yard is wider. */
export const TUNING = {
  santaSpeed: 48,
  /** A deer starts to edge away once Santa is this close... */
  fearRadius: 38,
  /** ...and is at full trot by the time he is this close. */
  fearNear: 9,
  deerWalk: 10,
  /** A little faster than Santa, so a pushed deer keeps a few steps ahead instead of being run over. */
  deerTrot: 56,
  /**
   * How far the bell carries: a little under a third of the screen. Penned deer inside it bolt back out of their
   * stable, unless it is full and its gate shut.
   */
  bellRadius: 48,
  bellCooldown: 1,
  hurrySpeed: 96,
  hurrySeconds: 0.9,
  /** A rung deer veers off the line away from Santa by an angle between these, to either side (radians). */
  scatterMin: 0.25,
  scatterMax: 0.75,
  spookSpeed: 104,
  /** A calm deer at the gate's mouth wanders in on its own: the hay is right there. */
  gatePull: 18,
  /** A cookie on the snow takes Santa over once he is this close: nearly treading on it. */
  cookieLure: 14,
  /** The first cookie comes over the fence between these many seconds into a run, and another every so often. */
  cookieFirst: [8, 15],
  cookieEvery: [9, 15],
  /** No more than this many lie in the yard at once. */
  cookieMax: 3,
  /** The odds, for each deer in the stable, that the belch sends it back out. */
  belchEscape: 0.5,
  /** How far the belch carries to loose deer. Further than the bell. */
  belchRadius: 72,
  /** A deer that follows another does so from this far off, at this pace, until it is this close. */
  flockReach: 64,
  flockPace: 13,
  flockGap: 17,
  hearts: 3,
  /** Santa picks up what he walks this close to. He carries one glass of milk and a few carrots. */
  pickupReach: 8,
  carrotMax: 3,
  /** No more than this many carrots and glasses lie in the yard waiting to be picked up. */
  pickupMax: 2,
  /** A carrot on the snow draws every loose deer within this far, at this pace, and lasts this long once one is at it. */
  carrotReach: 58,
  carrotPace: 30,
  carrotSeconds: 3.5,
  /** A dashing deer flattens Santa if it passes this close at this speed or more. A deer he is only walking never does. */
  trampleReach: 7,
  trampleSpeed: 60,
  /** How long he lies flat, and how long after getting up nothing else can flatten him. */
  flatSeconds: 1,
  safeSeconds: 2,
  /** How quickly a body's pace comes round to what it wants: on snow at once, on ice hardly at all. */
  gripSnow: 10,
  gripIce: 1.5,
  /** How much of its pace a body keeps in a drift of deep snow. */
  driftPace: 0.55,
  /** A gust blows this long, after a warning this long, with a lull between gusts of somewhere in this range. */
  gustSeconds: 2.6,
  gustWarning: 0.8,
  gustLull: [5, 8],
  /** A deer going at least this fast knocks a snowman over, and stands dazed this long after. */
  snowmanSpeed: 60,
  dazedSeconds: 1.4,
  /** In the snowman's hat, for this long, loose deer within this reach walk after Santa and stop this close. */
  hatSeconds: 10,
  hatReach: 84,
  hatPace: 42,
  hatGap: 14,
  /** How fast a gust at full strength carries Santa, a deer, and a cookie on the snow. On ice, more. */
  gustSanta: 17,
  gustDeer: 13,
  gustCookie: 9,
  gustOnIce: 1.7,
  /** Santa carries this many strings of lights at most, and can reach a bare tree from this far off to dress it. */
  lightsMax: 2,
  lightsReach: 22,
} as const;

/** How the cookie gag is timed, in seconds. */
export const COOKIE_TIMING = {
  flight: 1.25,
  firstBounce: 0.28,
  secondBounce: 0.18,
  /** Santa stares at it this long before his feet take him over. */
  stare: 0.35,
  eat: 1.2,
  bites: [0.2, 0.55, 0.9],
  /** The quiet beat. */
  beat: 0.8,
  /** From the first of the belch until the pad works again: not long. */
  belch: 0.25,
  /** How long the word for it hangs over him, wherever he walks meanwhile. */
  bubble: 1.3,
  /** With milk in hand there is no belch: a long drink instead, and a moment of contentment. */
  sip: 0.9,
  content: 1,
  /** How long he stands appalled afterwards; he can be walked again at once. */
  aghast: 1,
} as const;

export type Medal = "gold" | "silver" | "bronze";

export const SCORING = {
  snowman: 250,
  medal: { gold: 500, silver: 250, bronze: 100 },
  /** For every whole second under the silver time. */
  second: 10,
  /** A cookie eaten properly, with milk. */
  milk: 200,
  /** What a present may have in it, when it is points. */
  present: [150, 250, 400],
  /** A string of lights put on a bare tree. */
  lights: 400,
} as const;

/** How long a cleared level's card is up before the bell opens the next yard, in seconds. */
export const CARD_SECONDS = 0.9;
/** How long a line of news stays at the top of the screen. */
export const TOAST_SECONDS = 2;

export type Facing = "up" | "down" | "left" | "right";

export type RoundupInput = {
  /** Which way Santa walks, each from -1 to 1. Half a push is half speed. */
  x: number;
  y: number;
  /**
   * The action button was pressed on this step: it rings the bell, or uses what he has in hand instead: puts a carrot
   * down, or strings lights on a bare tree.
   */
  bell: boolean;
  /** The second button was pressed on this step: it swaps what he has in hand, the bell for a carrot or the lights. */
  swap?: boolean;
};

export const NO_INPUT: RoundupInput = { x: 0, y: 0, bell: false };

/** Sounds and moments the rules report, for the speaker and for tests. */
export type RoundupEvent =
  | "bell"
  | "bell-wait"
  | "penned"
  | "spooked"
  | "dash"
  | "cleared"
  | "next"
  | "over"
  | "swap"
  | "toss"
  | "pickup"
  | "drop"
  | "nibble"
  | "sip"
  | "ahh"
  | "heart"
  | "hurt"
  | "trample"
  | "gust"
  | "crash"
  | "feat"
  | "present"
  | "lights"
  | "hat"
  | "hat-off"
  | "cookie"
  | "land"
  | "leap"
  | "alight"
  | "spot"
  | "catch"
  | "munch"
  | "belch"
  | "scatter";

export type Deer = Point & {
  /** Which kind of deer it is: see `kinds.ts`. */
  kind: string;
  /** Seconds left of seeing stars, after running into a snowman. */
  dazed: number;
  /** Somewhere in its own stride, so two deer of a weaving kind don't weave in step. */
  quirk: number;
  vx: number;
  vy: number;
  facing: Facing;
  /** `free` in the yard; `penned` in the stable; `spooked` back out of the stable by the bell or a belch. */
  mode: "free" | "penned" | "spooked";
  /** Which stable it is in, by its place in the level's list, and which stall of it; -1 out in the yard. */
  pen: number;
  stall: number;
  /** Seconds of bell-driven dash left, and which way. */
  hurry: number;
  hurryX: number;
  hurryY: number;
  /** Seconds until it next changes its mind about wandering, and which way it ambles meanwhile. */
  idle: number;
  wanderX: number;
  wanderY: number;
  /** Seconds it has been pressed against something with nowhere to go. */
  stuck: number;
  /** Where a spooked deer runs, in order, and how fast. */
  path: Point[];
  speed: number;
  /** Seconds of startle left: a "!" over its head. */
  alarm: number;
  /** How far it has walked, for its legs. */
  stride: number;
  moving: boolean;
  /** It has been walked in once this level, and has paid for it: getting out and coming back earns nothing more. */
  scored: boolean;
  /** It has its nose in a carrot. */
  eating: boolean;
  /** In the air: where it took off and where it lands, and how many seconds into the leap. */
  leap?: { fromX: number; fromY: number; toX: number; toY: number; t: number };
};

export type Santa = Point & {
  /** His pace. On snow it is whatever the pad says; on ice it has a mind of its own. */
  vx: number;
  vy: number;
  facing: Facing;
  stride: number;
  moving: boolean;
  bellCooldown: number;
  pose: "walk" | "spot" | "eat" | "full" | "belch" | "aghast" | "sip" | "content" | "flat" | "cheer";
  /** Seconds of standing appalled left. */
  aghast: number;
  /** Seconds the belch's speech bubble has left. It follows him once he can walk again. */
  burp: number;
  /** Seconds he has left to lie flat after a deer ran him down, and seconds until another can. */
  flat: number;
  safe: number;
};

/** Something that came over the fence and is in the air or on the snow. */
type Toss = Point & {
  /** Seconds into the phase. */
  t: number;
  /** Height off the ground. */
  z: number;
  from: Point;
  to: Point;
};

/** A carrot, a glass of milk or a present for Santa to pick up, or the hat a snowman has lost. */
export type Pickup = Toss & { phase: "sail" | "rest" } & (
    { kind: "carrot"; left: number } | { kind: "milk" | "hat" | "present" }
  );

/** A carrot's position and how many seconds of eating are left in it. */
export type Bait = Point & { left: number };

export type Cookie = Toss & {
  /**
   * `sail` over the fence, then `rest` on the snow until Santa strays too close. From there it is his, and he is not
   * the player's: `lure` as he walks up to it, `eat`, a quiet `beat`, and the `belch`. With milk in hand the last two
   * are a `sip` instead.
   */
  phase: "sail" | "rest" | "lure" | "eat" | "beat" | "belch" | "sip";
  bites: number;
};

export type CookiePlan = "luck" | "always" | "never";

export type RoundupOptions = {
  /** The run's seed: every yard of it, and all its luck, come from this. */
  seed: number;
  /** The level to start on, from 1, and the score to start with: where an earlier visit left off. */
  level?: number;
  score?: number;
  /** What Santa has left and what he carries, from the same visit. */
  hearts?: number;
  carrots?: number;
  milk?: boolean;
  lights?: number;
  /**
   * Where the run's luck stood as the level began, and what Santa had in hand, for a level played straight on from
   * the one before it, which carries both over. Left out, the luck starts from the seed and he holds the bell.
   */
  luck?: number;
  tool?: Roundup["tool"];
  /** What this device has already done: the achievements earned, and the kinds of deer in its herd book. */
  feats?: readonly string[];
  book?: readonly string[];
  /**
   * How things come over the fence. Left to `luck`, a cookie arrives a while into each level and lands somewhere in
   * the yard, and cookies, carrots and milk follow. A playtest's `always` throws a cookie at Santa's feet straight
   * away, and its belch empties the stable every time. With `never`, nothing comes at all.
   */
  cookie?: CookiePlan;
  /** `gate` starts with two deer in, the third a few steps from the gate and Santa down the yard: a run nearly won. */
  stage?: "start" | "gate";
  /** How many stables each yard of the run has. The game leaves it at one. */
  stables?: Stables;
};

export type Roundup = {
  /**
   * `cleared`: the stable is full and the level's card is up, until the bell opens the next yard. `over`: Santa is out
   * of hearts, and `reason` says what took the last one.
   */
  mode: "play" | "cleared" | "over";
  reason?: "cookies" | "trampled";
  hearts: number;
  pocket: { carrots: number; milk: boolean; lights: number };
  /** What the action button uses. It goes back to the bell when what he had in hand runs out. */
  tool: "bell" | "carrot" | "lights";
  pickups: Pickup[];
  baits: Bait[];
  /** Where Santa has been flattened into the snow this level. */
  imprints: Point[];
  /**
   * The wind, on a level that has any: seconds until the next gust, seconds of it left to blow, how hard it is
   * blowing right now from 0 to 1, and which way this gust, or the next, blows: a step of length 1. `lull` at or
   * under the warning time is the warning.
   */
  wind: { lull: number; blowing: number; strength: number; x: number; y: number };
  /** Every achievement earned, on this run or before it, and every kind of deer ever walked in. */
  feats: string[];
  book: string[];
  /** How many times the bell has rung this level, and how many deer have gone in under the hat Santa has on. */
  levelBells: number;
  hatPens: number;
  /** Three deer have gone in under one hat in this level: a hat trick. */
  hatTrick: boolean;
  /** Seconds left of wearing the snowman's hat. */
  hat: number;
  /** How many snowmen this run has seen knocked over. */
  bowled: number;
  /** Where a snowman stood before a deer ran into it, and the snow still flying from it. */
  heaps: Point[];
  puffs: (Point & { age: number })[];
  /** Which hints this run has already given. */
  hinted: string[];
  /** The kind of every deer walked in so far this level, in order. */
  caught: string[];
  /** The seed the run began with: each level's yard is laid out from it. */
  run: number;
  level: Level;
  score: number;
  /** Levels cleared in this run. */
  cleared: number;
  /** What the level just cleared earned, while its card is up. */
  medal?: Medal;
  bonus: number;
  /** Seconds of herding this level so far; it stops when the level is cleared, and not for cookies. */
  time: number;
  tick: number;
  /** Seconds since the level was cleared. */
  ended: number;
  /** Where in the yard the screen's top left corner is, in pixels: it follows Santa. */
  camera: Point;
  /** News waiting to be shown at the top of the screen, a line at a time. `feat` marks an achievement. */
  toasts: { text: string; age: number; feat: boolean }[];
  plan: CookiePlan;
  santa: Santa;
  deer: Deer[];
  /** Cookies in the air and on the snow. At most one of them has Santa. */
  cookies: Cookie[];
  /** Seconds until the next one is thrown. */
  cookieIn: number;
  /** The next cookie is aimed at Santa, and the belches spare no deer: a playtest's `always`. */
  rigged: boolean;
  /** How many cookies Santa has eaten this run. */
  eaten: number;
  /** Bell rings spreading out, by age in seconds. */
  rings: (Point & { age: number })[];
  bells: number;
  /** How many times a penned deer got back out. */
  escapes: number;
  /** Each stable's gate: 0 open, 1 once it has swung shut on a full stable. */
  gates: number[];
  events: RoundupEvent[];
  seed: number;
};

/** A fixed, irregular sequence in [0, 1) (mulberry32), carried in the run so a seed replays exactly. */
function random(state: Roundup) {
  state.seed = (state.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(state.seed ^ (state.seed >>> 15), 1 | state.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function between(state: Roundup, low: number, high: number) {
  return low + random(state) * (high - low);
}

function makeDeer(x: number, y: number, kind: string, facing: Facing): Deer {
  return {
    kind,
    dazed: 0,
    quirk: 0,
    x,
    y,
    vx: 0,
    vy: 0,
    facing,
    mode: "free",
    pen: -1,
    stall: -1,
    hurry: 0,
    hurryX: 0,
    hurryY: 0,
    idle: 0,
    wanderX: 0,
    wanderY: 0,
    stuck: 0,
    path: [],
    speed: 0,
    alarm: 0,
    stride: 0,
    moving: false,
    scored: false,
    eating: false,
  };
}

/** How far down the yard the third deer of a staged run stands, and Santa: far enough off that it stands calm. */
const GATE_STAGE = { deer: 72, santa: 114 };

/** Puts a line of news at the top of the screen, after any already waiting. */
export function toast(state: Roundup, text: string, feat = false) {
  state.toasts.push({ text, age: 0, feat });
}

/** Marks an achievement earned, the first time: a line of news, and a sound. */
export function earn(state: Roundup, id: string) {
  const feat = featById(id);
  if (feat == null || state.feats.includes(id)) return;
  state.feats.push(id);
  toast(state, feat.name, true);
  state.events.push("feat");
}

/** Lays out a level's yard and puts Santa and a fresh herd in it. The score and the run's luck carry over. */
function enterLevel(state: Roundup, number: number) {
  const level = makeLevel(state.run, number, state.level.pens.length as Stables);
  state.level = level;
  state.mode = "play";
  state.medal = undefined;
  state.bonus = 0;
  state.time = 0;
  state.ended = 0;
  state.camera = cameraFor(level, level.santa, false);
  state.gates = level.pens.map(() => 0);
  state.rings = [];
  state.cookies = [];
  state.pickups = [];
  state.baits = [];
  state.imprints = [];
  state.caught = [];
  state.levelBells = 0;
  state.hatTrick = false;
  state.hat = 0;
  state.heaps = [];
  state.puffs = [];
  state.santa = {
    ...level.santa,
    facing: "down",
    stride: 0,
    moving: false,
    vx: 0,
    vy: 0,
    bellCooldown: 0,
    pose: "walk",
    aghast: 0,
    burp: 0,
    flat: 0,
    safe: 0,
  };
  state.deer = level.starts.map((spot, index) => {
    // Each looks in toward the middle of the yard.
    const deer = makeDeer(spot.x, spot.y, level.herd[index], spot.x < level.width / 2 ? "right" : "left");
    // So the herd doesn't all start to graze on the same frame.
    deer.idle = between(state, 0.4, 2);
    deer.quirk = between(state, 0, Math.PI * 2);
    return deer;
  });
  // The first gust blows straight across, the way the level says; each one after it picks its own way.
  state.wind = {
    lull: level.wind === 0 ? Infinity : between(state, 2.5, 4),
    blowing: 0,
    strength: 0,
    x: level.wind,
    y: 0,
  };
  // One line about the yard, for the first thing in it this run has not met before, and one about the herd.
  const news: [id: string, there: boolean, text: string][] = [
    ["stables", level.pens.length === 2, `TWO STABLES! EACH HOLDS ${level.pens[0].room}`],
    ["three", level.pens.length > 2, `THREE STABLES! EACH HOLDS ${level.pens[0].room}`],
    ["wind", level.wind !== 0, "WIND! IT GUSTS ACROSS THE YARD"],
    ["stream", level.water.length > 0, "A STREAM! OVER THE BRIDGE, OR ROUND"],
    ["ledges", level.ledges.length > 0, "A LEDGE! TAKE THE RAMP UP IT"],
    ["ice", level.patches.some(({ kind }) => kind === "ice"), "ICE! NOBODY STOPS ON IT"],
    ["drift", level.patches.some(({ kind }) => kind === "drift"), "DEEP SNOW IS SLOW GOING"],
  ];
  const fresh = news.find(([id, there]) => there && !state.hinted.includes(id));
  if (fresh != null) hint(state, fresh[0], fresh[2]);
  if (level.herd.includes("red-nose")) hint(state, "red-nose", "RED NOSE! THE OTHERS FOLLOW IT");
  else if (level.herd.includes("gold")) hint(state, "gold", "A GOLDEN REINDEER! IT IS SHY");
  // Drawn even when the answer is fixed, so a seed's herd behaves the same whatever the plan.
  const first = between(state, TUNING.cookieFirst[0], TUNING.cookieFirst[1]);
  state.cookieIn = state.plan === "never" ? Infinity : state.plan === "always" ? 0.6 : first;
  toast(state, `LEVEL ${number}`);
}

export function createRoundup(options: RoundupOptions): Roundup {
  const plan = options.cookie ?? "luck";
  const run = options.seed | 0;
  const start = Math.max(1, Math.floor(options.level ?? 1));
  const pocket = {
    carrots: clamp(Math.floor(options.carrots ?? 0), 0, TUNING.carrotMax),
    milk: options.milk === true,
    lights: clamp(Math.floor(options.lights ?? 0), 0, TUNING.lightsMax),
  };
  // He can only have in hand what is in his pocket.
  const held =
    (options.tool === "carrot" && pocket.carrots > 0) || (options.tool === "lights" && pocket.lights > 0)
      ? options.tool
      : "bell";
  const state: Roundup = {
    mode: "play",
    hearts: clamp(Math.floor(options.hearts ?? TUNING.hearts), 1, Math.max(TUNING.hearts, options.hearts ?? 0)),
    pocket,
    tool: held,
    pickups: [],
    baits: [],
    imprints: [],
    wind: { lull: Infinity, blowing: 0, strength: 0, x: 0, y: 0 },
    feats: [...(options.feats ?? [])],
    book: [...(options.book ?? [])],
    levelBells: 0,
    hatPens: 0,
    hatTrick: false,
    hat: 0,
    bowled: 0,
    heaps: [],
    puffs: [],
    hinted: [],
    caught: [],
    run,
    level: makeLevel(run, start, options.stables),
    score: Math.max(0, Math.floor(options.score ?? 0)),
    cleared: 0,
    bonus: 0,
    time: 0,
    tick: 0,
    ended: 0,
    camera: { x: 0, y: 0 },
    toasts: [],
    plan,
    santa: {
      x: GATE.x,
      y: 62,
      facing: "down",
      stride: 0,
      moving: false,
      vx: 0,
      vy: 0,
      bellCooldown: 0,
      pose: "walk",
      aghast: 0,
      burp: 0,
      flat: 0,
      safe: 0,
    },
    deer: [],
    cookies: [],
    cookieIn: Infinity,
    rigged: plan === "always",
    eaten: 0,
    rings: [],
    bells: 0,
    escapes: 0,
    gates: [],
    events: [],
    seed: options.luck == null ? run : options.luck | 0,
  };
  enterLevel(state, start);
  if (options.stage === "gate") {
    const [home] = state.level.pens;
    const stalls = stallsOf(home);
    state.deer.forEach((deer, index) => {
      if (index < 2) {
        Object.assign(deer, stalls[index], { mode: "penned", pen: 0, stall: index, facing: "down", scored: true });
      } else Object.assign(deer, { x: home.x, y: GATE_STAGE.deer, idle: 3 });
    });
    Object.assign(state.santa, { x: home.x, y: GATE_STAGE.santa, facing: "up" });
  }
  return state;
}

/** Moves a body one axis at a time, so it slides along a fence instead of stopping dead. Reports what stopped it. */
function slide(
  level: Level,
  body: Point,
  dx: number,
  dy: number,
  canStand: (level: Level, x: number, y: number) => boolean,
) {
  const blocked = { x: false, y: false };
  if (canStand(level, body.x + dx, body.y)) body.x += dx;
  else blocked.x = dx !== 0;
  if (canStand(level, body.x, body.y + dy)) body.y += dy;
  else blocked.y = dy !== 0;
  for (const obstacle of level.props) {
    const gap = distance(body, obstacle);
    const reach = obstacle.radius + 4;
    if (gap >= reach || gap === 0) continue;
    const x = obstacle.x + ((body.x - obstacle.x) / gap) * reach;
    const y = obstacle.y + ((body.y - obstacle.y) / gap) * reach;
    if (canStand(level, x, y)) {
      body.x = x;
      body.y = y;
    }
  }
  return blocked;
}

function face(body: { facing: Facing }, dx: number, dy: number) {
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
  // Sideways wins a near tie, so a diagonal walk doesn't flicker between two faces.
  if (Math.abs(dx) >= Math.abs(dy) * 0.8) body.facing = dx < 0 ? "left" : "right";
  else body.facing = dy < 0 ? "up" : "down";
}

export function countPenned(state: Roundup) {
  return state.deer.filter((deer) => deer.mode === "penned").length;
}

/** How many deer a stable has in it. */
function countIn(state: Roundup, index: number) {
  return state.deer.filter((deer) => deer.mode === "penned" && deer.pen === index).length;
}

/** The stable with room in it whose gate is nearest a spot, and how far off its mouth is. */
function openPenNear(state: Roundup, spot: Point) {
  let near: { pen: Pen; gap: number } | undefined;
  for (const pen of state.level.pens) {
    const gap = distance(spot, gateMouth(pen));
    if (!pen.full && (near == null || gap < near.gap)) near = { pen, gap };
  }
  return near;
}

/** Sends a penned deer back out through its stable's gate, to somewhere in the yard. */
function spook(state: Roundup, deer: Deer) {
  const home = state.level.pens[deer.pen];
  deer.mode = "spooked";
  deer.pen = -1;
  deer.stall = -1;
  deer.alarm = 0.5;
  deer.speed = TUNING.spookSpeed;
  // With a stall empty again, the gate opens.
  home.full = false;
  const { yard } = state.level;
  const out = { x: home.x, y: YARD_TOP + 6 };
  // Out through the gate and off down the yard, to somewhere it can run to in a straight line.
  let far: Point = { x: home.x, y: YARD_TOP + 18 };
  for (let attempt = 0; attempt < 6; attempt++) {
    const spot = {
      x: clamp(home.x + between(state, -60, 60), yard.left + 8, yard.right - 8),
      y: between(state, 72, 116),
    };
    if (!isClearLine(state.level, out, spot)) continue;
    far = spot;
    break;
  }
  deer.path = [{ x: home.x, y: STABLE.bottom + 2 }, out, far];
  state.escapes++;
  state.events.push("spooked");
}

/** Sets a loose deer dashing away from Santa, but never quite straight: `spread` widens how far off the line. */
function startle(state: Roundup, deer: Deer, spread = 1) {
  const { santa } = state;
  const gap = distance(deer, santa);
  const away = gap > 0.5 ? PortableMath.atan2(deer.y - santa.y, deer.x - santa.x) : between(state, 0, Math.PI * 2);
  const veer = between(state, TUNING.scatterMin, TUNING.scatterMax) * spread * (random(state) < 0.5 ? -1 : 1);
  deer.hurry = TUNING.hurrySeconds;
  deer.hurryX = PortableMath.cos(away + veer);
  deer.hurryY = PortableMath.sin(away + veer);
  deer.alarm = 0.35;
}

/** How close Santa gets to a deer before it starts to edge away: its kind's nerve. */
export function fearRadius(deer: Deer) {
  return TUNING.fearRadius * deerKind(deer.kind).traits.fear;
}

function ringBell(state: Roundup) {
  const { santa } = state;
  santa.bellCooldown = TUNING.bellCooldown;
  state.bells++;
  state.levelBells++;
  state.rings.push({ x: santa.x, y: santa.y, age: 0 });
  state.events.push("bell");

  for (const deer of state.deer) {
    const gap = distance(deer, santa);
    if (gap > TUNING.bellRadius) continue;
    if (deer.mode === "penned") {
      // A full stable has its gate shut, and the bell does not carry through it.
      if (!state.level.pens[deer.pen].full) spook(state, deer);
    } else if (deer.mode === "free") startle(state, deer);
  }
}

function stepSanta(state: Roundup, input: RoundupInput) {
  const { santa } = state;
  santa.bellCooldown = Math.max(0, santa.bellCooldown - STEP_SECONDS);
  let { x, y } = input;
  const push = PortableMath.hypot(x, y);
  if (push > 1) {
    x /= push;
    y /= push;
  }
  santa.moving = push > 0.15;
  if (!santa.moving) {
    x = 0;
    y = 0;
  }
  // On snow he goes where the pad says, at once. On ice his feet come round to it slowly; in a drift he wades.
  const surface = surfaceAt(state.level, santa.x, santa.y);
  const pace = TUNING.santaSpeed * (surface === "drift" ? TUNING.driftPace : 1);
  const grip = surface === "ice" ? 1 - PortableMath.exp(-STEP_SECONDS * TUNING.gripIce) : 1;
  santa.vx += (x * pace - santa.vx) * grip;
  santa.vy += (y * pace - santa.vy) * grip;
  const before = { x: santa.x, y: santa.y };
  const gust = gustOn(state, santa, TUNING.gustSanta);
  const blocked = slide(
    state.level,
    santa,
    (santa.vx + gust * state.wind.x) * STEP_SECONDS,
    (santa.vy + gust * state.wind.y) * STEP_SECONDS,
    // Wherever he may stand, and not up or down a ledge to get there.
    (level, x, y) => inYard(level, x, y) && sameLevel(level, santa.x, santa.y, x, y),
  );
  // A fence stops a slide.
  if (blocked.x) santa.vx = 0;
  if (blocked.y) santa.vy = 0;
  if ((blocked.x || blocked.y) && state.level.ledges.length > 0 && !state.hinted.includes("perch")) {
    // Brought up short by a ledge with a deer on it and no ramp: the bell reaches where he cannot.
    const perched = state.deer.some(
      (deer) =>
        deer.mode === "free" &&
        distance(deer, santa) < TUNING.bellRadius + 12 &&
        ledgeAt(state.level, deer.x, deer.y)?.ramps.length === 0,
    );
    if (perched) hint(state, "perch", "NO WAY UP? RING THE BELL");
  }
  if (santa.moving) {
    santa.stride += distance(before, santa);
    face(santa, x, y);
  }
  if (input.swap) {
    // Round whatever he has: the bell, then a carrot, then the lights. With only the bell there is nothing to swap to.
    const { carrots, lights } = state.pocket;
    const tools = (["bell", "carrot", "lights"] as const).filter(
      (tool) => tool === "bell" || (tool === "carrot" ? carrots > 0 : lights > 0),
    );
    if (tools.length > 1) {
      state.tool = tools[(tools.indexOf(state.tool) + 1) % tools.length];
      state.events.push("swap");
    } else state.events.push("bell-wait");
  }
  if (input.bell) {
    if (state.tool === "carrot" && state.pocket.carrots > 0) putDownCarrot(state);
    else if (state.tool === "lights" && state.pocket.lights > 0) stringLights(state);
    else if (santa.bellCooldown <= 0) ringBell(state);
    else state.events.push("bell-wait");
  }
  collect(state);
}

/** How fast the wind is carrying something at a spot, in pixels a second the way it blows: more on ice. */
function gustOn(state: Roundup, spot: Point, pace: number) {
  if (state.wind.strength <= 0) return 0;
  const onIce = surfaceAt(state.level, spot.x, spot.y) === "ice";
  return state.wind.strength * pace * (onIce ? TUNING.gustOnIce : 1);
}

/** The wind's turn: a lull, a moment's warning, a gust that swells and dies away, and round again. */
function stepWind(state: Roundup) {
  const { wind } = state;
  if (state.level.wind === 0) return;
  if (wind.blowing > 0) {
    wind.blowing -= STEP_SECONDS;
    if (wind.blowing <= 0) {
      wind.lull = between(state, TUNING.gustLull[0], TUNING.gustLull[1]);
      // The next gust comes from another quarter: from the other side three times in four, so nothing piles up
      // against one fence, and straight across or slanting up or down the yard.
      const side = (random(state) < 0.75 ? -1 : 1) * Math.sign(wind.x);
      const slant = (Math.floor(random(state) * 3) - 1) * 0.5;
      const size = Math.sqrt(1 + slant * slant);
      wind.x = side / size;
      wind.y = slant / size;
    }
  } else {
    const before = wind.lull;
    wind.lull -= STEP_SECONDS;
    if (before > TUNING.gustWarning && wind.lull <= TUNING.gustWarning) state.events.push("gust");
    if (wind.lull <= 0) wind.blowing = TUNING.gustSeconds;
  }
  // It swells over the first half second and dies over the last.
  const into = TUNING.gustSeconds - wind.blowing;
  wind.strength = wind.blowing > 0 ? clamp(Math.min(into, wind.blowing) / 0.5, 0, 1) : 0;
  if (wind.strength <= 0) return;

  // Whatever lies loose on the snow goes with it, as far as the fence.
  const { yard } = state.level;
  for (const loose of [...state.cookies, ...state.pickups]) {
    if (loose.phase !== "rest") continue;
    const gust = gustOn(state, loose, TUNING.gustCookie) * STEP_SECONDS;
    const x = clamp(loose.x + gust * wind.x, yard.left + 5, yard.right - 5);
    const y = clamp(loose.y + gust * wind.y, yard.top + 5, yard.bottom - 3);
    // A ledge or a stream's bank stops it.
    const ahead = { x: x + wind.x * 4, y: y + wind.y * 4 };
    if (inYard(state.level, ahead.x, ahead.y) && sameLevel(state.level, loose.x, loose.y, ahead.x, ahead.y)) {
      Object.assign(loose, { x, y });
    }
  }
}

/** Where a carrot put down now would land: a step in front of Santa, if there is ground there. */
export function carrotSpot(state: Roundup): Point {
  const { santa } = state;
  const ahead = { up: [0, -7], down: [0, 7], left: [-7, 0], right: [7, 0] }[santa.facing];
  const spot = { x: santa.x + ahead[0], y: santa.y + ahead[1] };
  return deerCanStand(state.level, spot.x, spot.y) && sameLevel(state.level, santa.x, santa.y, spot.x, spot.y)
    ? spot
    : { x: santa.x, y: santa.y };
}

function putDownCarrot(state: Roundup) {
  state.baits.push({ ...carrotSpot(state), left: TUNING.carrotSeconds });
  state.pocket.carrots--;
  if (state.pocket.carrots === 0) state.tool = "bell";
  state.events.push("drop");
}

/** The bare tree Santa is near enough to dress, if he is near one that has no lights yet. */
export function treeInReach(state: Roundup): Prop | undefined {
  let near: Prop | undefined;
  for (const prop of state.level.props) {
    if (!prop.bare || prop.lit || distance(prop, state.santa) > TUNING.lightsReach) continue;
    if (near == null || distance(prop, state.santa) < distance(near, state.santa)) near = prop;
  }
  return near;
}

/** Strings the lights on a bare tree, if he is standing by one: points, and the tree stays lit for the level. */
function stringLights(state: Roundup) {
  const tree = treeInReach(state);
  if (tree == null) {
    state.events.push("bell-wait");
    if (state.toasts.length === 0) toast(state, "LIGHTS GO ON THE BARE TREE");
    return;
  }
  tree.lit = true;
  state.pocket.lights--;
  if (state.pocket.lights === 0) state.tool = "bell";
  state.score += SCORING.lights;
  toast(state, `LIGHTS ON! +${SCORING.lights}`);
  earn(state, "lights");
  state.events.push("lights");
}

/** Opens a present: something useful, by luck and by what he has room for, or else points. */
function unwrap(state: Roundup) {
  const { pocket } = state;
  const bare = state.level.props.some((prop) => prop.bare && !prop.lit);
  const odds = {
    points: 4,
    // Lights are likelier while there is a tree here to put them on.
    lights: pocket.lights < TUNING.lightsMax ? (bare ? 3 : 1) : 0,
    carrot: pocket.carrots < TUNING.carrotMax ? 2 : 0,
    milk: pocket.milk ? 0 : 1.5,
    heart: state.hearts < TUNING.hearts ? 2 : 0,
  };
  // Both drawn whatever comes of them, so the run's luck stays in step.
  let pick = random(state) * (odds.points + odds.lights + odds.carrot + odds.milk + odds.heart);
  const points = SCORING.present[Math.floor(random(state) * SCORING.present.length)];
  if ((pick -= odds.lights) < 0) {
    pocket.lights++;
    toast(state, "A PRESENT! A STRING OF LIGHTS");
    hint(state, "lights", "SWAP TO THEM BY THE BARE TREE");
  } else if ((pick -= odds.carrot) < 0) {
    pocket.carrots++;
    toast(state, "A PRESENT! A CARROT");
  } else if ((pick -= odds.milk) < 0) {
    pocket.milk = true;
    toast(state, "A PRESENT! A GLASS OF MILK");
  } else if ((pick -= odds.heart) < 0) {
    state.hearts++;
    toast(state, "A PRESENT! A HEART");
    state.events.push("heart");
  } else {
    state.score += points;
    toast(state, `A PRESENT! +${points}`);
  }
  earn(state, "present");
  state.events.push("present");
}

/** Says something once a run, the first time it comes up. */
function hint(state: Roundup, id: string, text: string) {
  if (state.hinted.includes(id)) return;
  state.hinted.push(id);
  toast(state, text);
}

/** Santa pockets whatever he has walked up to, if he has room for it. */
function collect(state: Roundup) {
  const { santa, pocket } = state;
  state.pickups = state.pickups.filter((pickup) => {
    if (pickup.phase !== "rest" || distance(pickup, santa) > TUNING.pickupReach) return true;
    if (pickup.kind === "hat") {
      state.hat = TUNING.hatSeconds;
      state.hatPens = 0;
      toast(state, "THE SNOWMAN'S HAT! THE HERD FOLLOWS");
      state.events.push("hat");
      return false;
    }
    if (pickup.kind === "present") {
      unwrap(state);
      return false;
    }
    if (pickup.kind === "milk") {
      if (pocket.milk) return true;
      pocket.milk = true;
      hint(state, "milk", "MILK! THE NEXT COOKIE IS SAFE");
    } else {
      if (pocket.carrots >= TUNING.carrotMax) return true;
      if (
        !sameLevel(state.level, santa.x, santa.y, pickup.x, pickup.y) ||
        crossesOpenWater(state.level, santa, pickup)
      ) {
        return true;
      }
      pocket.carrots++;
      hint(state, "carrot", "A CARROT! SWAP TO IT, PUT IT DOWN");
    }
    state.events.push("pickup");
    return false;
  });
}

/** Walks a deer that has no business where it is back out of a gateway, at a trot: the stable has just filled. */
function turnAway(deer: Deer, home: Pen) {
  deer.mode = "spooked";
  deer.hurry = 0;
  deer.alarm = 0.35;
  deer.speed = TUNING.deerTrot;
  deer.path = [{ x: home.x, y: YARD_TOP + 12 }];
}

function pen(state: Roundup, deer: Deer, index: number) {
  const home = state.level.pens[index];
  deer.mode = "penned";
  deer.hurry = 0;
  deer.alarm = 0;
  deer.pen = index;
  const taken = new Set(state.deer.filter((other) => other !== deer && other.pen === index).map(({ stall }) => stall));
  deer.stall = STALLS.findIndex((_, stall) => !taken.has(stall));
  if (countIn(state, index) >= home.room) {
    // Full: the gate shuts, and any deer still in the gateway turns round.
    home.full = true;
    for (const other of state.deer) {
      if (other.mode === "free" && other.y < YARD_TOP && penAt(state.level, other.x) === index) turnAway(other, home);
    }
    if (state.deer.some((other) => other.mode !== "penned")) {
      const others = state.level.pens.length > 2 ? "TRY ANOTHER" : "TRY THE OTHER";
      hint(state, "full", `THAT STABLE IS FULL! ${others}`);
    }
  }
  if (!deer.scored) {
    const kind = deerKind(deer.kind);
    deer.scored = true;
    state.score += kind.points;
    state.caught.push(kind.id);
    // A plain deer goes in without ceremony.
    if (kind.id !== "plain") toast(state, `${kind.name} +${kind.points}`);
    if (!state.book.includes(kind.id)) state.book.push(kind.id);
    if (kind.id === "red-nose") earn(state, "red-nose");
    if (kind.id === "gold") earn(state, "gold");
    if (NAMED_KINDS.every(({ id }) => state.book.includes(id))) earn(state, "eight");
    if (DEER_KINDS.every(({ id }) => state.book.includes(id))) earn(state, "book");
    if (state.hat > 0 && ++state.hatPens >= 3) {
      state.hatTrick = true;
      earn(state, "hat");
    }
  }
  state.events.push("penned");
}

/** Walks a body toward a point at a speed; true once it's there. */
function walkTo(body: Deer | Santa, target: Point, speed: number) {
  const gap = distance(body, target);
  const reach = speed * STEP_SECONDS;
  if (gap <= reach) {
    body.x = target.x;
    body.y = target.y;
    return true;
  }
  const dx = ((target.x - body.x) / gap) * reach;
  const dy = ((target.y - body.y) / gap) * reach;
  body.x += dx;
  body.y += dy;
  body.stride += reach;
  body.moving = true;
  face(body, dx, dy);
  return false;
}

/** The nearest cookie lying on the snow within a sweet-toothed deer's reach. */
function findTreat(state: Roundup, deer: Deer) {
  let treat: Cookie | undefined;
  let gap: number = TUNING.carrotReach;
  for (const cookie of state.cookies) {
    const far = distance(deer, cookie);
    if (cookie.phase === "rest" && far < gap) {
      treat = cookie;
      gap = far;
    }
  }
  return treat;
}

/**
 * The deer another would drift toward: the red-nosed one, if it is loose and near; failing that, for a kind that
 * flocks, the nearest loose deer. None if it is already beside them.
 */
function findFriend(state: Roundup, deer: Deer, flocks: boolean) {
  let friend: Deer | undefined;
  let gap: number = TUNING.flockReach;
  for (const other of state.deer) {
    if (other === deer || other.mode !== "free") continue;
    const leads = deerKind(other.kind).traits.lead;
    if (!leads && !flocks) continue;
    const far = distance(deer, other);
    // The leader counts as nearer than it is, so it is picked over a plain neighbour.
    if (far < TUNING.flockReach && (leads ? far * 0.4 : far) < gap) {
      friend = other;
      gap = leads ? far * 0.4 : far;
    }
  }
  return friend != null && distance(deer, friend) > TUNING.flockGap ? friend : undefined;
}

/** The nearest carrot on the snow within a deer's reach, if there is one. */
function findBait(state: Roundup, deer: Deer) {
  let bait: Bait | undefined;
  let gap: number = TUNING.carrotReach;
  const consider = (candidate: Bait) => {
    if (candidate.left <= 0) return;
    const far = distance(deer, candidate);
    if (far < gap && !crossesOpenWater(state.level, deer, candidate)) {
      bait = candidate;
      gap = far;
    }
  };
  for (const other of state.baits) consider(other);
  for (const pickup of state.pickups) {
    if (pickup.kind === "carrot" && pickup.phase === "rest") consider(pickup);
  }
  return bait;
}

/** A dashing deer has run into the snowman: down it goes, the deer sees stars, and its hat is left on the snow. */
function bowlOver(state: Roundup, snowman: Prop, deer: Deer) {
  // A new list, so anything that has worked the yard out from the old one knows to look again.
  state.level.props = state.level.props.filter((prop) => prop !== snowman);
  state.heaps.push({ x: snowman.x, y: snowman.y });
  for (let puff = 0; puff < 9; puff++) {
    state.puffs.push({ x: snowman.x + between(state, -7, 7), y: snowman.y - between(state, 0, 12), age: -puff * 0.02 });
  }
  const spot = { x: snowman.x, y: snowman.y };
  state.pickups.push({ kind: "hat", phase: "rest", ...spot, t: 0, z: 0, from: spot, to: spot });
  deer.hurry = 0;
  deer.vx = 0;
  deer.vy = 0;
  deer.dazed = TUNING.dazedSeconds;
  state.bowled++;
  state.score += SCORING.snowman;
  toast(state, `SNOWMAN DOWN! +${SCORING.snowman}`);
  state.events.push("crash");
  earn(state, "snowman");
}

/** Knocks the yard's snowman over as if the nearest loose deer had run into it. For the playtest keys. */
export function knockSnowman(state: Roundup) {
  const snowman = state.level.props.find((prop) => prop.kind === "snowman");
  const loose = state.deer.filter((deer) => deer.mode === "free");
  if (state.mode !== "play" || snowman == null || loose.length === 0) return;
  bowlOver(
    state,
    snowman,
    loose.reduce((nearest, deer) => (distance(deer, snowman) < distance(nearest, snowman) ? deer : nearest)),
  );
}

/** How long a leap takes, and how far a deer will look for somewhere to land. */
export const LEAP_SECONDS = 0.3;
const LEAP_REACH = LEDGE_FACE + 12;

/** A spot across a ledge's edge, with an extra step inland when there is room. */
function leapAcross(level: Level, from: Point, dx: number, dy: number): Point | undefined {
  const size = Math.sqrt(dx * dx + dy * dy);
  if (size === 0) return undefined;
  const ux = dx / size;
  const uy = dy / size;
  const origin = ledgeAt(level, from.x, from.y);
  let throughFace = false;
  for (let reach = 1; reach <= LEAP_REACH; reach++) {
    const x = from.x + ux * reach;
    const y = from.y + uy * reach;
    if (isOpenWater(level, x, y)) return undefined;
    const ledge = ledgeAt(level, x, y);
    if (againstLedge(level, x, y)) {
      throughFace = true;
      continue;
    }
    if (!inYard(level, x, y)) return undefined;
    if (ledge === origin && !throughFace) continue;
    if (ledge === origin || (ledge != null && origin != null)) return undefined;
    const landing = { x: x + ux * 3, y: y + uy * 3 };
    return inYard(level, landing.x, landing.y) && ledgeAt(level, landing.x, landing.y) === ledge ? landing : { x, y };
  }
  return undefined;
}

function stepFreeDeer(state: Roundup, deer: Deer) {
  if (deer.leap != null) {
    // In the air, and nothing turns it until it comes down. A dash it was in the middle of waits for it.
    const { leap } = deer;
    leap.t += STEP_SECONDS;
    const part = Math.min(1, leap.t / LEAP_SECONDS);
    const before = { x: deer.x, y: deer.y };
    deer.x = leap.fromX + (leap.toX - leap.fromX) * part;
    deer.y = leap.fromY + (leap.toY - leap.fromY) * part;
    deer.moving = true;
    face(deer, deer.x - before.x, deer.y - before.y);
    if (part >= 1) {
      deer.leap = undefined;
      state.puffs.push({ x: deer.x - 4, y: deer.y, age: 0.35 }, { x: deer.x + 4, y: deer.y - 1, age: 0.3 });
      state.events.push("alight");
    }
    return;
  }
  if (deer.dazed > 0) {
    // Seeing stars: it stands where it stopped.
    deer.dazed -= STEP_SECONDS;
    deer.vx = 0;
    deer.vy = 0;
    return;
  }
  const { santa } = state;
  let wantX = 0;
  let wantY = 0;
  let pressed = false;
  /** Going somewhere in earnest: from Santa or the bell, or after something. */
  let keen = true;
  const { traits } = deerKind(deer.kind);
  const bait = deer.hurry > 0 ? undefined : findBait(state, deer);
  const treat = deer.hurry > 0 || !traits.sweetTooth ? undefined : findTreat(state, deer);

  if (deer.hurry > 0) {
    deer.hurry -= STEP_SECONDS;
    const pace = TUNING.hurrySpeed * traits.bell * (0.45 + 0.55 * Math.max(0, deer.hurry / TUNING.hurrySeconds));
    wantX = deer.hurryX * pace;
    wantY = deer.hurryY * pace;
  } else if (bait != null) {
    // A carrot beats being afraid of Santa: he can walk right up to a deer with its nose in one.
    const gap = distance(deer, bait);
    // Near enough to get its nose in, with room for the rest of the herd around it.
    if (gap > 8 || !sameLevel(state.level, deer.x, deer.y, bait.x, bait.y)) {
      wantX = ((bait.x - deer.x) / gap) * TUNING.carrotPace;
      wantY = ((bait.y - deer.y) / gap) * TUNING.carrotPace;
    } else {
      deer.eating = true;
      const before = bait.left;
      bait.left -= STEP_SECONDS;
      if (Math.floor(before / 0.45) !== Math.floor(bait.left / 0.45)) state.events.push("nibble");
      earn(state, "carrot");
    }
  } else if (treat != null) {
    // A gingerbread deer has seen a cookie, and nothing Santa does matters until it has had it.
    const gap = distance(deer, treat);
    wantX = ((treat.x - deer.x) / gap) * TUNING.carrotPace;
    wantY = ((treat.y - deer.y) / gap) * TUNING.carrotPace;
    if (gap < 7) {
      state.cookies = state.cookies.filter((cookie) => cookie !== treat);
      deer.eating = true;
      state.events.push("munch");
    }
  } else if (state.hat > 0 && distance(deer, santa) < TUNING.hatReach) {
    // In the snowman's hat he is no one to run from: the herd walks after him, and in at a gate if he leads it there.
    const gap = distance(deer, santa);
    const near = openPenNear(state, deer);
    const home = near != null && near.gap < 36 ? near.pen : undefined;
    const to = home != null ? { x: home.x, y: STABLE.bottom - 2 } : santa;
    const far = distance(deer, to);
    const pace = home != null ? TUNING.hatPace : TUNING.hatPace * clamp((gap - TUNING.hatGap) / 8, 0, 1);
    wantX = far > 0.01 ? ((to.x - deer.x) / far) * pace : 0;
    wantY = far > 0.01 ? ((to.y - deer.y) / far) * pace : 0;
  } else {
    const gap = distance(deer, santa);
    const reach = fearRadius(deer);
    if (gap < reach) {
      // The closer Santa is, the brisker the deer; away from him, as straight as its kind ever goes.
      pressed = true;
      const fear = clamp(1 - (gap - TUNING.fearNear) / (reach - TUNING.fearNear), 0, 1);
      const pace = (TUNING.deerWalk + (TUNING.deerTrot - TUNING.deerWalk) * fear) * traits.trot;
      const away = gap > 0.01 ? PortableMath.atan2(deer.y - santa.y, deer.x - santa.x) : Math.PI / 2;
      const weave = traits.weave * PortableMath.sin(state.time * 5 + deer.quirk);
      wantX = PortableMath.cos(away + weave) * pace;
      wantY = PortableMath.sin(away + weave) * pace;
    } else {
      keen = false;
      deer.idle -= STEP_SECONDS;
      if (deer.idle <= 0) {
        // A restless kind ambles more often, further, and stands about less.
        if (random(state) < Math.min(0.9, 0.4 * traits.restless)) {
          const angle = between(state, 0, Math.PI * 2);
          deer.wanderX = PortableMath.cos(angle) * 8 * Math.sqrt(traits.restless);
          deer.wanderY = PortableMath.sin(angle) * 8 * Math.sqrt(traits.restless);
          deer.idle = between(state, 0.5, 1.3);
        } else {
          deer.wanderX = 0;
          deer.wanderY = 0;
          deer.idle = between(state, 0.9, 2.6) / traits.restless;
        }
      }
      wantX = deer.wanderX;
      wantY = deer.wanderY;
      // Company: toward the red-nosed deer if it is near, or for a fond kind toward whoever is nearest.
      const friend = findFriend(state, deer, traits.flock);
      if (friend != null) {
        const far = distance(deer, friend);
        wantX += ((friend.x - deer.x) / far) * TUNING.flockPace;
        wantY += ((friend.y - deer.y) / far) * TUNING.flockPace;
      }
    }
  }
  // A calm deer at the mouth of an open gate wanders in on its own.
  const gate = deer.hurry <= 0 && deer.y <= 52 ? openPenNear(state, deer)?.pen : undefined;
  if (gate != null && Math.abs(deer.x - gate.x) <= GATE.halfWidth + 2) {
    wantY -= TUNING.gatePull;
    wantX += clamp((gate.x - deer.x) * 3, -14, 14);
  }

  // Deer don't turn on a sixpence: their pace eases toward what they want. On ice it takes far longer, and a gliding
  // kind is on ice wherever it stands. A drift slows whatever it wants.
  const surface = surfaceAt(state.level, deer.x, deer.y);
  const grip = surface === "ice" || traits.glide ? TUNING.gripIce : TUNING.gripSnow;
  const ease = 1 - PortableMath.exp(-STEP_SECONDS * grip);
  const wade = surface === "drift" ? TUNING.driftPace : 1;
  deer.vx += (wantX * wade - deer.vx) * ease;
  deer.vy += (wantY * wade - deer.vy) * ease;

  const before = { x: deer.x, y: deer.y };
  const gust = gustOn(state, deer, TUNING.gustDeer);
  const dx = (deer.vx + gust * state.wind.x) * STEP_SECONDS;
  const dy = (deer.vy + gust * state.wind.y) * STEP_SECONDS;
  const blocked = slide(
    state.level,
    deer,
    dx,
    dy,
    (level, x, y) => deerCanStand(level, x, y) && sameLevel(level, deer.x, deer.y, x, y),
  );
  if (keen && state.level.ledges.length > 0 && (blocked.x || blocked.y)) {
    // A glancing approach from below leaves room to walk along the wall. A deer pushing into it can jump.
    const towardEdge = (blocked.x && Math.abs(dx) >= Math.abs(dy)) || (blocked.y && Math.abs(dy) >= Math.abs(dx));
    if (towardEdge || onLedge(state.level, deer.x, deer.y)) {
      const landing = leapAcross(state.level, deer, blocked.x ? Math.sign(dx) : 0, blocked.y ? Math.sign(dy) : 0);
      if (landing != null) {
        deer.leap = { fromX: deer.x, fromY: deer.y, toX: landing.x, toY: landing.y, t: 0 };
        deer.stuck = 0;
        state.events.push("leap");
        return;
      }
    }
  }
  if (deer.hurry > 0) {
    // A dashing deer comes off a fence the way a ball does.
    if (blocked.x) deer.hurryX *= -1;
    if (blocked.y) deer.hurryY *= -1;
    // And goes straight through a snowman, if it is running at it and not just past.
    const snowman = state.level.props.find(
      (prop) =>
        prop.kind === "snowman" &&
        distance(prop, deer) < prop.radius + 5.5 &&
        (prop.x - deer.x) * deer.vx + (prop.y - deer.y) * deer.vy > 0,
    );
    if (snowman != null && PortableMath.hypot(deer.vx, deer.vy) >= TUNING.snowmanSpeed) bowlOver(state, snowman, deer);
  }
  const moved = distance(before, deer);
  deer.stride += moved;
  deer.moving = moved > 0.05;
  face(deer, deer.x - before.x, deer.y - before.y);

  // Cornered with Santa bearing down: it breaks for the middle of the yard, past him if it has to.
  const wanted = PortableMath.hypot(deer.vx, deer.vy) * STEP_SECONDS;
  if (pressed && wanted > 0.2 && moved < wanted * 0.3) deer.stuck += STEP_SECONDS;
  else deer.stuck = Math.max(0, deer.stuck - STEP_SECONDS * 2);
  if (deer.stuck > 0.45) {
    const { yard } = state.level;
    const out =
      PortableMath.atan2((yard.top + yard.bottom) / 2 - deer.y, (yard.left + yard.right) / 2 - deer.x) +
      between(state, -0.5, 0.5);
    deer.hurry = TUNING.hurrySeconds * 0.7;
    deer.hurryX = PortableMath.cos(out);
    deer.hurryY = PortableMath.sin(out);
    deer.alarm = 0.35;
    deer.stuck = 0;
    state.events.push("dash");
  }

  if (deer.y <= STABLE.bottom) {
    const index = penAt(state.level, deer.x);
    if (index >= 0 && !state.level.pens[index].full) pen(state, deer, index);
  }
}

function stepSpookedDeer(state: Roundup, deer: Deer) {
  const target = deer.path[0];
  if (target != null && walkTo(deer, target, deer.speed)) deer.path.shift();
  if (deer.path.length > 0) return;
  deer.mode = "free";
  deer.vx = 0;
  deer.vy = 0;
  deer.idle = between(state, 0.6, 1.4);
}

/** `watching`: the loose deer have stopped to stare at a man who has just eaten a cookie off the ground. */
function stepDeer(state: Roundup, watching = false) {
  for (const deer of state.deer) {
    deer.moving = false;
    deer.eating = false;
    if (deer.alarm > 0) deer.alarm -= STEP_SECONDS;
    if (deer.mode === "free") {
      if (watching && state.mode === "over") {
        // Nothing left to run from.
        deer.hurry = 0;
        deer.vx *= 0.9;
        deer.vy *= 0.9;
      } else if (watching) {
        deer.vx = 0;
        deer.vy = 0;
        deer.hurry = 0;
        face(deer, state.santa.x - deer.x, state.santa.y - deer.y);
      } else stepFreeDeer(state, deer);
    } else if (deer.mode === "penned") {
      if (walkTo(deer, stallsOf(state.level.pens[deer.pen])[deer.stall], 30)) deer.facing = "down";
    } else stepSpookedDeer(state, deer);
  }

  state.baits = state.baits.filter((bait) => bait.left > 0);
  if (state.pickups.some((pickup) => pickup.kind === "carrot" && pickup.left <= 0)) {
    state.pickups = state.pickups.filter((pickup) => pickup.kind !== "carrot" || pickup.left > 0);
  }
  trample(state);

  // Deer in the yard keep a body's width apart.
  const yard = state.deer.filter((deer) => deer.mode === "free" && deer.leap == null);
  for (let first = 0; first < yard.length; first++) {
    for (let second = first + 1; second < yard.length; second++) {
      const a = yard[first];
      const b = yard[second];
      const gap = distance(a, b);
      if (gap >= 11 || gap < 0.01) continue;
      const push = (11 - gap) / 2;
      const dx = ((a.x - b.x) / gap) * push;
      const dy = ((a.y - b.y) / gap) * push;
      // Apart, but never off a ledge or up one.
      const mayStand = (deer: Deer, x: number, y: number) =>
        deerCanStand(state.level, x, y) && sameLevel(state.level, deer.x, deer.y, x, y);
      if (mayStand(a, a.x + dx, a.y + dy)) {
        a.x += dx;
        a.y += dy;
      }
      if (mayStand(b, b.x - dx, b.y - dy)) {
        b.x -= dx;
        b.y -= dy;
      }
    }
  }
}

/** A dashing deer that runs into Santa goes straight over him, and takes a heart with it. */
function trample(state: Roundup) {
  const { santa } = state;
  if (state.mode !== "play" || santa.safe > 0 || findSnack(state) != null) return;
  const runner = state.deer.find(
    (deer) =>
      deer.mode === "free" &&
      deer.hurry > 0 &&
      // A deer in the air goes over his head.
      deer.leap == null &&
      PortableMath.hypot(deer.vx, deer.vy) >= TUNING.trampleSpeed &&
      distance(deer, santa) < TUNING.trampleReach,
  );
  if (runner == null) return;
  santa.flat = TUNING.flatSeconds;
  santa.vx = 0;
  santa.vy = 0;
  santa.safe = TUNING.flatSeconds + TUNING.safeSeconds;
  santa.pose = "flat";
  santa.moving = false;
  state.imprints.push({ x: santa.x, y: santa.y });
  if (state.imprints.length > 8) state.imprints.shift();
  state.events.push("trample");
  earn(state, "flat");
  loseHeart(state, "trampled");
}

function loseHeart(state: Roundup, reason: NonNullable<Roundup["reason"]>) {
  state.hearts--;
  state.events.push("hurt");
  if (state.hearts > 0) return;
  state.mode = "over";
  state.reason = reason;
  if (reason === "cookies") earn(state, "stuffed");
  state.ended = 0;
  state.santa.moving = false;
  state.events.push("over");
}

/** How far a cookie skips on, over its two hops, from where it first touches down. */
const COOKIE_SKIP = 13;

/** Where the cookie is `t` seconds after it came over the fence: one long arc, two hops, then still. */
function placeToss(cookie: Toss) {
  const { flight, firstBounce, secondBounce } = COOKIE_TIMING;
  const run = { x: cookie.to.x - cookie.from.x, y: cookie.to.y - cookie.from.y };
  const length = PortableMath.hypot(run.x, run.y);
  const along = (extra: number) => ({
    x: cookie.to.x + (run.x / length) * extra,
    y: cookie.to.y + (run.y / length) * extra,
  });
  const t = cookie.t;
  let spot: Point;
  if (t < flight) {
    const u = t / flight;
    spot = { x: cookie.from.x + run.x * u, y: cookie.from.y + run.y * u };
    cookie.z = 14 * (1 - u) + 22 * PortableMath.sin(Math.PI * u);
  } else if (t < flight + firstBounce) {
    const u = (t - flight) / firstBounce;
    spot = along(9 * u);
    cookie.z = 7 * PortableMath.sin(Math.PI * u);
  } else if (t < flight + firstBounce + secondBounce) {
    const u = (t - flight - firstBounce) / secondBounce;
    spot = along(9 + 4 * u);
    cookie.z = 3 * PortableMath.sin(Math.PI * u);
  } else {
    spot = along(COOKIE_SKIP);
    cookie.z = 0;
  }
  cookie.x = spot.x;
  cookie.y = spot.y;
}

/**
 * Somewhere in the open yard for a cookie to land: clear of Santa, the gates, the trees and the other cookies, and
 * never up on a ledge, where he might not be able to get at it.
 */
function pickLanding(state: Roundup): Point {
  const { yard, props, pens } = state.level;
  // The lane below the stable stays clear if none of the scattered spots works.
  let spot: Point = { x: pens[0].x, y: yard.top + 34 };
  for (let attempt = 0; attempt < 10; attempt++) {
    const tried = {
      x: between(state, yard.left + 11, yard.right - 11),
      y: between(state, yard.top + 20, yard.bottom - 7),
    };
    // On open ground, with a step of room round it. Failing all else, it lands on the last such place tried.
    const ground =
      inYard(state.level, tried.x, tried.y) &&
      !onLedge(state.level, tried.x, tried.y) &&
      [-6, 6].every(
        (offset) => inYard(state.level, tried.x + offset, tried.y) && inYard(state.level, tried.x, tried.y + offset),
      );
    if (!ground) continue;
    spot = tried;
    const clear =
      distance(spot, state.santa) > 30 &&
      pens.every((pen) => distance(spot, gateMouth(pen)) > 26) &&
      props.every((obstacle) => distance(spot, obstacle) > 14) &&
      [...state.cookies, ...state.pickups].every((other) => distance(spot, other.to) > 24) &&
      state.baits.every((bait) => distance(spot, bait) > 24);
    if (clear) break;
  }
  return spot;
}

/**
 * Throws a cookie over the fence. It lands somewhere in the yard and lies there; `atSanta` drops it at his feet
 * instead, for a playtest.
 */
export function throwCookie(state: Roundup, atSanta = false) {
  if (state.mode !== "play") return;
  const cookie: Cookie = { phase: "sail", bites: 0, ...launch(state, atSanta) };
  state.cookies.push(cookie);
  state.events.push("cookie");
}

/** Throws a carrot, a glass of milk or a present over the fence, for Santa to pick up. Somehow the milk lands upright. */
export function throwPickup(state: Roundup, kind: Pickup["kind"], atSanta = false) {
  if (state.mode !== "play") return;
  const toss = { phase: "sail" as const, ...launch(state, atSanta) };
  state.pickups.push(kind === "carrot" ? { ...toss, kind, left: TUNING.carrotSeconds } : { ...toss, kind });
  state.events.push("toss");
}

/** The flight of something thrown over the fence, to a clear spot in the yard or to Santa's feet. */
function launch(state: Roundup, atSanta: boolean): Toss {
  const { santa } = state;
  const { yard } = state.level;
  const fromRight = random(state) < 0.5;
  // At his feet means a few steps toward the middle of the yard, where there is room for it.
  const lean = PortableMath.atan2((yard.top + yard.bottom) / 2 - santa.y, (yard.left + yard.right) / 2 - santa.x);
  const beside = {
    x: santa.x + PortableMath.cos(lean) * 9,
    y: clamp(santa.y + PortableMath.sin(lean) * 9, yard.top + 6, yard.bottom - 2),
  };
  const landing = !atSanta ? pickLanding(state) : inYard(state.level, beside.x, beside.y) ? beside : { ...santa };
  // Over the fence at one side or the other; in a wide yard, never the whole way across it.
  const right = state.level.width + 10;
  const side = fromRight ? (right - landing.x > 200 ? -10 : right) : landing.x + 10 > 200 ? right : -10;
  const from = { x: side, y: clamp(landing.y - 24, yard.top + 4, yard.bottom - 30) };
  // It skips on a little after it first touches down; aim short by that much.
  const run = PortableMath.hypot(landing.x - from.x, landing.y - from.y);
  const to = {
    x: landing.x - ((landing.x - from.x) / run) * COOKIE_SKIP,
    y: landing.y - ((landing.y - from.y) / run) * COOKIE_SKIP,
  };
  const toss: Toss = { t: 0, x: 0, y: 0, z: 0, from, to };
  placeToss(toss);
  return toss;
}

/** The cookie that has Santa, if one does. */
export function findSnack(state: Roundup) {
  return state.cookies.find((cookie) => cookie.phase !== "sail" && cookie.phase !== "rest");
}

/** The belch: loose deer in earshot scatter, and each deer in the stable may well leave it. None leaves the yard. */
function belch(state: Roundup) {
  let ran = 0;
  for (const deer of state.deer) {
    if (deer.mode === "penned") {
      // Drawn for every deer, so a rigged belch leaves the run's luck where it was.
      const flees = random(state) < TUNING.belchEscape;
      if (!flees && !state.rigged) continue;
      spook(state, deer);
      ran++;
    } else if (deer.mode === "free" && distance(deer, state.santa) < TUNING.belchRadius) {
      startle(state, deer, 1.6);
      ran++;
    }
  }
  if (ran > 0) state.events.push("scatter");
}

function stepCookies(state: Roundup) {
  const { santa } = state;
  const timing = COOKIE_TIMING;
  const landed = timing.flight + timing.firstBounce + timing.secondBounce;
  let snack = findSnack(state);

  for (const pickup of state.pickups) {
    if (pickup.phase !== "sail") continue;
    pickup.t += STEP_SECONDS;
    placeToss(pickup);
    if (pickup.t >= landed) {
      pickup.phase = "rest";
      state.events.push("land");
    }
  }

  for (const cookie of state.cookies) {
    const before = cookie.t;
    cookie.t += STEP_SECONDS;
    const reached = (moment: number) => before < moment && cookie.t >= moment;
    const next = (phase: Cookie["phase"]) => {
      cookie.phase = phase;
      cookie.t = 0;
    };

    if (cookie.phase === "sail") {
      placeToss(cookie);
      if (cookie.t >= landed) {
        next("rest");
        state.events.push("land");
      }
    } else if (cookie.phase === "rest") {
      // Near enough to tread on, and nothing between him and it.
      if (snack == null && distance(santa, cookie) < TUNING.cookieLure && isClearLine(state.level, santa, cookie)) {
        // He has seen it. The player has lost him.
        snack = cookie;
        santa.vx = 0;
        santa.vy = 0;
        next("lure");
        santa.pose = "spot";
        santa.aghast = 0;
        face(santa, cookie.x - santa.x, cookie.y - santa.y);
        state.events.push("spot");
      }
    } else if (cookie.phase === "lure") {
      if (cookie.t >= timing.stare && walkTo(santa, cookie, TUNING.santaSpeed)) {
        next("eat");
        santa.pose = "eat";
        santa.facing = "down";
        santa.moving = false;
        state.events.push("catch");
      }
    } else if (cookie.phase === "eat") {
      for (const bite of timing.bites) {
        if (!reached(bite)) continue;
        cookie.bites++;
        state.events.push("munch");
      }
      if (cookie.t >= timing.eat) {
        if (state.pocket.milk) {
          next("sip");
          santa.pose = "sip";
          state.events.push("sip");
        } else {
          next("beat");
          santa.pose = "full";
        }
      }
    } else if (cookie.phase === "sip") {
      if (cookie.t >= timing.sip) {
        // Milk and a cookie, as it should be: nothing for the deer to mind, and he feels the better for it.
        state.cookies = state.cookies.filter((other) => other !== cookie);
        state.eaten++;
        state.pocket.milk = false;
        state.score += SCORING.milk;
        santa.pose = "content";
        santa.aghast = timing.content;
        state.events.push("ahh");
        toast(state, `MILK AND COOKIES +${SCORING.milk}`);
        earn(state, "milk");
        if (state.hearts < TUNING.hearts) {
          state.hearts++;
          state.events.push("heart");
        }
      }
    } else if (cookie.phase === "beat") {
      if (cookie.t >= timing.beat) {
        next("belch");
        santa.pose = "belch";
        santa.burp = timing.bubble;
        state.events.push("belch");
      }
    } else if (cookie.t >= timing.belch) {
      // Out it comes, and the player has him back.
      state.cookies = state.cookies.filter((other) => other !== cookie);
      state.eaten++;
      santa.pose = "aghast";
      santa.aghast = timing.aghast;
      belch(state);
      loseHeart(state, "cookies");
    }
  }
}

/** How often each thing comes over the fence, against the others. */
const TOSS_ODDS = { cookie: 5, carrot: 3, milk: 1.5, present: 1.6 } as const;

/** Throws the next thing over the fence: a cookie, a carrot, milk or a present, by luck and by what there is room for. */
function throwSomething(state: Roundup) {
  const { pocket } = state;
  const cookieRoom = state.cookies.length < TUNING.cookieMax;
  const pickupRoom = state.pickups.length < TUNING.pickupMax;
  const lying = (kind: Pickup["kind"]) => state.pickups.some((pickup) => pickup.kind === kind);
  // The first thing over the fence in a level is always a cookie. A rigged run's first is aimed at him.
  const opening = state.cookies.length === 0 && state.time < TUNING.cookieFirst[1] + 1;
  if (state.rigged && opening && state.eaten === 0) return throwCookie(state, true);
  const odds = {
    cookie: cookieRoom ? TOSS_ODDS.cookie : 0,
    carrot: pickupRoom && !opening ? (pocket.carrots >= TUNING.carrotMax ? 1 : TOSS_ODDS.carrot) : 0,
    // Milk comes more readily to a man who needs it, and not at all while he has a glass or one is lying about.
    milk:
      pickupRoom && !opening && !pocket.milk && !lying("milk")
        ? TOSS_ODDS.milk * (state.hearts < TUNING.hearts ? 2 : 1)
        : 0,
    // One present at a time, and never the first thing over.
    present: pickupRoom && !opening && !lying("present") ? TOSS_ODDS.present : 0,
  };
  const total = odds.cookie + odds.carrot + odds.milk + odds.present;
  // Drawn whatever the odds, so the run's luck stays in step.
  let pick = random(state) * total;
  if (total === 0) return;
  if ((pick -= odds.cookie) < 0) return throwCookie(state);
  if ((pick -= odds.carrot) < 0) return throwPickup(state, "carrot");
  if ((pick -= odds.milk) < 0) return throwPickup(state, "milk");
  throwPickup(state, "present");
}

/** The stable is full: stops the clock, hands out the medal, and puts the level's card up. */
function clearLevel(state: Roundup) {
  const { santa } = state;
  const { par } = state.level;
  state.mode = "cleared";
  state.cleared++;
  state.medal = state.time <= par.gold ? "gold" : state.time <= par.silver ? "silver" : "bronze";
  state.bonus = SCORING.medal[state.medal] + SCORING.second * Math.max(0, Math.floor(par.silver - state.time));
  state.score += state.bonus;
  // A cookie half eaten is dropped; the ones still lying about stay where they are.
  state.cookies = state.cookies.filter((cookie) => cookie.phase === "rest");
  santa.flat = 0;
  santa.safe = 0;
  santa.vx = 0;
  santa.vy = 0;
  state.wind.strength = 0;
  santa.pose = "cheer";
  santa.facing = "down";
  santa.moving = false;
  state.events.push("cleared");
  earn(state, "roundup");
  if (state.medal === "gold") earn(state, "gold-medal");
  if (state.levelBells === 0) earn(state, "quiet");
  if (state.level.number >= 9) earn(state, "ten");
}

/** Where the screen's corner belongs with Santa at a spot: him in the middle, as far as the yard's edges allow. */
function cameraFor(level: Level, santa: Point, cleared: boolean): Point {
  const lowest = Math.max(0, level.yard.bottom + 7 - VIEW_HEIGHT);
  return {
    x: clamp(santa.x - VIEW_WIDTH / 2, 0, level.width - VIEW_WIDTH),
    // Back up to the stables once they are full.
    y: cleared ? 0 : clamp(santa.y - 78, 0, lowest),
  };
}

/** The screen follows Santa about the yard, and goes back up to the stables once they are full. */
function stepCamera(state: Roundup) {
  const target = cameraFor(state.level, state.santa, state.mode === "cleared");
  const ease = 1 - PortableMath.exp(-STEP_SECONDS * 6);
  for (const axis of ["x", "y"] as const) {
    state.camera[axis] += (target[axis] - state.camera[axis]) * ease;
    if (Math.abs(target[axis] - state.camera[axis]) < 0.05) state.camera[axis] = target[axis];
  }
}

/** Each gate swings shut on a full stable, and open again if a deer gets out. */
function stepGates(state: Roundup) {
  state.gates = state.level.pens.map((pen, index) => {
    const shut = pen.full || state.mode === "cleared";
    return clamp((state.gates[index] ?? 0) + (shut ? 1 : -1) * (STEP_SECONDS / 0.35), 0, 1);
  });
}

/** Moves the yard on by one step. Reads `state.events` afterwards for what happened in it. */
export function stepRoundup(state: Roundup, input: RoundupInput = NO_INPUT) {
  state.events.length = 0;
  state.tick++;
  for (const ring of state.rings) ring.age += STEP_SECONDS;
  state.rings = state.rings.filter((ring) => ring.age < 0.6);
  for (const puff of state.puffs) puff.age += STEP_SECONDS;
  state.puffs = state.puffs.filter((puff) => puff.age < 0.7);
  if (state.toasts.length > 0 && (state.toasts[0].age += STEP_SECONDS) >= TOAST_SECONDS) state.toasts.shift();

  if (state.mode === "play") {
    state.time += STEP_SECONDS;
    const { santa } = state;
    const snack = findSnack(state);
    santa.safe = Math.max(0, santa.safe - STEP_SECONDS);
    if (santa.flat > 0) {
      // Flat on his back in the snow: nothing to be done until he peels himself up.
      santa.flat -= STEP_SECONDS;
      santa.bellCooldown = Math.max(0, santa.bellCooldown - STEP_SECONDS);
      if (santa.flat <= 0) santa.pose = "walk";
    } else if (snack == null) stepSanta(state, input);
    else {
      // The pad and the bell do nothing: the cookie has him.
      santa.moving = false;
      santa.bellCooldown = Math.max(0, santa.bellCooldown - STEP_SECONDS);
    }
    santa.burp = Math.max(0, santa.burp - STEP_SECONDS);
    if (state.hat > 0 && (state.hat -= STEP_SECONDS) <= 0) {
      state.hat = 0;
      state.events.push("hat-off");
    }
    if (santa.pose === "aghast" || santa.pose === "content") {
      santa.aghast -= STEP_SECONDS;
      if (santa.aghast <= 0) santa.pose = "walk";
    }
    stepWind(state);
    stepCookies(state);
    const phase = findSnack(state)?.phase;
    stepDeer(state, phase === "beat" || phase === "belch");

    state.cookieIn -= STEP_SECONDS;
    if (state.cookieIn <= 0) {
      throwSomething(state);
      state.cookieIn = between(state, TUNING.cookieEvery[0], TUNING.cookieEvery[1]);
    }

    if (state.mode === "play" && state.deer.every((deer) => deer.mode === "penned")) clearLevel(state);
    stepGates(state);
    stepCamera(state);
    return;
  }

  if (state.mode === "over") {
    // The herd mills about a man who is not getting up.
    state.ended += STEP_SECONDS;
    state.santa.burp = Math.max(0, state.santa.burp - STEP_SECONDS);
    stepDeer(state, true);
    stepCamera(state);
    return;
  }

  state.ended += STEP_SECONDS;
  stepGates(state);
  // The last deer in still has to find its stall.
  stepDeer(state);
  stepCamera(state);
  if (input.bell && state.ended > CARD_SECONDS) {
    enterLevel(state, state.level.number + 1);
    state.events.push("next");
  }
}
