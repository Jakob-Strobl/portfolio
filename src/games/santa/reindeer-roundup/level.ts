/**
 * The yards of Reindeer Roundup. A run is one yard after another, each a little different from the last and a little
 * harder: `makeLevel` lays one out from the run's seed and the level's number alone, so the same run always meets the
 * same yards, whatever happened in the ones before.
 */

import { pickHerd } from "./kinds";

export const STEP_SECONDS = 1 / 60;

/** How much of the world the screen shows at once, top to bottom: everything above the status strip. */
export const VIEW_HEIGHT = 134;

export type Point = { x: number; y: number };

/** Where feet can stand, in world pixels. Positions are the middle of a body's feet. */
export type Yard = { left: number; right: number; top: number; bottom: number };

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

/** Something standing in the yard to walk around. */
export type Prop = Point & { kind: "tree" | "snowman"; radius: number };

/** A round stretch of ground that isn't plain snow: ice to slide on, or a drift to wade through. */
export type Patch = Point & { kind: "ice" | "drift"; rx: number; ry: number };

/** What a yard may have in it besides trees: the things a level is made harder with. */
export type Feature = "ice" | "drift" | "wind";

export type Level = {
  number: number;
  yard: Yard;
  props: Prop[];
  patches: Patch[];
  /** Which way the wind gusts across the yard, -1 for leftward and 1 for rightward, or 0 on a still night. */
  wind: -1 | 0 | 1;
  /** The herd, by kind (see `kinds.ts`), and where each of them starts. */
  herd: string[];
  starts: Point[];
  santa: Point;
  /** The times to beat, in seconds, for a gold and a silver medal. Any finish earns bronze. */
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

/** The yard grows a little longer with every level, until it is a screen and a half. */
function yardFor(number: number): Yard {
  return { left: 7, right: 153, top: YARD_TOP, bottom: 150 + Math.min(8, number - 1) * 8 };
}

/** The lane up the middle to the gate, kept clear of anything that stands still. */
function inGateLane(spot: Point) {
  return Math.abs(spot.x - GATE.x) < 24 && spot.y < 84;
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
const LATE_FEATURES: readonly Feature[] = ["ice", "drift", "wind"];

/** What a level has in it: the early ones bring in one new thing each, the later ones mix two or three. */
function featuresFor(random: () => number, number: number): Feature[] {
  const early: Feature[][] = [[], ["drift"], ["ice"], ["ice", "drift"], ["drift"], ["wind"]];
  if (number <= early.length) return early[number - 1];
  const pool = [...LATE_FEATURES];
  const picked: Feature[] = [];
  const count = number >= 10 ? 3 : 2;
  while (picked.length < count && pool.length > 0) picked.push(...pool.splice(Math.floor(random() * pool.length), 1));
  return picked;
}

export function makeLevel(runSeed: number, number: number): Level {
  const random = createRng(mixSeed(runSeed, number));
  const yard = yardFor(number);
  const santa = { x: GATE.x, y: 62 };
  const count = herdSize(number);
  const inner: Yard = { left: yard.left + 12, right: yard.right - 12, top: yard.top + 22, bottom: yard.bottom - 8 };

  const features = featuresFor(random, number);
  let props: Prop[];
  let starts: Point[];
  const patches: Patch[] = [];
  if (number === 1) {
    // The first yard is always the same shape: a tree, a snowman, and three deer down the far end.
    props = [
      { kind: "tree", x: 24, y: 70, radius: 6 },
      { kind: "snowman", x: 137, y: 84, radius: 6 },
    ];
    starts = [
      { x: 34, y: 122 },
      { x: 124, y: 112 },
      { x: 84, y: 138 },
    ].map((spot) => ({ x: spot.x + (random() - 0.5) * 18, y: spot.y + (random() - 0.5) * 11 }));
  } else {
    const trees = 1 + Math.floor(random() * 3);
    const standing = scatter(random, trees + 1, inner, 30, [santa], (spot) => !inGateLane(spot));
    props = standing.map((spot, index) => ({
      kind: index === 0 ? "snowman" : "tree",
      x: Math.round(spot.x),
      y: Math.round(spot.y),
      radius: 6,
    }));
    for (const kind of ["ice", "drift"] as const) {
      if (!features.includes(kind)) continue;
      // One or two of each, clear of the trees and of the gate's mouth.
      const spots = scatter(random, 1 + Math.floor(random() * 2), inner, 24, props, (spot) => {
        return distance(spot, GATE_MOUTH) > 34 && patches.every((other) => distance(other, spot) > 46);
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
    starts = scatter(random, count, far, 17, props);
    // A crowded yard may have run out of room: the stragglers line up along the bottom fence.
    while (starts.length < count) starts.push({ x: 24 + starts.length * 16, y: yard.bottom - 6 });
  }

  const length = yard.bottom - yard.top;
  return {
    number,
    yard,
    props,
    patches,
    wind: features.includes("wind") ? (random() < 0.5 ? -1 : 1) : 0,
    herd: pickHerd(random, number, count),
    starts,
    santa,
    // Gold takes a brisk, tidy roundup; silver leaves room for a deer or two to get away once.
    par: { gold: Math.round(count * 5 + length / 22), silver: Math.round(6 + count * 8 + length / 11) },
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

export function inYard(level: Level, x: number, y: number) {
  const { yard } = level;
  return x >= yard.left && x <= yard.right && y >= yard.top && y <= yard.bottom;
}

function inGateway(x: number, y: number) {
  return Math.abs(x - GATE.x) <= GATE.halfWidth && y >= STABLE.bottom && y <= YARD_TOP;
}

function inStable(x: number, y: number) {
  return x >= STABLE.left && x <= STABLE.right && y >= STABLE.top && y <= STABLE.bottom;
}

/** Deer fit through the gate; Santa does not. */
export function deerCanStand(level: Level, x: number, y: number) {
  return inYard(level, x, y) || inGateway(x, y) || inStable(x, y);
}
