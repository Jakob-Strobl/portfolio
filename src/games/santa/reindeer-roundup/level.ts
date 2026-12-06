/**
 * The yards of Reindeer Roundup. A run is one yard after another, each a little different from the last and a little
 * harder: `makeLevel` lays one out from the run's seed and the level's number alone, so the same run always meets the
 * same yards, whatever happened in the ones before.
 */

import { pickHerd } from "./kinds";

export const STEP_SECONDS = 1 / 60;

/** How much of the world the screen shows at once: its full width, and everything above the status strip. */
export const VIEW_WIDTH = 160;
export const VIEW_HEIGHT = 134;

export type Point = { x: number; y: number };

/** Where feet can stand, in world pixels. Positions are the middle of a body's feet. */
export type Yard = { left: number; right: number; top: number; bottom: number };

/**
 * A stable stands on the yard's top fence with its gate under the middle of it. These are the measures of one whose
 * gate is at `GATE.x`, where the first yard's is; `stableOf`, `gateMouth` and `stallsOf` give those of any other.
 */
export const STABLE = { left: 48, right: 112, top: 14, bottom: 31 } as const;
/** The gap in the stable's fence: the only way in or out, and only deer fit. */
export const GATE = { x: 80, halfWidth: 9 } as const;
/** The top of every yard: the stable's fence. */
export const YARD_TOP = 40;
/** Just outside the gate, where a deer is as good as in. */
export const GATE_MOUTH = { x: GATE.x, y: 44 } as const;
/** Where penned deer stand, in the order the stalls fill: a back row, then the corners in front. */
export const STALLS = [
  { x: 80, y: 20 },
  { x: 64, y: 21 },
  { x: 96, y: 21 },
  { x: 50, y: 23 },
  { x: 110, y: 23 },
  { x: 57, y: 29 },
  { x: 103, y: 29 },
  { x: 72, y: 30 },
] as const;

export const MAX_HERD = STALLS.length;

/** A stable: where along the top fence its gate is, how many deer it holds, and whether it holds that many now. */
export type Pen = { x: number; room: number; full: boolean };

export function stableOf(pen: { x: number }): Rect {
  return {
    left: pen.x - (GATE.x - STABLE.left),
    right: pen.x + (STABLE.right - GATE.x),
    top: STABLE.top,
    bottom: STABLE.bottom,
  };
}

/** Just outside a stable's gate, where a deer is as good as in. */
export function gateMouth(pen: { x: number }): Point {
  return { x: pen.x, y: GATE_MOUTH.y };
}

export function stallsOf(pen: { x: number }): Point[] {
  return STALLS.map((stall) => ({ x: stall.x - GATE.x + pen.x, y: stall.y }));
}

/** The stable whose walls a spot along the fence is between, by its place in the level's list; -1 for none. */
export function penAt(level: Level, x: number) {
  return level.pens.findIndex((pen) => x >= stableOf(pen).left && x <= stableOf(pen).right);
}

/** Something standing in the yard to walk around. */
export type Prop = Point & { kind: "tree" | "snowman"; radius: number };

/** A round stretch of ground that isn't plain snow: ice to slide on, or a drift to wade through. */
export type Patch = Point & { kind: "ice" | "drift"; rx: number; ry: number };

export type Rect = { left: number; top: number; right: number; bottom: number };

/** What a yard may have in it besides trees: the things a level is made harder with. */
export type Feature = "ice" | "drift" | "wind" | "rocks" | "stream";

export type Level = {
  number: number;
  /** How wide the world is: the yard, and the fence either side of it. The screen shows `VIEW_WIDTH` of it at once. */
  width: number;
  yard: Yard;
  /** The stables along the top fence, left to right. Between them they hold the herd, with a stall or two over. */
  pens: Pen[];
  props: Prop[];
  /** Rock faces: ledges nothing can cross, to be walked round. */
  rocks: Rect[];
  /** A stream nothing can cross except by its bridges, which lie over it. */
  water: Rect[];
  bridges: Rect[];
  patches: Patch[];
  /** Which way the wind gusts across the yard, -1 for leftward and 1 for rightward, or 0 on a still night. */
  wind: -1 | 0 | 1;
  /** The herd, by kind (see `kinds.ts`), and where each of them starts. */
  herd: string[];
  starts: Point[];
  santa: Point;
  /**
   * The times to beat, in seconds, for a gold and a silver medal: they go by how far this yard's herd has to be
   * walked. Any finish earns bronze.
   */
  par: { gold: number; silver: number };
};

/** A fixed, irregular sequence in [0, 1) from a seed (mulberry32). */
export function createRng(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A new seed from a seed and a number, so each level of a run has a sequence of its own. */
export function mixSeed(seed: number, salt: number) {
  let mixed = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35);
  mixed ^= mixed >>> 15;
  mixed = Math.imul(mixed, 0x27d4eb2f);
  return (mixed ^ (mixed >>> 13)) | 0;
}

/** A seed from a word, for a yard everyone shares on the same day. */
export function seedFromText(text: string) {
  let seed = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) seed = Math.imul(seed ^ text.charCodeAt(index), 0x01000193);
  return seed | 0;
}

export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
}

/** How many deer a level asks for: three to begin with, one more every other level. */
export function herdSize(number: number) {
  return Math.min(MAX_HERD, 3 + Math.floor((number - 1) / 2));
}

/** From this level on a yard has two stables, one toward each end of its top fence, and neither holds the whole herd. */
export const TWO_STABLES_FROM = 5;

/**
 * Every yard is wider and longer than the screen. They grow longer with every level for a while, and wider until
 * there are two stables to keep apart, when they are two screens across.
 */
function sizeFor(number: number) {
  return {
    width: number >= TWO_STABLES_FROM ? 2 * VIEW_WIDTH : 208 + (number - 1) * 16,
    bottom: 190 + Math.min(9, number - 1) * 8,
  };
}

function layPens(random: () => number, number: number, width: number, count: number): Pen[] {
  if (number >= TWO_STABLES_FROM) {
    // Room for a little more than half the herd in each: one of them has to fill, and the other take the rest.
    const room = Math.floor(count / 2) + 1;
    return [GATE.x, width - GATE.x].map((x) => ({ x, room, full: false }));
  }
  // The first yard's stable is always in the same place. After that it may be at either end, or in the middle.
  const spots = [GATE.x, Math.round(width / 16) * 8, width - GATE.x];
  const x = number === 1 ? spots[0] : spots[Math.floor(random() * spots.length)];
  return [{ x, room: count, full: false }];
}

/** The lane from a gate down to where a herd gathers, kept clear of anything that stands still. */
function gateLane(pen: Pen): Rect {
  return { left: pen.x - 24, right: pen.x + 24, top: YARD_TOP, bottom: 88 };
}

/**
 * Picks `count` spots in a box, each at least `gap` from the others and from everything in `taken`. Gives up on a
 * spot after a few tries rather than crowd it in: a yard may end up with one tree fewer.
 */
function scatter(
  random: () => number,
  count: number,
  box: Yard,
  gap: number,
  taken: readonly Point[],
  allowed: (spot: Point) => boolean = () => true,
) {
  const spots: Point[] = [];
  for (let index = 0; index < count; index++) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const spot = {
        x: box.left + random() * (box.right - box.left),
        y: box.top + random() * (box.bottom - box.top),
      };
      if (!allowed(spot)) continue;
      if ([...taken, ...spots].some((other) => distance(other, spot) < gap)) continue;
      spots.push(spot);
      break;
    }
  }
  return spots;
}

/** The features that can turn up once the levels stop introducing them one at a time. */
const LATE_FEATURES: readonly Feature[] = ["ice", "drift", "wind", "rocks", "stream"];

/**
 * What a level has in it. The early ones each bring in one new thing beside one already met: deep snow, rock, ice,
 * a stream, then a second stable, then wind. The later ones mix three, and later still four.
 */
function featuresFor(random: () => number, number: number): Feature[] {
  const early: Feature[][] = [
    ["drift"],
    ["rocks", "drift"],
    ["ice", "rocks"],
    ["stream", "ice"],
    ["rocks", "drift"],
    ["wind", "stream"],
  ];
  if (number <= early.length) return early[number - 1];
  const pool = [...LATE_FEATURES];
  const picked: Feature[] = [];
  const count = number >= 11 ? 4 : 3;
  while (picked.length < count && pool.length > 0) picked.push(...pool.splice(Math.floor(random() * pool.length), 1));
  return picked;
}

const STREAM_WIDTH = 9;
const BRIDGE_WIDTH = 16;
const ROCK_THICK = 8;

function overlaps(a: Rect, b: Rect, margin: number) {
  return (
    a.left - margin < b.right && a.right + margin > b.left && a.top - margin < b.bottom && a.bottom + margin > b.top
  );
}

/**
 * A stream in from one side of the yard, about half way across, with a bridge over it, or two if it is a long one.
 * The far end is open ground, so there is always a way round as well as a way over.
 */
function layStream(random: () => number, yard: Yard, width: number) {
  const fromLeft = random() < 0.5;
  const top = Math.round(yard.top + 54 + random() * (yard.bottom - yard.top - 54 - 36));
  const reach = Math.round((yard.right - yard.left) * (0.45 + random() * 0.2));
  const water: Rect = fromLeft
    ? { left: 0, right: yard.left + reach, top, bottom: top + STREAM_WIDTH }
    : { left: yard.right - reach, right: width, top, bottom: top + STREAM_WIDTH };
  const count = reach > 150 ? 2 : 1;
  // Each bridge is somewhere in its own stretch of the stream, clear of the bank at one end and the fence at the other.
  const stretch = (reach - 18 - 14) / count;
  const bridges = Array.from({ length: count }, (_, index): Rect => {
    const along = Math.round(18 + index * stretch + random() * Math.max(0, stretch - BRIDGE_WIDTH - 12));
    const left = fromLeft ? yard.left + along : yard.right - along - BRIDGE_WIDTH;
    return { left, right: left + BRIDGE_WIDTH, top: top - 3, bottom: top + STREAM_WIDTH + 3 };
  });
  return { water, bridges };
}

/**
 * Rock: ledges that lie across the yard and spines that run down it, each clear of every gate's lane, with room to
 * walk a deer between it and anything else that blocks the way.
 */
function layRocks(random: () => number, yard: Yard, pens: readonly Pen[], water: readonly Rect[]) {
  const rocks: Rect[] = [];
  const across = yard.right - yard.left;
  const down = yard.bottom - yard.top;
  const wanted = 2 + Math.floor(random() * 2) + (across > 280 ? 1 : 0);
  for (let attempt = 0; attempt < 50 && rocks.length < wanted; attempt++) {
    const spine = random() < 0.4;
    const width = spine ? ROCK_THICK : Math.round(30 + random() * 28);
    const height = spine ? Math.round(26 + random() * 22) : ROCK_THICK;
    const left = Math.round(yard.left + 14 + random() * (across - 28 - width));
    const top = Math.round(yard.top + 36 + random() * (down - 36 - 24 - height));
    const rock: Rect = { left, right: left + width, top, bottom: top + height };
    if (pens.some((pen) => overlaps(rock, gateLane(pen), 4))) continue;
    if ([...rocks, ...water].some((other) => overlaps(rock, other, 26))) continue;
    rocks.push(rock);
  }
  return rocks;
}

export function makeLevel(runSeed: number, number: number): Level {
  const random = createRng(mixSeed(runSeed, number));
  const { width, bottom } = sizeFor(number);
  const yard: Yard = { left: 7, right: width - 7, top: YARD_TOP, bottom };
  const count = herdSize(number);
  const pens = layPens(random, number, width, count);
  // Santa starts outside the first stable.
  const santa = { x: pens[0].x, y: 62 };
  const inner: Yard = { left: yard.left + 12, right: yard.right - 12, top: yard.top + 22, bottom: yard.bottom - 8 };
  const wide = yard.right - yard.left > 280;
  const inGateLane = (spot: Point) => pens.some((pen) => Math.abs(spot.x - pen.x) < 24 && spot.y < 84);

  const features = featuresFor(random, number);
  let props: Prop[];
  let starts: Point[];
  const patches: Patch[] = [];
  const water: Rect[] = [];
  const bridges: Rect[] = [];
  if (features.includes("stream")) {
    const stream = layStream(random, yard, width);
    water.push(stream.water);
    bridges.push(...stream.bridges);
  }
  const rocks = features.includes("rocks") ? layRocks(random, yard, pens, water) : [];
  const walls = [...rocks, ...water];
  /** Clear of anything that blocks the way, by a margin. */
  const open = (spot: Point, margin: number) =>
    walls.every((wall) => !overlaps({ left: spot.x, right: spot.x, top: spot.y, bottom: spot.y }, wall, margin));
  if (number === 1) {
    // The first yard is always the same shape: a few trees, a snowman, a drift, and three deer down the far end, one
    // of them near enough to be on the screen from the start.
    props = [
      { kind: "tree", x: 24, y: 70, radius: 6 },
      { kind: "snowman", x: 137, y: 84, radius: 6 },
      { kind: "tree", x: 182, y: 60, radius: 6 },
      { kind: "tree", x: 62, y: 172, radius: 6 },
      { kind: "tree", x: 150, y: 152, radius: 6 },
    ];
    patches.push({ kind: "drift", x: 104, y: 164, rx: 19, ry: 9 });
    starts = [
      { x: 38, y: 136 },
      { x: 122, y: 110 },
      { x: 176, y: 172 },
    ].map((spot) => ({ x: spot.x + (random() - 0.5) * 18, y: spot.y + (random() - 0.5) * 11 }));
  } else {
    // More trees in a wider yard.
    const trees = 2 + Math.floor(random() * 3) + (wide ? 2 : 1);
    const standing = scatter(random, trees + 1, inner, 30, [santa], (spot) => !inGateLane(spot) && open(spot, 16));
    props = standing.map((spot, index) => ({
      kind: index === 0 ? "snowman" : "tree",
      x: Math.round(spot.x),
      y: Math.round(spot.y),
      radius: 6,
    }));
    for (const kind of ["ice", "drift"] as const) {
      if (!features.includes(kind)) continue;
      // A few of each, clear of the trees and of every gate's mouth.
      const spots = scatter(random, 2 + Math.floor(random() * 2) + (wide ? 1 : 0), inner, 24, props, (spot) => {
        return (
          pens.every((pen) => distance(spot, gateMouth(pen)) > 34) &&
          open(spot, 6) &&
          patches.every((other) => distance(other, spot) > 46)
        );
      });
      for (const spot of spots) {
        patches.push({
          kind,
          x: Math.round(spot.x),
          y: Math.round(spot.y),
          rx: Math.round(kind === "ice" ? 18 + random() * 10 : 14 + random() * 9),
          ry: Math.round(kind === "ice" ? 10 + random() * 6 : 8 + random() * 5),
        });
      }
    }
    // The herd starts in the far half of the yard.
    const far: Yard = { ...inner, top: (yard.top + yard.bottom) / 2 + 6 };
    starts = scatter(random, count, far, 17, props, (spot) => open(spot, 8));
    // A crowded yard may have run out of room: the stragglers line up along the bottom fence.
    while (starts.length < count) starts.push({ x: 24 + starts.length * 16, y: yard.bottom - 4 });
  }

  const windy = features.includes("wind");
  // How far the herd has to be walked: from where each deer starts to the nearest gate, as the crow flies. A patient
  // herder, the autopilot, takes about a second for every twelve pixels of that, and longer for what is in the way:
  // a little for each rock, a lot for a stream. Measured over a few hundred yards.
  const walk = starts.reduce((sum, spot) => sum + Math.min(...pens.map((pen) => distance(spot, gateMouth(pen)))), 0);
  const patient = walk * 0.085 + rocks.length * 2 + water.length * 15 + (windy ? 4 : 0);
  return {
    number,
    width,
    yard,
    pens,
    props,
    rocks,
    water,
    bridges,
    patches,
    wind: windy ? (random() < 0.5 ? -1 : 1) : 0,
    herd: pickHerd(random, number, count),
    starts,
    santa,
    // Gold is a little slower than the patient herder: a tidy roundup, one deer at a time. Silver is nearly twice
    // as long, which leaves room for deer to get away and be fetched again.
    par: { gold: Math.round(patient * 1.1), silver: Math.round(patient * 1.9) },
  };
}

/** What is underfoot at a spot. */
export function surfaceAt(level: Level, x: number, y: number): "snow" | "ice" | "drift" {
  for (const patch of level.patches) {
    const dx = (x - patch.x) / patch.rx;
    const dy = (y - patch.y) / patch.ry;
    if (dx * dx + dy * dy <= 1) return patch.kind;
  }
  return "snow";
}

function within(rect: Rect, x: number, y: number, margin = 0) {
  return x >= rect.left - margin && x <= rect.right + margin && y >= rect.top - margin && y <= rect.bottom + margin;
}

/** Rock, or water with no bridge over it: nothing can stand here. */
export function isBlocked(level: Level, x: number, y: number) {
  if (level.rocks.some((rock) => within(rock, x, y, 2))) return true;
  if (!level.water.some((water) => within(water, x, y))) return false;
  // On a bridge, clear of its rails.
  return !level.bridges.some((bridge) => x >= bridge.left + 2 && x <= bridge.right - 2 && within(bridge, x, y));
}

/** Where Santa can stand: inside the fence, and not in rock or water. */
export function inYard(level: Level, x: number, y: number) {
  const { yard } = level;
  return x >= yard.left && x <= yard.right && y >= yard.top && y <= yard.bottom && !isBlocked(level, x, y);
}

/** Whether a body could walk the straight line between two spots without meeting rock, water or a fence. */
export function isClearLine(level: Level, from: Point, to: Point) {
  const steps = Math.max(1, Math.ceil(distance(from, to) / 3));
  for (let step = 0; step <= steps; step++) {
    const x = from.x + ((to.x - from.x) * step) / steps;
    const y = from.y + ((to.y - from.y) * step) / steps;
    if (!inYard(level, x, y)) return false;
  }
  return true;
}

/** Deer fit through a gate and into its stable, unless it is full, when the gate is shut; Santa never does. */
export function deerCanStand(level: Level, x: number, y: number) {
  if (inYard(level, x, y)) return true;
  if (y > YARD_TOP || y < STABLE.top) return false;
  return level.pens.some((pen) => {
    if (pen.full) return false;
    if (y >= STABLE.bottom) return Math.abs(x - pen.x) <= GATE.halfWidth;
    return within(stableOf(pen), x, y);
  });
}
