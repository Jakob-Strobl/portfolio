/**
 * The yards of Reindeer Roundup. A run is one yard after another, each a little different from the last and a little
 * harder: `makeLevel` lays one out from the run's seed and the level's number alone, so the same run always meets the
 * same yards, whatever happened in the ones before.
 */

import { pickHerd } from "./kinds";
import { PortableMath } from "./portable-math";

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

/**
 * Something standing in the yard to walk around. One tree in every yard is `bare`: no star, no baubles, until Santa
 * strings a set of lights on it, when it is `lit`.
 */
export type Prop = Point & { kind: "tree" | "snowman"; radius: number; bare?: boolean; lit?: boolean };

/**
 * A round stretch of ground that isn't plain snow: ice to slide on, or a drift to wade through. A sheet of ice or a
 * drift is often a few of them run together.
 */
export type Patch = Point & { kind: "ice" | "drift"; rx: number; ry: number };

export type Rect = { left: number; top: number; right: number; bottom: number };

/**
 * A ledge: raised ground with a rock face along its south side, the shape of a few boxes run together. Nobody can
 * stand on the face or hard up against the other sides. Reindeer can leap over the edge in either direction.
 * Santa uses the `ramps`, each a strip from the ground to the top.
 */
export type Ledge = { parts: Rect[]; ramps: Ramp[] };
export type Ramp = Rect & { side: "south" | "west" | "east" };

/** How far a ledge's rock face comes down the yard from its south edge. */
export const LEDGE_FACE = 6;
/** How near its sides and its back anyone on the ground can stand. */
const LEDGE_SIDE = 4;
const LEDGE_BACK = 2;
const RAMP_WIDTH = 14;

/** What a yard may have in it besides trees: the things a level is made harder with. */
export type Feature = "ice" | "drift" | "wind" | "ledges" | "stream";

export type Level = {
  number: number;
  /** How wide the world is: the yard, and the fence either side of it. The screen shows `VIEW_WIDTH` of it at once. */
  width: number;
  yard: Yard;
  /**
   * The stables along the top fence. The game's yards have one, in the middle of it, where Santa starts and his
   * sleigh is parked, and it holds the herd. A yard made with more has the others out toward the ends, and between
   * them they hold the herd, with a stall or two over.
   */
  pens: Pen[];
  props: Prop[];
  /** Raised ground: see `Ledge`. */
  ledges: Ledge[];
  /**
   * A stream nothing can cross except by its bridges, which lie over it. It runs right through the yard, or ends in a
   * pond. The water is kept as the stretch of each narrow column of the yard that it covers, left to right, with
   * neighbours that match run together: a straight stream is one box, a slanting one a staircase of them.
   */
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
  return PortableMath.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
}

/** How many deer a level asks for: three to begin with, one more every other level. */
export function herdSize(number: number) {
  return Math.min(MAX_HERD, 3 + Math.floor((number - 1) / 2));
}

/**
 * How many stables a yard has. Every yard of the game has one, which holds the whole herd: a second and a third were
 * tried, and made a yard no quicker and no slower to clear, only harder to read. The rules still know what to do
 * with more, where none holds the herd and a full one shuts its gate, for a yard that is made with them.
 */
export type Stables = 1 | 2 | 3;

/** How wide each of the first yards is: the first fills the screen and no more, and they spread outward from there. */
const WIDTHS = [VIEW_WIDTH, 192, 224, 256, 320, 320, 352, 352] as const;

/**
 * The first yard is as wide as the screen and a little longer, so it scrolls down a short way and nowhere else. Each
 * one after it is wider and longer, until the ninth, and they stay that size from there.
 */
function sizeFor(number: number) {
  return { width: WIDTHS[number - 1] ?? 400, bottom: 160 + Math.min(8, number - 1) * 13 };
}

/** The first stable is always in the middle of the top fence. A second goes out toward one end, a third to the other. */
function layPens(random: () => number, width: number, count: number, stables: Stables): Pen[] {
  const middle = width / 2;
  if (stables === 1) return [{ x: middle, room: count, full: false }];
  // Room for a little more than its share of the herd in each: one has to fill, and the others take the rest.
  const room = Math.floor(count / stables) + 1;
  const reach = Math.min(128, middle - 48);
  const sides = stables === 3 ? [-1, 1] : [random() < 0.5 ? -1 : 1];
  return [middle, ...sides.map((side) => middle + side * reach)].map((x) => ({ x, room, full: false }));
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
const LATE_FEATURES: readonly Feature[] = ["ice", "drift", "wind", "ledges", "stream"];

/**
 * What a level has in it. The early ones each bring in one new thing beside one already met: deep snow, a ledge, ice,
 * a stream, then wind. The later ones mix three, and later still four.
 */
function featuresFor(random: () => number, number: number): Feature[] {
  const early: Feature[][] = [
    ["drift"],
    ["ledges", "drift"],
    ["ice", "ledges"],
    ["stream", "ice"],
    ["ledges", "drift"],
    ["wind", "stream"],
  ];
  if (number <= early.length) return early[number - 1];
  const pool = [...LATE_FEATURES];
  const picked: Feature[] = [];
  const count = number >= 11 ? 4 : 3;
  while (picked.length < count && pool.length > 0) picked.push(...pool.splice(Math.floor(random() * pool.length), 1));
  return picked;
}

/** Half the width of a stream, how narrow the columns it is kept in are, and how wide a bridge is. */
const STREAM_HALF = 4.5;
const STREAM_SLICE = 3;
const BRIDGE_WIDTH = 24;

function overlaps(a: Rect, b: Rect, margin: number) {
  return (
    a.left - margin < b.right && a.right + margin > b.left && a.top - margin < b.bottom && a.bottom + margin > b.top
  );
}

/** A curve from one point to another that leans toward a third on its way, as points about a pixel apart. */
function curve(from: Point, toward: Point, to: Point): Point[] {
  const steps = Math.ceil(distance(from, toward) + distance(toward, to));
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const s = 1 - t;
    return {
      x: s * s * from.x + 2 * s * t * toward.x + t * t * to.x,
      y: s * s * from.y + 2 * s * t * toward.y + t * t * to.y,
    };
  });
}

/**
 * The water of a stream that follows a line, and of a pond if it ends in one: for each narrow column of the yard, the
 * stretch of it within half a stream's width of the line, or inside the pond.
 */
function carve(line: readonly Point[], width: number, pond?: Point & { rx: number; ry: number }): Rect[] {
  const water: Rect[] = [];
  for (let left = 0; left < width; left += STREAM_SLICE) {
    const x = left + STREAM_SLICE / 2;
    let top = Infinity;
    let bottom = -Infinity;
    for (const point of line) {
      const dx = point.x - x;
      if (Math.abs(dx) > STREAM_HALF) continue;
      const reach = Math.sqrt(STREAM_HALF * STREAM_HALF - dx * dx);
      top = Math.min(top, point.y - reach);
      bottom = Math.max(bottom, point.y + reach);
    }
    if (pond != null && Math.abs(x - pond.x) < pond.rx) {
      const across = (x - pond.x) / pond.rx;
      const reach = pond.ry * Math.sqrt(1 - across * across);
      top = Math.min(top, pond.y - reach);
      bottom = Math.max(bottom, pond.y + reach);
    }
    if (bottom < top) continue;
    const slice: Rect = { left, right: left + STREAM_SLICE, top: Math.round(top), bottom: Math.round(bottom) };
    const last = water.at(-1);
    if (last != null && last.right === left && last.top === slice.top && last.bottom === slice.bottom) {
      last.right = slice.right;
    } else water.push(slice);
  }
  return water;
}

/** The ways a stream can run: into a pond, straight across, across on a slant, across in a bow, or round and down. */
type StreamShape = "pond" | "straight" | "slant" | "bow" | "bend";
const STREAM_SHAPES: readonly StreamShape[] = ["pond", "straight", "slant", "bow", "bow", "bend"];

/**
 * A stream, with bridges over it. It never stops short in open snow: it runs in under one side fence and out under
 * the other, straight or on a slant or in a bow, or turns and runs out under the bottom fence, or ends in a pond. The
 * first one a run meets ends in a pond, so there is a way round it as well as a bridge over it.
 */
function layStream(random: () => number, yard: Yard, width: number, number: number, icy: boolean) {
  const shape = number <= 4 ? "pond" : STREAM_SHAPES[Math.floor(random() * STREAM_SHAPES.length)];
  const fromLeft = random() < 0.5;
  /** A distance in from the side the stream comes in at. */
  const across = (x: number) => (fromLeft ? x : width - x);
  // Clear of every gate's lane, and of the bottom fence.
  const high = yard.top + 58;
  const low = yard.bottom - 34;
  const down = (t: number) => high + t * (low - high);
  const start = { x: across(-8), y: down(random()) };
  const far = across(width + 8);
  let line: Point[];
  let pond: (Point & { rx: number; ry: number }) | undefined;
  if (shape === "straight") {
    line = curve(start, { x: width / 2, y: start.y }, { x: far, y: start.y });
  } else if (shape === "slant") {
    // From the upper part of the yard to the lower, no steeper than a deer can be walked across a bridge on.
    start.y = down(random() * 0.3);
    const end = Math.min(down(0.7 + random() * 0.3), start.y + width * 0.32);
    line = curve(start, { x: width / 2, y: (start.y + end) / 2 }, { x: far, y: end });
  } else if (shape === "bow") {
    // It sags or humps in the middle, as far as there is room for and no steeper than a slant.
    const room = random() < 0.5 ? low - start.y : high - start.y;
    const rise = clamp(room * (0.5 + random() * 0.5), -width * 0.1, width * 0.1);
    line = curve(start, { x: width / 2, y: start.y + rise * 2 }, { x: far, y: start.y });
  } else if (shape === "bend") {
    // In at the side, high up, then round and out under the bottom fence.
    start.y = down(random() * 0.35);
    const turn = across(width * (0.35 + random() * 0.3));
    line = curve(start, { x: turn, y: start.y }, { x: turn, y: yard.bottom + 14 });
  } else {
    pond = {
      x: across(width * (0.42 + random() * 0.2)),
      y: clamp(start.y + (random() - 0.5) * 30, high + 8, low - 4),
      rx: 17 + random() * 9,
      ry: 11 + random() * 5,
    };
    line = curve(start, { x: (start.x + pond.x) / 2, y: start.y }, pond);
  }
  const water = carve(line, width, pond);
  // A pond's edge may be frozen: a ring of ice round the water, which the yard's other ice then keeps clear of.
  const rim: Patch[] =
    pond != null && (icy || random() < 0.35)
      ? [
          {
            kind: "ice",
            x: Math.round(pond.x),
            y: Math.round(pond.y),
            rx: Math.round(pond.rx + 8),
            ry: Math.round(pond.ry + 6),
          },
        ]
      : [];

  // A bridge goes where the stream is running across the yard, not down it or into its pond: every column under it
  // is no deeper than a stream is wide.
  const thin = (x: number) => {
    const slice = water.find((each) => x >= each.left && x < each.right);
    return slice != null && slice.bottom - slice.top <= STREAM_HALF * 2 + 4;
  };
  const places: number[] = [];
  for (let left = yard.left + 14; left + BRIDGE_WIDTH <= yard.right - 14; left++) {
    let fits = true;
    for (let x = left - 3; x <= left + BRIDGE_WIDTH + 3 && fits; x += STREAM_SLICE) fits = thin(x);
    if (fits && thin(left + BRIDGE_WIDTH + 3)) places.push(left);
  }
  // One for a pond or a short stretch; two or three where the stream cuts the whole yard in two.
  const cuts = shape !== "pond" && shape !== "bend";
  const count =
    places.length === 0 ? 0 : clamp(Math.round(places.length / 105), cuts && places.length > 120 ? 2 : 1, 3);
  const bridges = Array.from({ length: count }, (_, index): Rect => {
    // Each somewhere in the middle of its own stretch of the places a bridge can go.
    const share = places.length / count;
    const left = places[Math.floor((index + 0.2 + random() * 0.6) * share)];
    const under = water.filter((each) => each.right > left && each.left < left + BRIDGE_WIDTH);
    return {
      left,
      right: left + BRIDGE_WIDTH,
      top: Math.min(...under.map((each) => each.top)) - 3,
      bottom: Math.max(...under.map((each) => each.bottom)) + 3,
    };
  });
  return { water, bridges, rim };
}

/**
 * A drift of deep snow: one mound, and often a smaller one or two run into its sides, so no two are the same shape.
 * `size` is half the width of the big one.
 */
function layDrift(random: () => number, spot: Point, size: number): Patch[] {
  const rx = Math.round(size);
  const ry = Math.round(size * (0.48 + random() * 0.16));
  const mounds: Patch[] = [{ kind: "drift", x: Math.round(spot.x), y: Math.round(spot.y), rx, ry }];
  const more = Math.floor(random() * 3) + (size > 18 ? 1 : 0);
  for (let index = 0; index < more; index++) {
    // Alternately off each side, most of the way out, and a little up or down.
    const side = index % 2 === 0 ? 1 : -1;
    const scale = 0.5 + random() * 0.3;
    mounds.push({
      kind: "drift",
      x: Math.round(spot.x + side * rx * (0.6 + random() * 0.35)),
      y: Math.round(spot.y + (random() - 0.4) * ry * 0.9),
      rx: Math.max(6, Math.round(rx * scale)),
      ry: Math.max(4, Math.round(ry * scale)),
    });
  }
  return mounds;
}

/**
 * A sheet of ice: one pane, and often a smaller one or two frozen on to it, above or below as well as to the side, so
 * no two are the same shape. `size` is half the width of the big one, from a puddle to a rink.
 */
function layIce(random: () => number, spot: Point, size: number): Patch[] {
  const rx = Math.round(size);
  const ry = Math.max(6, Math.round(size * (0.45 + random() * 0.25)));
  const panes: Patch[] = [{ kind: "ice", x: Math.round(spot.x), y: Math.round(spot.y), rx, ry }];
  const more = Math.floor(random() * 3) - (size < 14 ? 1 : 0);
  for (let index = 0; index < more; index++) {
    const side = index % 2 === 0 ? 1 : -1;
    const scale = 0.45 + random() * 0.35;
    panes.push({
      kind: "ice",
      x: Math.round(spot.x + side * rx * (0.45 + random() * 0.45)),
      y: Math.round(spot.y + (random() - 0.5) * ry * 1.5),
      rx: Math.max(6, Math.round(rx * scale)),
      ry: Math.max(4, Math.round(ry * scale)),
    });
  }
  return panes;
}

/** The ground nobody can stand on round one box of a ledge, and the box: its face below, a little at its sides and back. */
function skirtOf(part: Rect): Rect {
  return {
    left: part.left - LEDGE_SIDE,
    right: part.right + LEDGE_SIDE,
    top: part.top - LEDGE_BACK,
    bottom: part.bottom + LEDGE_FACE,
  };
}

function boundsOf(rects: readonly Rect[]): Rect {
  return {
    left: Math.min(...rects.map((rect) => rect.left)),
    right: Math.max(...rects.map((rect) => rect.right)),
    top: Math.min(...rects.map((rect) => rect.top)),
    bottom: Math.max(...rects.map((rect) => rect.bottom)),
  };
}

function inAny(rects: readonly Rect[], x: number, y: number) {
  for (const rect of rects) if (within(rect, x, y)) return true;
  return false;
}

/**
 * Ways up a ledge: strips across its south face or one of its sides, each on the big box's own edge and coming out
 * on clear ground. A wide ledge may have two, on different sides. `south` asks for the first to be in the face,
 * where it is plainest to see.
 */
function layRamps(random: () => number, parts: readonly Rect[], south: boolean): Ramp[] {
  const [main] = parts;
  const skirts = parts.map(skirtOf);
  const ramps: Ramp[] = [];
  const wanted = main.right - main.left > 56 && random() < 0.5 ? 2 : 1;
  for (let attempt = 0; attempt < 16 && ramps.length < wanted; attempt++) {
    const pick = random();
    const side: Ramp["side"] = (south && ramps.length === 0) || pick < 0.5 ? "south" : pick < 0.75 ? "west" : "east";
    const along = random();
    if (ramps.some((other) => other.side === side)) continue;
    let ramp: Ramp;
    /** Just outside the ledge's edge, and just past the ramp's foot, all the way along it. */
    let outside: Point[];
    if (side === "south") {
      const from = Math.round(main.left + 3 + along * (main.right - main.left - 6 - RAMP_WIDTH));
      ramp = { side, left: from, right: from + RAMP_WIDTH, top: main.bottom - 2, bottom: main.bottom + LEDGE_FACE + 2 };
      outside = [0, 0.5, 1].flatMap((part) => [
        { x: from - 2 + part * (RAMP_WIDTH + 4), y: main.bottom + 1 },
        { x: from - 2 + part * (RAMP_WIDTH + 4), y: ramp.bottom + 2 },
      ]);
    } else {
      const from = Math.round(main.top + 2 + along * (main.bottom - main.top - 4 - RAMP_WIDTH));
      const edge = side === "west" ? main.left : main.right;
      const out = side === "west" ? -1 : 1;
      ramp = {
        side,
        left: side === "west" ? edge - LEDGE_SIDE - 2 : edge - 2,
        right: side === "west" ? edge + 2 : edge + LEDGE_SIDE + 2,
        top: from,
        bottom: from + RAMP_WIDTH,
      };
      outside = [0, 0.5, 1].flatMap((part) => [
        { x: edge + out, y: from - 2 + part * (RAMP_WIDTH + 4) },
        { x: edge + out * (LEDGE_SIDE + 4), y: from - 2 + part * (RAMP_WIDTH + 4) },
      ]);
    }
    // Its top on the ledge's own edge, not run into another box of it; its foot on ground that can be stood on.
    if (outside.some((spot, index) => inAny(index % 2 === 0 ? parts : skirts, spot.x, spot.y))) continue;
    ramps.push(ramp);
  }
  return ramps;
}

/**
 * Ledges: raised ground of every shape and size, each a box or a few run together, clear of every gate's lane, with
 * room to walk a deer between it and anything else that blocks the way. The first in a yard always has a ramp. Of
 * the others some have none: those are small, so that the bell carries right across one from the ground beside it.
 */
function layLedges(
  random: () => number,
  yard: Yard,
  pens: readonly Pen[],
  water: readonly Rect[],
  plain: boolean,
): Ledge[] {
  const ledges: Ledge[] = [];
  const across = yard.right - yard.left;
  const down = yard.bottom - yard.top;
  const wanted = 1 + Math.floor(random() * 2) + (across > 280 ? 1 : 0);
  for (let attempt = 0; attempt < 60 && ledges.length < wanted; attempt++) {
    const ramped = ledges.length === 0 || random() < 0.6;
    const width = Math.round(ramped ? 34 + random() * 44 : 26 + random() * 22);
    const height = Math.round(ramped ? 20 + random() * 28 : 16 + random() * 14);
    const left = Math.round(yard.left + 22 + random() * (across - 44 - width));
    const top = Math.round(yard.top + 46 + random() * (down - 80 - height));
    const main: Rect = { left, right: left + width, top, bottom: top + height };
    const parts = [main];
    // Often a smaller box or two stands out from one side of it, so no two ledges are the same shape.
    const more = Math.floor(random() * 3);
    for (let index = 0; index < more; index++) {
      const out = Math.round(6 + random() * 8);
      const edge = Math.floor(random() * 4);
      const share = 0.3 + random() * 0.4;
      const place = random();
      if (edge < 2) {
        const span = Math.round(width * share);
        const from = left + Math.round(place * (width - span));
        const box =
          edge === 0 ? { top: top - out, bottom: top + 3 } : { top: main.bottom - 3, bottom: main.bottom + out };
        parts.push({ left: from, right: from + span, ...box });
      } else {
        const span = Math.max(8, Math.round(height * (share + 0.1)));
        const from = top + Math.round(place * (height - span));
        const box =
          edge === 2 ? { left: left - out, right: left + 3 } : { left: main.right - 3, right: main.right + out };
        parts.push({ top: from, bottom: from + span, ...box });
      }
    }
    const reach = boundsOf(parts.map(skirtOf));
    if (reach.left < yard.left + 14 || reach.right > yard.right - 14) continue;
    if (reach.top < yard.top + 30 || reach.bottom > yard.bottom - 16) continue;
    if (pens.some((pen) => overlaps(reach, gateLane(pen), 4))) continue;
    if (water.some((other) => overlaps(reach, other, 22))) continue;
    if (ledges.some((other) => overlaps(reach, boundsOf(other.parts.map(skirtOf)), 22))) continue;
    const ramps = ramped ? layRamps(random, parts, plain && ledges.length === 0) : [];
    if (ramped && ramps.length === 0) continue;
    ledges.push({ parts, ramps });
  }
  return ledges;
}

export function makeLevel(runSeed: number, number: number, stables: Stables = 1): Level {
  const random = createRng(mixSeed(runSeed, number));
  const { width, bottom } = sizeFor(number);
  const yard: Yard = { left: 7, right: width - 7, top: YARD_TOP, bottom };
  const count = herdSize(number);
  const pens = layPens(random, width, count, stables);
  // Santa starts outside the first stable.
  const santa = { x: pens[0].x, y: 62 };
  const inner: Yard = { left: yard.left + 12, right: yard.right - 12, top: yard.top + 22, bottom: yard.bottom - 8 };
  const wide = yard.right - yard.left > 280;
  const inGateLane = (spot: Point) => pens.some((pen) => Math.abs(spot.x - pen.x) < 24 && spot.y < 84);

  const features = featuresFor(random, number);
  let props: Prop[];
  let starts: Point[];
  /** The ledge each deer that starts on one is up on. */
  const perched: Ledge[] = [];
  const patches: Patch[] = [];
  const water: Rect[] = [];
  const bridges: Rect[] = [];
  if (features.includes("stream")) {
    const stream = layStream(random, yard, width, number, features.includes("ice"));
    water.push(...stream.water);
    bridges.push(...stream.bridges);
    patches.push(...stream.rim);
  }
  // The second yard is where a run first meets a ledge: its ramp is in its face, and one of the herd is up on it.
  const ledges = features.includes("ledges") ? layLedges(random, yard, pens, water, number === 2) : [];
  const walls = [...ledges.flatMap((ledge) => ledge.parts.map(skirtOf)), ...water];
  /** Clear of anything that blocks the way, by a margin. */
  const open = (spot: Point, margin: number) =>
    walls.every((wall) => !overlaps({ left: spot.x, right: spot.x, top: spot.y, bottom: spot.y }, wall, margin));
  if (number === 1) {
    // The first yard is always the same shape: a few trees, one of them bare, a snowman, a drift, and three deer down
    // the far end, two of them on the screen from the start and one below it.
    props = [
      { kind: "tree", x: 22, y: 66, radius: 6 },
      { kind: "tree", x: 140, y: 70, radius: 6 },
      { kind: "snowman", x: 116, y: 96, radius: 6 },
      { kind: "tree", x: 30, y: 118, radius: 6, bare: true },
      { kind: "tree", x: 128, y: 148, radius: 6 },
    ];
    patches.push(
      { kind: "drift", x: 84, y: 139, rx: 17, ry: 9 },
      { kind: "drift", x: 99, y: 143, rx: 10, ry: 6 },
      { kind: "drift", x: 71, y: 142, rx: 8, ry: 5 },
    );
    starts = [
      { x: 48, y: 150 },
      { x: 100, y: 116 },
      { x: 140, y: 124 },
    ].map((spot) => ({ x: spot.x + (random() - 0.5) * 16, y: spot.y + (random() - 0.5) * 10 }));
  } else {
    // More trees in a wider yard.
    const trees = 2 + Math.floor(random() * 3) + (wide ? 2 : 1);
    // Far enough in from the fence that there is a way round each of them on every side: no corner is shut off.
    const clear: Yard = { ...inner, left: yard.left + 17, right: yard.right - 17, bottom: yard.bottom - 17 };
    const standing = scatter(random, trees + 1, clear, 30, [santa], (spot) => !inGateLane(spot) && open(spot, 16));
    // The first to find a place is the snowman, and the next is the tree nobody has dressed yet.
    props = standing.map((spot, index) => ({
      kind: index === 0 ? "snowman" : "tree",
      x: Math.round(spot.x),
      y: Math.round(spot.y),
      radius: 6,
      ...(index === 1 ? { bare: true } : {}),
    }));
    for (const kind of ["ice", "drift"] as const) {
      if (!features.includes(kind)) continue;
      // A few of each, clear of the trees and of every gate's mouth, and of each other.
      const wanted = 2 + Math.floor(random() * 2) + (wide ? 1 : 0);
      for (let index = 0; index < wanted; index++) {
        // A drift may be anything from a heap to a bank, and ice from a puddle to a rink; whatever it is, it needs
        // that much room.
        const size = kind === "ice" ? 11 + random() * 19 : 9 + random() * 17;
        const [spot] = scatter(random, 1, inner, 24, props, (at) => {
          return (
            pens.every((pen) => distance(at, gateMouth(pen)) > 34 + (kind === "ice" ? 0 : size)) &&
            open(at, 6) &&
            patches.every((other) => distance(other, at) > other.rx + size * 1.6 + 8)
          );
        });
        if (spot == null) continue;
        // Each mound or pane of it keeps to open ground inside the fence.
        const parts = (kind === "ice" ? layIce : layDrift)(random, spot, size).filter((part, at) => {
          const inside = part.x > inner.left && part.x < inner.right && part.y > inner.top && part.y < yard.bottom;
          return at === 0 || (inside && open(part, 4));
        });
        patches.push(...parts);
      }
    }
    // The herd starts in the far half of the yard.
    const far: Yard = { ...inner, top: (yard.top + yard.bottom) / 2 + 6 };
    starts = scatter(random, count, far, 17, props, (spot) => open(spot, 8));
    // A crowded yard may have run out of room: the stragglers line up along the bottom fence.
    while (starts.length < count) starts.push({ x: 24 + starts.length * 16, y: yard.bottom - 4 });
    // Some of the herd are grazing up on the ledges: never more than half of it.
    for (const ledge of ledges) {
      const chance = random();
      const [main] = ledge.parts;
      const spot = {
        x: main.left + 7 + random() * (main.right - main.left - 14),
        y: main.top + 7 + random() * (main.bottom - main.top - 12),
      };
      if (perched.length + 1 > count / 2 || (chance >= 0.55 && !(number === 2 && perched.length === 0))) continue;
      starts[count - 1 - perched.length] = spot;
      perched.push(ledge);
    }
  }

  const windy = features.includes("wind");
  // How long a patient herder takes, as the autopilot is: one deer at a time, and round the long way. Each deer has
  // to be walked from where it starts to the nearest gate, about a second for every twelve pixels of that as the crow
  // flies, and a couple of seconds over to get round behind it. What is in the way costs more: a little for each
  // ledge, more for each deer that has to be got down off one, a little for the wind, and a lot for every deer that
  // starts across the stream from its gate, which has to be found a bridge. Fitted to the autopilot's times over a
  // few hundred yards.
  let walk = 0;
  let crossers = 0;
  for (const spot of starts) {
    const gate = pens
      .map(gateMouth)
      .reduce((near, mouth) => (distance(spot, mouth) < distance(spot, near) ? mouth : near));
    const gap = distance(spot, gate);
    walk += gap;
    for (let along = 0; along <= gap; along += 3) {
      if (!inWater(water, spot.x + ((gate.x - spot.x) * along) / gap, spot.y + ((gate.y - spot.y) * along) / gap))
        continue;
      crossers++;
      break;
    }
  }
  const patient = walk * 0.08 + count * 2 + ledges.length * 3 + perched.length * 5 + crossers * 7 + (windy ? 6 : 0);
  return {
    number,
    width,
    yard,
    pens,
    props,
    ledges,
    water,
    bridges,
    patches,
    wind: windy ? (random() < 0.5 ? -1 : 1) : 0,
    herd: pickHerd(random, number, count),
    starts,
    santa,
    // Gold is a little slower than the patient herder: the autopilot makes it in four yards of five. Silver is
    // nearly twice as long, which leaves room for deer to get away and be fetched again.
    par: { gold: Math.round(patient * 1.1), silver: Math.round(patient * 1.9) },
  };
}

/** What is underfoot at a spot. The top of a ledge is plain snow, whatever lies round its foot. */
export function surfaceAt(level: Level, x: number, y: number): "snow" | "ice" | "drift" {
  if (onLedge(level, x, y)) return "snow";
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

/**
 * Whether a spot is in the water. The water's boxes run left to right without overlapping, so the one a spot could be
 * in is found by halving, not by trying each: a slanting stream is a hundred of them, and this is asked all the time.
 */
function inWater(water: readonly Rect[], x: number, y: number) {
  let low = 0;
  let high = water.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (water[middle].right < x) low = middle + 1;
    else high = middle;
  }
  // Two boxes that meet share an edge, and a spot on it may be in either.
  for (let index = low; index < water.length && index <= low + 1; index++) {
    if (within(water[index], x, y)) return true;
  }
  return false;
}

/** The ledge a spot is on top of, if it is on one. */
export function ledgeAt(level: Level, x: number, y: number): Ledge | undefined {
  for (const ledge of level.ledges) if (inAny(ledge.parts, x, y)) return ledge;
  return undefined;
}

export function onLedge(level: Level, x: number, y: number) {
  return ledgeAt(level, x, y) != null;
}

function onRamp(level: Level, x: number, y: number) {
  for (const ledge of level.ledges) if (inAny(ledge.ramps, x, y)) return true;
  return false;
}

/**
 * Whether a step from one spot to another stays on one level: both on the ground, or both up on the same ledge, or
 * by way of a ramp. However fast a body is going, this is what keeps it from stepping over a ledge's edge.
 */
export function sameLevel(level: Level, fromX: number, fromY: number, toX: number, toY: number) {
  if (level.ledges.length === 0) return true;
  if (ledgeAt(level, fromX, fromY) === ledgeAt(level, toX, toY)) return true;
  return onRamp(level, fromX, fromY) || onRamp(level, toX, toY);
}

/** Hard up against a ledge from the ground: on its rock face, or too near its side or its back, and not on a ramp. */
export function againstLedge(level: Level, x: number, y: number) {
  let against = false;
  for (const ledge of level.ledges) {
    for (const part of ledge.parts) {
      if (within(part, x, y)) return false;
      if (within(skirtOf(part), x, y)) against = true;
    }
  }
  return against && !onRamp(level, x, y);
}

/** The foot of a ledge, or water with no bridge over it: nothing can stand here. */
export function isBlocked(level: Level, x: number, y: number) {
  return againstLedge(level, x, y) || isOpenWater(level, x, y);
}

export function isOpenWater(level: Level, x: number, y: number) {
  if (!inWater(level.water, x, y)) return false;
  // On a bridge, clear of its rails.
  return !level.bridges.some((bridge) => x >= bridge.left + 2 && x <= bridge.right - 2 && within(bridge, x, y));
}

/** Whether open water lies between two spots. A clear line over a bridge still reaches the other bank. */
export function crossesOpenWater(level: Level, from: Point, to: Point) {
  if (level.water.length === 0) return false;
  const steps = Math.ceil(distance(from, to) / 2);
  for (let step = 1; step < steps; step++) {
    const x = from.x + ((to.x - from.x) * step) / steps;
    const y = from.y + ((to.y - from.y) * step) / steps;
    if (isOpenWater(level, x, y)) return true;
  }
  return false;
}

/** Where Santa can stand: inside the fence, and not in water or hard up against a ledge. */
export function inYard(level: Level, x: number, y: number) {
  const { yard } = level;
  return x >= yard.left && x <= yard.right && y >= yard.top && y <= yard.bottom && !isBlocked(level, x, y);
}

/** Whether a body could walk the straight line between two spots without meeting a ledge's edge, water or a fence. */
export function isClearLine(level: Level, from: Point, to: Point) {
  const steps = Math.max(1, Math.ceil(distance(from, to) / 3));
  let last = from;
  for (let step = 0; step <= steps; step++) {
    const x = from.x + ((to.x - from.x) * step) / steps;
    const y = from.y + ((to.y - from.y) * step) / steps;
    // The back of a ledge is too thin to be sure of landing a step on: going up or down one counts as well.
    if (!inYard(level, x, y) || !sameLevel(level, last.x, last.y, x, y)) return false;
    last = { x, y };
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
