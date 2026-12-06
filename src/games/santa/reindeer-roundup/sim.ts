/**
 * Reindeer Roundup's rules, with no drawing and no clock of their own: `stepRoundup` moves the yard on by one sixtieth
 * of a second from the player's input. The same seed and the same inputs always give the same run, so a run can be
 * tested, replayed or filmed frame by frame.
 *
 * A run is one yard after another (see `level.ts`). Filling the stable clears a level and earns a medal for the time
 * it took; the bell then opens the next yard, and the score carries on.
 */

import {
  clamp,
  deerCanStand,
  distance,
  GATE,
  GATE_MOUTH,
  inYard,
  type Level,
  makeLevel,
  type Point,
  STABLE,
  STALLS,
  STEP_SECONDS,
  VIEW_HEIGHT,
  YARD_TOP,
} from "./level";

export { GATE, GATE_MOUTH, type Level, type Point, STABLE, STALLS, STEP_SECONDS, YARD_TOP };

/** Tuning. Speeds are pixels a second; a yard is 146 pixels wide. */
export const TUNING = {
  santaSpeed: 48,
  /** A deer starts to edge away once Santa is this close... */
  fearRadius: 38,
  /** ...and is at full trot by the time he is this close. */
  fearNear: 9,
  deerWalk: 10,
  /** A little faster than Santa, so a pushed deer keeps a few steps ahead instead of being run over. */
  deerTrot: 56,
  /** How far the bell carries: a third of the yard's width. Penned deer inside it bolt back out of the stable. */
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
  /** How long he stands appalled afterwards; he can be walked again at once. */
  aghast: 1,
} as const;

export type Medal = "gold" | "silver" | "bronze";

export const SCORING = {
  deer: 100,
  medal: { gold: 500, silver: 250, bronze: 100 },
  /** For every whole second under the silver time. */
  second: 10,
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
  /** The bell was pressed on this step. */
  bell: boolean;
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
  | "cookie"
  | "land"
  | "spot"
  | "catch"
  | "munch"
  | "belch"
  | "scatter";

export type Deer = Point & {
  vx: number;
  vy: number;
  facing: Facing;
  /** `free` in the yard; `penned` in the stable; `spooked` back out of the stable by the bell or a belch. */
  mode: "free" | "penned" | "spooked";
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
};

export type Santa = Point & {
  facing: Facing;
  stride: number;
  moving: boolean;
  bellCooldown: number;
  pose: "walk" | "spot" | "eat" | "full" | "belch" | "aghast" | "cheer";
  /** Seconds of standing appalled left. */
  aghast: number;
  /** Seconds the belch's speech bubble has left. It follows him once he can walk again. */
  burp: number;
};

export type Cookie = Point & {
  /**
   * `sail` over the fence, then `rest` on the snow until Santa strays too close. From there it is his, and he is not
   * the player's: `lure` as he walks up to it, `eat`, a quiet `beat`, and the `belch`.
   */
  phase: "sail" | "rest" | "lure" | "eat" | "beat" | "belch";
  /** Seconds into the phase. */
  t: number;
  /** Height off the ground. */
  z: number;
  from: Point;
  to: Point;
  bites: number;
};

export type CookiePlan = "luck" | "always" | "never";

export type RoundupOptions = {
  /** The run's seed: every yard of it, and all its luck, come from this. */
  seed: number;
  /** The level to start on, from 1, and the score to start with: where an earlier visit left off. */
  level?: number;
  score?: number;
  /**
   * How cookies come. Left to `luck`, the first arrives a while into the run and lands somewhere in the yard. A
   * playtest's `always` throws one at Santa's feet straight away, and its belch empties the stable every time.
   */
  cookie?: CookiePlan;
  /** `gate` starts with two deer in, the third a few steps from the gate and Santa down the yard: a run nearly won. */
  stage?: "start" | "gate";
};

export type Roundup = {
  /** `cleared`: the stable is full and the level's card is up, until the bell opens the next yard. */
  mode: "play" | "cleared";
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
  /** How far down the yard the screen has scrolled, in pixels: it follows Santa. */
  camera: number;
  /** News for the top of the screen, oldest first; the first is the one showing. */
  toasts: { text: string; age: number }[];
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
  /** 0 with the gate open, 1 once it has swung shut on a full stable. */
  gate: number;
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

function makeDeer(x: number, y: number): Deer {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    facing: x < GATE.x ? "right" : "left",
    mode: "free",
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
  };
}

/** The third deer of a staged run, and where Santa waits: far enough off that it stands calm. */
const GATE_STAGE = { deer: { x: 80, y: 72 }, santa: { x: 80, y: 114 } };

/** Puts a line of news at the top of the screen, after any already waiting. */
export function toast(state: Roundup, text: string) {
  state.toasts.push({ text, age: 0 });
}

/** Lays out a level's yard and puts Santa and a fresh herd in it. The score and the run's luck carry over. */
function enterLevel(state: Roundup, number: number) {
  const level = makeLevel(state.run, number);
  state.level = level;
  state.mode = "play";
  state.medal = undefined;
  state.bonus = 0;
  state.time = 0;
  state.ended = 0;
  state.camera = 0;
  state.gate = 0;
  state.rings = [];
  state.cookies = [];
  state.santa = {
    ...level.santa,
    facing: "down",
    stride: 0,
    moving: false,
    bellCooldown: 0,
    pose: "walk",
    aghast: 0,
    burp: 0,
  };
  state.deer = level.starts.map((spot) => {
    const deer = makeDeer(spot.x, spot.y);
    // So the herd doesn't all start to graze on the same frame.
    deer.idle = between(state, 0.4, 2);
    return deer;
  });
  // Drawn even when the answer is fixed, so a seed's herd behaves the same whatever the plan.
  const first = between(state, TUNING.cookieFirst[0], TUNING.cookieFirst[1]);
  state.cookieIn = state.plan === "never" ? Infinity : state.plan === "always" ? 0.6 : first;
  toast(state, `LEVEL ${number}`);
}

export function createRoundup(options: RoundupOptions): Roundup {
  const plan = options.cookie ?? "luck";
  const run = options.seed | 0;
  const start = Math.max(1, Math.floor(options.level ?? 1));
  const state: Roundup = {
    mode: "play",
    run,
    level: makeLevel(run, start),
    score: Math.max(0, Math.floor(options.score ?? 0)),
    cleared: 0,
    bonus: 0,
    time: 0,
    tick: 0,
    ended: 0,
    camera: 0,
    toasts: [],
    plan,
    santa: {
      x: GATE.x,
      y: 62,
      facing: "down",
      stride: 0,
      moving: false,
      bellCooldown: 0,
      pose: "walk",
      aghast: 0,
      burp: 0,
    },
    deer: [],
    cookies: [],
    cookieIn: Infinity,
    rigged: plan === "always",
    eaten: 0,
    rings: [],
    bells: 0,
    escapes: 0,
    gate: 0,
    events: [],
    seed: run,
  };
  enterLevel(state, start);
  if (options.stage === "gate") {
    state.deer.forEach((deer, index) => {
      if (index < 2) Object.assign(deer, STALLS[index], { mode: "penned", stall: index, facing: "down", scored: true });
      else Object.assign(deer, GATE_STAGE.deer, { idle: 3 });
    });
    Object.assign(state.santa, GATE_STAGE.santa, { facing: "up" });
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

/** Sends a penned deer back out through the gate, to somewhere in the yard. */
function spook(state: Roundup, deer: Deer) {
  deer.mode = "spooked";
  deer.stall = -1;
  deer.alarm = 0.5;
  deer.speed = TUNING.spookSpeed;
  const { yard } = state.level;
  deer.path = [
    { x: GATE.x, y: STABLE.bottom + 2 },
    { x: GATE.x, y: YARD_TOP + 6 },
    { x: clamp(GATE.x + between(state, -60, 60), yard.left + 8, yard.right - 8), y: between(state, 72, 116) },
  ];
  state.escapes++;
  state.events.push("spooked");
}

/** Sets a loose deer dashing away from Santa, but never quite straight: `spread` widens how far off the line. */
function startle(state: Roundup, deer: Deer, spread = 1) {
  const { santa } = state;
  const gap = distance(deer, santa);
  const away = gap > 0.5 ? Math.atan2(deer.y - santa.y, deer.x - santa.x) : between(state, 0, Math.PI * 2);
  const veer = between(state, TUNING.scatterMin, TUNING.scatterMax) * spread * (random(state) < 0.5 ? -1 : 1);
  deer.hurry = TUNING.hurrySeconds;
  deer.hurryX = Math.cos(away + veer);
  deer.hurryY = Math.sin(away + veer);
  deer.alarm = 0.35;
}

function ringBell(state: Roundup) {
  const { santa } = state;
  santa.bellCooldown = TUNING.bellCooldown;
  state.bells++;
  state.rings.push({ x: santa.x, y: santa.y, age: 0 });
  state.events.push("bell");

  for (const deer of state.deer) {
    const gap = distance(deer, santa);
    if (gap > TUNING.bellRadius) continue;
    if (deer.mode === "penned") spook(state, deer);
    else if (deer.mode === "free") startle(state, deer);
  }
}

function stepSanta(state: Roundup, input: RoundupInput) {
  const { santa } = state;
  santa.bellCooldown = Math.max(0, santa.bellCooldown - STEP_SECONDS);
  let { x, y } = input;
  const push = Math.hypot(x, y);
  if (push > 1) {
    x /= push;
    y /= push;
  }
  santa.moving = push > 0.15;
  if (santa.moving) {
    const before = { x: santa.x, y: santa.y };
    slide(state.level, santa, x * TUNING.santaSpeed * STEP_SECONDS, y * TUNING.santaSpeed * STEP_SECONDS, inYard);
    santa.stride += distance(before, santa);
    face(santa, x, y);
  }
  if (input.bell) {
    if (santa.bellCooldown <= 0) ringBell(state);
    else state.events.push("bell-wait");
  }
}

function pen(state: Roundup, deer: Deer) {
  deer.mode = "penned";
  deer.hurry = 0;
  deer.alarm = 0;
  const taken = new Set(state.deer.map((other) => other.stall));
  deer.stall = STALLS.findIndex((_, index) => !taken.has(index));
  if (!deer.scored) {
    deer.scored = true;
    state.score += SCORING.deer;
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

function stepFreeDeer(state: Roundup, deer: Deer) {
  const { santa } = state;
  let wantX = 0;
  let wantY = 0;
  let pressed = false;

  if (deer.hurry > 0) {
    deer.hurry -= STEP_SECONDS;
    const pace = TUNING.hurrySpeed * (0.45 + 0.55 * Math.max(0, deer.hurry / TUNING.hurrySeconds));
    wantX = deer.hurryX * pace;
    wantY = deer.hurryY * pace;
  } else {
    const gap = distance(deer, santa);
    if (gap < TUNING.fearRadius) {
      // The closer Santa is, the brisker the deer; always straight away from him.
      pressed = true;
      const fear = clamp(1 - (gap - TUNING.fearNear) / (TUNING.fearRadius - TUNING.fearNear), 0, 1);
      const pace = TUNING.deerWalk + (TUNING.deerTrot - TUNING.deerWalk) * fear;
      const dx = gap > 0.01 ? (deer.x - santa.x) / gap : 0;
      const dy = gap > 0.01 ? (deer.y - santa.y) / gap : 1;
      wantX = dx * pace;
      wantY = dy * pace;
    } else {
      deer.idle -= STEP_SECONDS;
      if (deer.idle <= 0) {
        if (random(state) < 0.4) {
          const angle = between(state, 0, Math.PI * 2);
          deer.wanderX = Math.cos(angle) * 8;
          deer.wanderY = Math.sin(angle) * 8;
          deer.idle = between(state, 0.5, 1.3);
        } else {
          deer.wanderX = 0;
          deer.wanderY = 0;
          deer.idle = between(state, 0.9, 2.6);
        }
      }
      wantX = deer.wanderX;
      wantY = deer.wanderY;
    }
    if (Math.abs(deer.x - GATE.x) <= GATE.halfWidth + 2 && deer.y <= 52) {
      wantY -= TUNING.gatePull;
      wantX += clamp((GATE.x - deer.x) * 3, -14, 14);
    }
  }

  // Deer don't turn on a sixpence: their pace eases toward what they want.
  const ease = 1 - Math.exp(-STEP_SECONDS * 10);
  deer.vx += (wantX - deer.vx) * ease;
  deer.vy += (wantY - deer.vy) * ease;

  const before = { x: deer.x, y: deer.y };
  const blocked = slide(state.level, deer, deer.vx * STEP_SECONDS, deer.vy * STEP_SECONDS, deerCanStand);
  if (deer.hurry > 0) {
    // A dashing deer comes off a fence the way a ball does.
    if (blocked.x) deer.hurryX *= -1;
    if (blocked.y) deer.hurryY *= -1;
  }
  const moved = distance(before, deer);
  deer.stride += moved;
  deer.moving = moved > 0.05;
  face(deer, deer.x - before.x, deer.y - before.y);

  // Cornered with Santa bearing down: it breaks for the middle of the yard, past him if it has to.
  const wanted = Math.hypot(deer.vx, deer.vy) * STEP_SECONDS;
  if (pressed && wanted > 0.2 && moved < wanted * 0.3) deer.stuck += STEP_SECONDS;
  else deer.stuck = Math.max(0, deer.stuck - STEP_SECONDS * 2);
  if (deer.stuck > 0.45) {
    const { yard } = state.level;
    const out = Math.atan2((yard.top + yard.bottom) / 2 - deer.y, GATE.x - deer.x) + between(state, -0.5, 0.5);
    deer.hurry = TUNING.hurrySeconds * 0.7;
    deer.hurryX = Math.cos(out);
    deer.hurryY = Math.sin(out);
    deer.alarm = 0.35;
    deer.stuck = 0;
    state.events.push("dash");
  }

  if (deer.y <= STABLE.bottom) pen(state, deer);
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
    if (deer.alarm > 0) deer.alarm -= STEP_SECONDS;
    if (deer.mode === "free") {
      if (watching) {
        deer.vx = 0;
        deer.vy = 0;
        deer.hurry = 0;
        face(deer, state.santa.x - deer.x, state.santa.y - deer.y);
      } else stepFreeDeer(state, deer);
    } else if (deer.mode === "penned") {
      if (walkTo(deer, STALLS[deer.stall], 30)) deer.facing = "down";
    } else stepSpookedDeer(state, deer);
  }

  // Deer in the yard keep a body's width apart.
  const yard = state.deer.filter((deer) => deer.mode === "free");
  for (let first = 0; first < yard.length; first++) {
    for (let second = first + 1; second < yard.length; second++) {
      const a = yard[first];
      const b = yard[second];
      const gap = distance(a, b);
      if (gap >= 11 || gap < 0.01) continue;
      const push = (11 - gap) / 2;
      const dx = ((a.x - b.x) / gap) * push;
      const dy = ((a.y - b.y) / gap) * push;
      if (deerCanStand(state.level, a.x + dx, a.y + dy)) {
        a.x += dx;
        a.y += dy;
      }
      if (deerCanStand(state.level, b.x - dx, b.y - dy)) {
        b.x -= dx;
        b.y -= dy;
      }
    }
  }
}

/** How far a cookie skips on, over its two hops, from where it first touches down. */
const COOKIE_SKIP = 13;

/** Where the cookie is `t` seconds after it came over the fence: one long arc, two hops, then still. */
function placeCookie(cookie: Cookie) {
  const { flight, firstBounce, secondBounce } = COOKIE_TIMING;
  const run = { x: cookie.to.x - cookie.from.x, y: cookie.to.y - cookie.from.y };
  const length = Math.hypot(run.x, run.y);
  const along = (extra: number) => ({
    x: cookie.to.x + (run.x / length) * extra,
    y: cookie.to.y + (run.y / length) * extra,
  });
  const t = cookie.t;
  let spot: Point;
  if (t < flight) {
    const u = t / flight;
    spot = { x: cookie.from.x + run.x * u, y: cookie.from.y + run.y * u };
    cookie.z = 14 * (1 - u) + 22 * Math.sin(Math.PI * u);
  } else if (t < flight + firstBounce) {
    const u = (t - flight) / firstBounce;
    spot = along(9 * u);
    cookie.z = 7 * Math.sin(Math.PI * u);
  } else if (t < flight + firstBounce + secondBounce) {
    const u = (t - flight - firstBounce) / secondBounce;
    spot = along(9 + 4 * u);
    cookie.z = 3 * Math.sin(Math.PI * u);
  } else {
    spot = along(COOKIE_SKIP);
    cookie.z = 0;
  }
  cookie.x = spot.x;
  cookie.y = spot.y;
}

/** Somewhere in the open yard for a cookie to land: clear of Santa, the gate, the tree and the other cookies. */
function pickLanding(state: Roundup): Point {
  const { yard, props } = state.level;
  let spot: Point = { x: GATE.x, y: 100 };
  for (let attempt = 0; attempt < 8; attempt++) {
    spot = { x: between(state, yard.left + 11, yard.right - 11), y: between(state, yard.top + 20, yard.bottom - 7) };
    const clear =
      distance(spot, state.santa) > 30 &&
      distance(spot, GATE_MOUTH) > 26 &&
      props.every((obstacle) => distance(spot, obstacle) > 14) &&
      state.cookies.every((cookie) => distance(spot, cookie.to) > 24);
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
  const { santa } = state;
  const { yard } = state.level;
  const fromRight = random(state) < 0.5;
  // At his feet means a few steps toward the middle of the yard, where there is room for it.
  const lean = Math.atan2((yard.top + yard.bottom) / 2 - santa.y, GATE.x - santa.x);
  const landing = atSanta
    ? { x: santa.x + Math.cos(lean) * 9, y: clamp(santa.y + Math.sin(lean) * 9, yard.top + 6, yard.bottom - 2) }
    : pickLanding(state);
  const from = { x: fromRight ? 170 : -10, y: clamp(landing.y - 24, yard.top + 4, yard.bottom - 30) };
  // It skips on a little after it first touches down; aim short by that much.
  const run = Math.hypot(landing.x - from.x, landing.y - from.y);
  const to = {
    x: landing.x - ((landing.x - from.x) / run) * COOKIE_SKIP,
    y: landing.y - ((landing.y - from.y) / run) * COOKIE_SKIP,
  };
  const cookie: Cookie = { phase: "sail", t: 0, x: 0, y: 0, z: 0, from, to, bites: 0 };
  placeCookie(cookie);
  state.cookies.push(cookie);
  state.events.push("cookie");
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

  for (const cookie of state.cookies) {
    const before = cookie.t;
    cookie.t += STEP_SECONDS;
    const reached = (moment: number) => before < moment && cookie.t >= moment;
    const next = (phase: Cookie["phase"]) => {
      cookie.phase = phase;
      cookie.t = 0;
    };

    if (cookie.phase === "sail") {
      placeCookie(cookie);
      if (cookie.t >= landed) {
        next("rest");
        state.events.push("land");
      }
    } else if (cookie.phase === "rest") {
      if (snack == null && distance(santa, cookie) < TUNING.cookieLure) {
        // He has seen it. The player has lost him.
        snack = cookie;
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
        next("beat");
        santa.pose = "full";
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
    }
  }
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
  santa.pose = "cheer";
  santa.facing = "down";
  santa.moving = false;
  state.events.push("cleared");
}

/** The screen follows Santa down the yard, and goes back up to the stable once it is full. */
function stepCamera(state: Roundup) {
  const lowest = Math.max(0, state.level.yard.bottom + 7 - VIEW_HEIGHT);
  const target = state.mode === "play" ? clamp(state.santa.y - 78, 0, lowest) : 0;
  state.camera += (target - state.camera) * (1 - Math.exp(-STEP_SECONDS * 6));
  if (Math.abs(target - state.camera) < 0.05) state.camera = target;
}

/** Moves the yard on by one step. Reads `state.events` afterwards for what happened in it. */
export function stepRoundup(state: Roundup, input: RoundupInput = NO_INPUT) {
  state.events.length = 0;
  state.tick++;
  for (const ring of state.rings) ring.age += STEP_SECONDS;
  state.rings = state.rings.filter((ring) => ring.age < 0.6);
  if (state.toasts.length > 0 && (state.toasts[0].age += STEP_SECONDS) >= TOAST_SECONDS) state.toasts.shift();

  if (state.mode === "play") {
    state.time += STEP_SECONDS;
    const { santa } = state;
    const snack = findSnack(state);
    if (snack == null) stepSanta(state, input);
    else {
      // The pad and the bell do nothing: the cookie has him.
      santa.moving = false;
      santa.bellCooldown = Math.max(0, santa.bellCooldown - STEP_SECONDS);
    }
    santa.burp = Math.max(0, santa.burp - STEP_SECONDS);
    if (santa.pose === "aghast") {
      santa.aghast -= STEP_SECONDS;
      if (santa.aghast <= 0) santa.pose = "walk";
    }
    stepCookies(state);
    const phase = findSnack(state)?.phase;
    stepDeer(state, phase === "beat" || phase === "belch");

    state.cookieIn -= STEP_SECONDS;
    if (state.cookieIn <= 0 && state.cookies.length < TUNING.cookieMax) {
      // A rigged run's first cookie is the only one aimed at him.
      throwCookie(state, state.rigged && state.eaten === 0 && state.cookies.length === 0);
      state.cookieIn = between(state, TUNING.cookieEvery[0], TUNING.cookieEvery[1]);
    }

    if (state.deer.every((deer) => deer.mode === "penned")) clearLevel(state);
    stepCamera(state);
    return;
  }

  state.ended += STEP_SECONDS;
  state.gate = Math.min(1, state.gate + STEP_SECONDS / 0.35);
  // The last deer in still has to find its stall.
  stepDeer(state);
  stepCamera(state);
  if (input.bell && state.ended > CARD_SECONDS) {
    enterLevel(state, state.level.number + 1);
    state.events.push("next");
  }
}
