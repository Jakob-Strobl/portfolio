import {
  ALARM,
  BELL_ICON,
  CARROT,
  CARROT_ICON,
  COOKIE,
  DEER,
  DEER_ICON,
  type DeerLook,
  dressDeer,
  HEART,
  HEART_ICON,
  DEER_MARK,
  GATE_MARK,
  IMPRINT,
  LIGHTS_ICON,
  MEDAL,
  MILK,
  MILK_ICON,
  PRESENT,
  PRESENTS,
  SANTA,
  SANTA_FLAT,
  SLEIGH,
  SNOW_HEAP,
  SNOWMAN,
  STAR,
  SWEAT,
  TOP_HAT,
  TREE,
  TREE_BARE,
  TREE_BULBS,
} from "../cast";
import {
  BROWN,
  DARK,
  GOLD,
  ICE,
  INK,
  LIGHT,
  MAROON,
  PEACH,
  RED,
  type Screen,
  SCREEN_WIDTH,
  type Shade,
  SNOW,
  type Sprite,
  textWidth,
  UMBER,
  WHITE,
} from "../screen";
import {
  drawBody,
  drawPanel,
  drawRail,
  drawShadow,
  drawSnowfall,
  drawSnowMarks,
  formatSeconds,
  HUD_HEIGHT,
  HUD_TOP,
} from "../stage";

import { type DeerKind, deerKind, type Temper } from "./kinds";
import {
  clamp,
  type Ledge,
  LEDGE_FACE,
  type Level,
  type Patch,
  type Pen,
  type Point,
  type Prop,
  type Rect,
  VIEW_HEIGHT,
  VIEW_WIDTH,
} from "./level";
import {
  type Bait,
  CARD_SECONDS,
  carrotSpot,
  type Cookie,
  COOKIE_TIMING,
  type Deer,
  findSnack,
  GATE,
  LEAP_SECONDS,
  type Pickup,
  type Roundup,
  type Santa,
  treeInReach,
  TUNING,
} from "./sim";

/** The rail between the stables and the yard, with a gate in it for each. */
const FENCE_Y = 35;
/** How far either side of a gate's middle its posts stand. */
const GATE_REACH = GATE.halfWidth + 3;

export type RoundupView = {
  /** The best score on this device before this run, if there has been one. */
  best?: number;
  /** What the bell is called on the handheld, for "BELL = NEXT YARD". */
  action?: string;
  /** What a lost run goes back to on the bell, if not the level it was lost on: e.g. `THE DAILY YARD`. */
  retry?: string;
};

/** Straw on a stable's floor, from its gate's middle. */
const STRAW = Array.from({ length: 30 }, (_, index) => ({
  x: -37 + ((index * 29 + 5) % 74),
  y: 14 + ((index * 13 + (index % 3) * 5) % 19),
  shade: (index % 3 === 0 ? WHITE : BROWN) as Shade,
}));

/** Each row of a round patch of ground: where it is, and how far it reaches either side of the middle. */
function eachRow(patch: Patch, visit: (y: number, half: number) => void) {
  for (let dy = -patch.ry; dy <= patch.ry; dy++) {
    const half = Math.round(patch.rx * Math.sqrt(1 - (dy / patch.ry) ** 2));
    if (half > 0) visit(patch.y + dy, half);
  }
}

/**
 * Ice, with a glint or two across each pane of it. A sheet is a few panes frozen together, so they are drawn as one:
 * a pale rim where the snow laps over it, round the lot, then all the ice inside.
 */
function drawIce(screen: Screen, panes: readonly Patch[]) {
  for (const pane of panes) eachRow(pane, (y, half) => screen.rect(pane.x - half, y, half * 2, 1, WHITE));
  for (const pane of panes) {
    eachRow(pane, (y, half) => {
      if (half > 1 && Math.abs(y - pane.y) < pane.ry) screen.rect(pane.x - half + 1, y, half * 2 - 2, 1, ICE);
    });
  }
  for (const pane of panes) {
    // The bigger the pane, the more scratches there is room for.
    const glints = [
      [-0.45, -0.3, 5],
      [0.1, 0.25, 6],
      [0.4, -0.45, 3],
    ].slice(0, pane.rx >= 18 ? 3 : pane.rx >= 10 ? 2 : 1);
    for (const [dx, dy, length] of glints) {
      const reach = Math.min(length, Math.max(2, Math.round(pane.ry / 2)));
      for (let step = 0; step < reach; step++) {
        screen.set(pane.x + dx * pane.rx + step, pane.y + dy * pane.ry - step, WHITE);
      }
    }
  }
}

/**
 * Deep snow, heaped up. A drift is a few mounds run together, so they are drawn as one: the shadow they throw on the
 * ground first, then all their snow, then what makes each a mound of its own: its shaded flank, the line the wind has
 * cut under its crest, a twig the snow has not quite buried, and a glint that comes and goes.
 */
function drawDrifts(screen: Screen, drifts: readonly Patch[], tick: number) {
  for (const drift of drifts) {
    eachRow(drift, (y, half) => screen.rect(drift.x - half + 2, y + 2, half * 2, 1, ICE));
  }
  for (const drift of drifts) {
    eachRow(drift, (y, half) => screen.rect(drift.x - half, y, half * 2, 1, WHITE));
  }
  for (const drift of drifts) {
    const { x, y, rx, ry } = drift;
    eachRow(drift, (row, half) => {
      const down = (row - y) / ry;
      // The flank away from the light: the lower right, deeper toward the foot.
      if (down > 0.15) {
        const band = Math.round(half * (0.25 + down * 0.45));
        screen.dither(x + half - band, row, band, 1, ICE);
        if (down > 0.7) screen.rect(x + half - Math.round(band / 2), row, Math.round(band / 2), 1, ICE);
      }
    });
    // Under the crest, where the wind has scooped it: a curl of shade, longer on a big mound.
    const crest = Math.max(3, Math.round(rx * 0.55));
    const lip = y - Math.round(ry * 0.45);
    screen.rect(x - Math.round(rx * 0.5), lip, crest, 1, ICE);
    screen.rect(x - Math.round(rx * 0.5) + crest, lip + 1, 2, 1, ICE);
    if (rx > 12) screen.rect(x - Math.round(rx * 0.15), y + Math.round(ry * 0.1), Math.round(rx * 0.4), 1, ICE);
    // A big one has swallowed a bush: the tips of it show.
    if (rx > 15) {
      const twig = x - Math.round(rx * 0.3) + ((x * 7 + y * 3) % 5);
      screen.rect(twig, y - ry + 1, 1, 3, UMBER);
      screen.set(twig - 1, y - ry, UMBER);
      screen.set(twig + 1, y - ry + 1, UMBER);
    }
    // A glint on the crest now and then, each mound in its own time.
    const beat = Math.floor(tick / 9 + x * 3 + y) % 23;
    if (beat < 2) {
      const gx = x - Math.round(rx * 0.25) + (beat === 0 ? 0 : 1);
      screen.set(gx, lip - 2, ICE);
      screen.set(gx - 1, lip - 1, ICE);
      screen.set(gx + 1, lip - 1, ICE);
    }
  }
}

/** Streaks across the screen the way the wind is gusting, and a few ahead of a gust as a warning of where from. */
function drawWind(screen: Screen, state: Roundup) {
  const { wind } = state;
  if (wind.x === 0) return;
  const warning = wind.blowing <= 0 && wind.lull <= TUNING.gustWarning;
  const count = warning ? 4 : Math.round(wind.strength * 12);
  const side = wind.x < 0 ? -1 : 1;
  // How far a streak falls for each pixel it goes across: none, or one in two.
  const slope = wind.y / Math.abs(wind.x);
  const wrap = (value: number, size: number) => ((value % size) + size) % size;
  for (let streak = 0; streak < count; streak++) {
    const length = 6 + (streak % 5) * 2;
    const far = state.tick * (3 + (streak % 3));
    const x = (wrap(far * side + streak * 61, 190) - 15) | 0;
    const y = wrap(streak * 37 + 13 + Math.round(far * slope), HUD_TOP - 4);
    const shade = streak % 3 === 0 ? ICE : WHITE;
    if (slope === 0) screen.rect(x, y, length, 1, shade);
    else
      for (let step = 0; step < length; step += 2)
        screen.rect(x + step, y + Math.round(step * slope * side), 2, 1, shade);
  }
}

/**
 * A stream, and its pond if it has one: dark water between pale banks, with ripples going by. The water comes as the
 * stretch of each column it covers, so the banks are drawn round all of it before any of it is filled in.
 */
function drawWater(screen: Screen, water: readonly Rect[], tick: number, worldWidth: number) {
  // It runs in under the fence at the side.
  const columns = water
    .map((slice) => ({ ...slice, left: Math.max(slice.left, 3), right: Math.min(slice.right, worldWidth - 3) }))
    .filter((slice) => slice.right > slice.left);
  for (const { left, right, top, bottom } of columns) {
    const from = Math.max(left - 1, 3);
    screen.rect(from, top - 1, Math.min(right + 1, worldWidth - 3) - from, bottom - top + 2, WHITE);
  }
  // The near bank is in shade.
  for (const { left, right, bottom } of columns) screen.rect(left, bottom, right - left, 1, ICE);
  for (const { left, right, top, bottom } of columns) screen.rect(left, top, right - left, bottom - top, DARK);
  for (const { left, right, top, bottom } of columns) {
    for (let y = top + 2, row = 0; y < bottom - 1; y += 3, row++) {
      const drift = Math.floor(tick / (5 + (row % 3))) + row * 9;
      for (let x = left; x < right; x++) {
        if ((x + drift + row * 5) % 14 < 3 + (row % 2)) screen.set(x, y, row % 3 === 1 ? WHITE : ICE);
      }
    }
  }
}

/** Planks across the stream, with a rail down each side. */
function drawBridge(screen: Screen, bridge: Rect) {
  const width = bridge.right - bridge.left;
  screen.rect(bridge.left, bridge.top, width, bridge.bottom - bridge.top, BROWN);
  for (let y = bridge.top + 2; y < bridge.bottom; y += 3) screen.rect(bridge.left + 2, y, width - 4, 1, UMBER);
  screen.rect(bridge.left, bridge.top, 2, bridge.bottom - bridge.top, UMBER);
  screen.rect(bridge.right - 2, bridge.top, 2, bridge.bottom - bridge.top, UMBER);
  screen.rect(bridge.left, bridge.top, width, 1, PEACH);
}

/** A yard's ledges as runs of one colour along a row, worked out once and drawn every frame. */
type Run = { x: number; y: number; length: number; shade: Shade };
const LEDGE_ART = new WeakMap<Level, { ledges: readonly Ledge[]; runs: Run[] }>();

/**
 * What colour a spot of a ledge is, if it is part of one: fresh snow on top, a rim of rock round its sides and back,
 * a rock face below with snow sagging over its lip, and steps where a ramp comes up.
 */
function ledgeShade(ledge: Ledge, x: number, y: number): Shade | undefined {
  const top = (atX: number, atY: number) =>
    ledge.parts.some((part) => atX >= part.left && atX <= part.right && atY >= part.top && atY <= part.bottom);
  const ramp = ledge.ramps.find((way) => x >= way.left && x <= way.right && y >= way.top && y <= way.bottom);
  if (top(x, y)) {
    // The corners are knocked off, so it is a mound of rock and not a box.
    const corner = (dx: number, dy: number) => !top(x + dx, y) && !top(x, y + dy);
    if (corner(-1, -1) || corner(1, -1)) return UMBER;
    // Worn where a ramp comes up over the edge.
    if (ramp != null) return ramp.side === "south" ? ((y & 1) === 0 ? ICE : WHITE) : (x & 1) === 0 ? ICE : WHITE;
    // A few marks in the snow, the same every frame.
    if ((x * 31 + y * 17) % 61 === 0 && top(x + 1, y) && top(x - 2, y)) return ICE;
    return WHITE;
  }
  /** How far below the top's south edge this spot is, if it is under one: 1 is the lip. */
  let under = 0;
  for (let rise = 1; rise <= LEDGE_FACE && under === 0; rise++) if (top(x, y - rise)) under = rise;
  if (under > 0) {
    if (ramp != null) {
      // Steps of packed snow, with a post of rock either side.
      if (!top(x - 1, y - under) || !top(x + 1, y - under) || x === ramp.left || x === ramp.right) return UMBER;
      return (under & 1) === 0 ? ICE : WHITE;
    }
    if (under === LEDGE_FACE) return INK;
    // Snow sags over the lip here and there.
    if (under === 1 && (x * 5) % 9 < 4) return WHITE;
    if (under === 2 && (x * 5) % 9 === 1) return WHITE;
    // Facets and cracks.
    if ((x * 7 + under * 3) % 11 === 0) return INK;
    return (x + under * 2) % 9 < 3 ? BROWN : UMBER;
  }
  // The foot of a ramp, run out onto the snow.
  if (ramp?.side === "south") return x > ramp.left && x < ramp.right && ((x + y) & 1) === 0 ? WHITE : undefined;
  const beside = (reach: number) => top(x - reach, y) || top(x + reach, y);
  if (ramp != null && (beside(1) || beside(2) || beside(3) || beside(4))) return (x & 1) === 0 ? ICE : WHITE;
  // The rim: rock along the sides, which run on down the ends of the face, and a line of it along the back.
  const faceBeside = (reach: number) => {
    for (let rise = 1; rise <= LEDGE_FACE; rise++)
      if (top(x - reach, y - rise) || top(x + reach, y - rise)) return true;
    return false;
  };
  if (beside(1) || faceBeside(1)) return UMBER;
  if (beside(2)) return (y * 3) % 7 < 2 ? BROWN : UMBER;
  if (top(x, y + 1) || top(x - 1, y + 1) || top(x + 1, y + 1)) return UMBER;
  // Its shadow on the snow, down its right side and under its foot.
  if (top(x - 3, y) || top(x - 4, y)) return ((x + y) & 1) === 0 ? ICE : undefined;
  for (let rise = LEDGE_FACE + 1; rise <= LEDGE_FACE + 2; rise++) {
    if (top(x, y - rise) || top(x - 2, y - rise)) return ((x + y) & 1) === 0 ? ICE : undefined;
  }
  return undefined;
}

function ledgeRuns(level: Level): Run[] {
  const kept = LEDGE_ART.get(level);
  if (kept != null && kept.ledges === level.ledges) return kept.runs;
  const runs: Run[] = [];
  for (const ledge of level.ledges) {
    const left = Math.min(...ledge.parts.map((part) => part.left)) - 7;
    const right = Math.max(...ledge.parts.map((part) => part.right)) + 7;
    const top = Math.min(...ledge.parts.map((part) => part.top)) - 3;
    const bottom = Math.max(...ledge.parts.map((part) => part.bottom)) + LEDGE_FACE + 4;
    for (let y = top; y <= bottom; y++) {
      let run: Run | undefined;
      for (let x = left; x <= right + 1; x++) {
        const shade = x > right ? undefined : ledgeShade(ledge, x, y);
        if (run != null && shade === run.shade) run.length++;
        else {
          if (run != null) runs.push(run);
          run = shade == null ? undefined : { x, y, length: 1, shade };
        }
      }
    }
  }
  LEDGE_ART.set(level, { ledges: level.ledges, runs });
  return runs;
}

/** The ledges: part of the ground, under everyone's feet. */
function drawLedges(screen: Screen, level: Level) {
  for (const run of ledgeRuns(level)) screen.rect(run.x, run.y, run.length, 1, run.shade);
}

function drawGround(screen: Screen, level: Level, tick = 0) {
  // The yard's bottom fence, a few pixels below where feet can go.
  const end = level.yard.bottom + 3;
  screen.clear(SNOW);
  drawSnowMarks(screen, 42, end, level.width);

  for (const pen of level.pens) {
    // A stable: a red roof under snow, over a floor of straw, open at the front.
    const left = pen.x - 42;
    screen.rect(left, 0, 84, 12, RED);
    screen.rect(left, 0, 84, 3, WHITE);
    for (let x = left; x < left + 84; x += 6) screen.rect(x + 1, 3, 4, 1, WHITE);
    for (let x = left + 8; x < left + 80; x += 7) screen.rect(x, 5, 1, 6, MAROON);
    screen.rect(left, 11, 84, 1, INK);
    screen.rect(left + 3, 12, 78, 22, GOLD);
    for (const straw of STRAW) screen.rect(pen.x + straw.x, straw.y, 2, 1, straw.shade);
    screen.rect(left, 0, 3, 36, UMBER);
    screen.rect(left + 81, 0, 3, 36, UMBER);
  }
  drawParked(screen, level);

  // The yard's other three sides.
  const right = level.width - 3;
  screen.rect(2, FENCE_Y, 1, end - FENCE_Y + 2, UMBER);
  screen.rect(right, FENCE_Y, 1, end - FENCE_Y + 2, UMBER);
  for (let y = FENCE_Y + 5; y < end; y += 8) {
    screen.rect(1, y, 3, 2, UMBER);
    screen.rect(right - 1, y, 3, 2, UMBER);
  }
  drawIce(
    screen,
    level.patches.filter(({ kind }) => kind === "ice"),
  );
  drawDrifts(
    screen,
    level.patches.filter(({ kind }) => kind === "drift"),
    tick,
  );
  drawWater(screen, level.water, tick, level.width);
  for (const bridge of level.bridges) drawBridge(screen, bridge);
  drawLedges(screen, level);
  // The bottom fence last: a stream that leaves the yard runs out under it.
  drawRail(screen, 0, level.width, end);
}

/** What stands beside the stables, outside the fence: Santa's sleigh by the first, a heap of presents by any other. */
function drawParked(screen: Screen, level: Level) {
  const [first, ...others] = level.pens;
  // The sleigh goes on the side away from a second stable, if there is only the one.
  const sleighLeft = others.length === 1 && others[0].x > first.x;
  screen.draw(SLEIGH, sleighLeft ? first.x - 46 - SLEIGH.width : first.x + 46, 21, { flip: sleighLeft });
  for (const pen of others) {
    const outward = pen.x < first.x ? -1 : 1;
    // The heap goes on the stable's far side if there is room there before the world's edge, or else its near side.
    const room = outward < 0 ? pen.x - 42 : level.width - (pen.x + 42);
    const left = (room >= 30 ? outward : -outward) < 0 ? pen.x - 46 - 20 : pen.x + 46;
    screen.draw(PRESENTS[0], left, 26);
    screen.draw(PRESENTS[1], left + 11, 26);
    screen.draw(PRESENTS[2], left + 5, 19);
  }
}

/** A tree in its season's best, or the bare one: plain, until it has a string of lights on it, which twinkle. */
function drawProp(screen: Screen, prop: Prop, tick: number) {
  drawShadow(screen, prop.x, prop.y, 12);
  if (prop.kind === "snowman") return drawBody(screen, SNOWMAN, prop.x, prop.y + 1);
  drawBody(screen, prop.bare ? TREE_BARE : TREE, prop.x, prop.y + 1);
  if (!prop.lit) return;
  const left = prop.x - TREE_BARE.width / 2;
  const top = prop.y + 2 - TREE_BARE.height;
  const colours: Shade[] = [RED, GOLD, ICE, WHITE];
  TREE_BULBS.forEach(([dx, dy], index) => {
    // Each bulb changes colour in turn, and blinks off for a moment as it does.
    const beat = Math.floor(tick / 14 + index * 0.7);
    if ((tick + index * 9) % 56 < 4) return;
    screen.set(left + dx, top + dy, colours[(beat + index) % colours.length]);
  });
  // And a star on top, at last.
  screen.rect(left + 7, top - 1, 2, 2, Math.floor(tick / 20) % 4 === 0 ? WHITE : GOLD);
  // It glints, here and there about it, as nothing else in the yard does.
  const glints = [
    [-4, 3],
    [TREE_BARE.width + 2, 6],
    [-2, 12],
    [TREE_BARE.width + 1, 14],
    [3, -3],
  ];
  const [dx, dy] = glints[Math.floor(tick / 18) % glints.length];
  if (tick % 18 < 10) {
    screen.set(left + dx, top + dy, GOLD);
    if (tick % 18 < 5) {
      for (const [x, y] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        screen.set(left + dx + x, top + dy + y, WHITE);
      }
    }
  }
}

/** How many of its stalls a stable has filled, on a board over its door: only where there is more than one stable. */
function drawStableSign(screen: Screen, pen: Pen, count: number) {
  const text = pen.full ? "FULL" : `${count}/${pen.room}`;
  const width = textWidth(text) + 6;
  const left = Math.round(pen.x - width / 2);
  screen.rect(left - 1, 1, width + 2, 10, INK);
  screen.rect(left, 2, width, 8, pen.full ? GOLD : WHITE);
  screen.text(text, left + 3, 4, INK);
}

function drawStableFence(screen: Screen, state: Roundup) {
  const { pens, width } = state.level;
  // The rail runs from one gate's post to the next.
  let from = 0;
  for (const pen of [...pens].sort((a, b) => a.x - b.x)) {
    drawRail(screen, from, pen.x - GATE_REACH, FENCE_Y);
    from = pen.x + GATE_REACH;
  }
  drawRail(screen, from, width, FENCE_Y);

  pens.forEach((pen, index) => {
    const left = pen.x - GATE_REACH;
    const right = pen.x + GATE_REACH;
    // Taller posts either side of the gate, capped with snow.
    for (const x of [left - 2, right]) {
      screen.rect(x, FENCE_Y - 6, 2, 10, UMBER);
      screen.rect(x, FENCE_Y - 7, 2, 1, WHITE);
    }
    // The two leaves of the gate swing shut from the posts.
    const leaf = Math.round(((right - left) / 2) * (state.gates[index] ?? 0));
    if (leaf > 0) {
      for (const x of [left, right - leaf]) {
        screen.rect(x, FENCE_Y - 1, leaf, 1, UMBER);
        screen.rect(x, FENCE_Y + 1, leaf, 1, UMBER);
        screen.rect(x, FENCE_Y + 3, leaf, 1, BROWN);
      }
    } else {
      screen.rect(left, FENCE_Y - 5, 1, 5, BROWN);
      screen.rect(right - 1, FENCE_Y - 5, 1, 5, BROWN);
    }
  });
}

/** A named deer's blanket says its temper: ice for swift, green for lively, peach for fond, dark for stubborn. */
const BLANKETS: Record<Temper, string | undefined> = {
  calm: undefined,
  swift: "i",
  lively: "l",
  fond: "p",
  stubborn: "d",
};

export function lookOf(kind: DeerKind): DeerLook {
  return { coat: kind.coat, blanket: BLANKETS[kind.temper], nose: kind.nose };
}

function drawDeer(screen: Screen, deer: Deer, tick: number) {
  const kind = deerKind(deer.kind);
  const look = dressDeer(lookOf(kind));
  const step = deer.moving ? Math.floor(deer.stride / 5) % 2 : -1;
  const sideways = deer.facing === "left" || deer.facing === "right";
  const frames = sideways ? look.side : deer.facing === "up" ? look.back : look.front;
  const still = sideways ? look.sideStill : deer.facing === "up" ? look.backStill : look.frontStill;
  // Its shadow stays on the ground during the leap.
  const lift = deer.leap == null ? 0 : Math.round(8 * Math.sin(Math.PI * Math.min(1, deer.leap.t / LEAP_SECONDS)));
  drawShadow(screen, deer.x, deer.y, lift > 3 ? 6 : 10);
  drawBody(screen, step < 0 ? still : frames[step], deer.x, deer.y, deer.facing === "left", lift);

  // A red nose glows, and a golden coat glints.
  if (kind.nose && deer.facing !== "up" && Math.floor(tick / 16) % 2 === 0) {
    const nose = sideways
      ? { x: deer.x + (deer.facing === "left" ? -7 : 7), y: deer.y - 9 }
      : { x: deer.x, y: deer.y - 7 };
    for (const [dx, dy] of [
      [0, -2],
      [0, 2],
      [-2, 0],
      [2, 0],
    ]) {
      screen.set(nose.x + dx, nose.y + dy, RED);
    }
  }
  if (kind.coat === "gold" || kind.coat === "frost") {
    const glint = Math.floor(tick / 7 + deer.quirk * 5) % 11;
    if (glint < 3) screen.set(deer.x - 5 + glint * 4, deer.y - 9 - glint, WHITE);
  }
  if (deer.dazed > 0) {
    for (let star = 0; star < 3; star++) {
      const turn = tick / 8 + (star * Math.PI * 2) / 3;
      screen.draw(STAR, deer.x - 1 + Math.cos(turn) * 7, deer.y - 19 + Math.sin(turn) * 2.5);
    }
  }
  if (deer.alarm > 0) screen.draw(ALARM, deer.x - 2, deer.y - 23);
}

function drawSanta(screen: Screen, state: Roundup) {
  const santa: Santa = state.santa;
  const snack = findSnack(state);
  const step = santa.moving ? Math.floor(santa.stride / 4) % 2 : -1;

  if (santa.pose === "flat") {
    // Pressed into the snow, with stars going round where his head was.
    screen.draw(SANTA_FLAT, santa.x - 8, santa.y - 4);
    for (let star = 0; star < 3; star++) {
      const turn = state.tick / 9 + (star * Math.PI * 2) / 3;
      screen.draw(STAR, santa.x - 1 + Math.cos(turn) * 7, santa.y - 11 + Math.sin(turn) * 2.5);
    }
    return;
  }
  // Just back on his feet, he flickers: nothing can flatten him again yet.
  if (santa.safe > 0 && state.mode === "play" && Math.floor(state.tick / 4) % 2 === 0) return;

  let image: Sprite;
  let lift = 0;
  if (santa.pose === "eat") image = SANTA.chew[Math.floor((snack?.t ?? 0) / 0.15) % 2];
  else if (santa.pose === "belch") image = SANTA.belch;
  else if (santa.pose === "sip") image = SANTA.chew[0];
  else if (santa.pose === "full" || santa.pose === "content") image = SANTA.frontStill;
  else if (santa.pose === "cheer") {
    image = SANTA.frontStill;
    lift = state.ended < 1.6 ? Math.round(Math.abs(Math.sin(state.ended * 9)) * 4) : 0;
  } else if (santa.facing === "down") image = step < 0 ? SANTA.frontStill : SANTA.front[step];
  else if (santa.facing === "up") image = step < 0 ? SANTA.backStill : SANTA.back[step];
  else image = step < 0 ? SANTA.sideStill : SANTA.side[step];

  const facesFront = santa.pose === "cheer" || santa.pose === "sip" || santa.pose === "content";
  drawShadow(screen, santa.x, santa.y, 10);
  drawBody(screen, image, santa.x, santa.y, santa.facing === "left" && !facesFront, lift);

  // The snowman's hat, over his own; it flickers as its time runs out.
  if (state.hat > 0 && (state.hat > 2 || Math.floor(state.tick / 5) % 2 === 0)) {
    screen.draw(TOP_HAT, santa.x - 5, santa.y - 17 - lift);
  }
  if (santa.pose === "spot") screen.draw(ALARM, santa.x - 2, santa.y - 24);
  if (santa.pose === "aghast") screen.draw(SWEAT, santa.x + (santa.facing === "left" ? 5 : -8), santa.y - 16);
  if (santa.pose === "eat" && snack != null && snack.bites < COOKIE.length) {
    screen.draw(COOKIE[snack.bites], santa.x - 3, santa.y - 7);
  }
  // The glass goes up as he drinks, and a heart goes up after it.
  if (santa.pose === "sip" && snack != null) screen.draw(MILK, santa.x - 3, santa.y - 9 - Math.min(2, snack.t * 4));
  if (santa.pose === "content") screen.draw(HEART, santa.x - 3, santa.y - 23 - Math.round((1 - santa.aghast) * 5));
  if (santa.burp > 0) {
    // The word for it, drifting up from his beard, and it is not a small one. It goes with him when he walks off.
    const rise = Math.min(4, Math.floor((COOKIE_TIMING.bubble - santa.burp) * 12));
    const left = Math.min(santa.x + 7, Math.round(state.camera.x) + SCREEN_WIDTH - 24);
    screen.rect(left - 1, santa.y - 21 - rise, 23, 9, INK);
    screen.rect(left, santa.y - 20 - rise, 21, 7, WHITE);
    screen.text("BURP!", left + 1, santa.y - 19 - rise, DARK);
  }
}

const PICKUP_IMAGES = { carrot: CARROT, milk: MILK, present: PRESENT, hat: TOP_HAT };

/** A carrot, a glass of milk or a present, in the air or waiting on the snow with a glint on it. */
function drawPickup(screen: Screen, pickup: Pickup, tick: number) {
  const image = PICKUP_IMAGES[pickup.kind];
  const width = pickup.z > 12 ? 3 : 5;
  const nibbled = pickup.kind === "carrot" && pickup.left < TUNING.carrotSeconds / 2 ? 1 : 0;
  screen.rect(pickup.x - Math.floor(width / 2), pickup.y + 1, width, 1, UMBER);
  screen.draw(image, pickup.x - image.width / 2, pickup.y - image.height + 1 - pickup.z + nibbled);
  if (pickup.phase === "rest" && Math.floor(tick / 6) % 9 === 0) {
    screen.set(pickup.x + 3, pickup.y - image.height - 1, WHITE);
    screen.set(pickup.x + 4, pickup.y - image.height, WHITE);
    screen.set(pickup.x + 2, pickup.y - image.height, WHITE);
  }
}

/** A carrot put down, a little smaller for every bite out of it. */
function drawBait(screen: Screen, bait: Bait) {
  screen.rect(bait.x - 2, bait.y + 1, 5, 1, UMBER);
  screen.draw(CARROT, bait.x - 4, bait.y - 6 + (bait.left < TUNING.carrotSeconds / 2 ? 1 : 0));
}

/** How far a carrot's smell carries: round each one on the snow, and round where the one in hand would go. */
function drawCarrotReach(screen: Screen, state: Roundup) {
  for (const bait of state.baits) screen.ring(bait.x, bait.y, TUNING.carrotReach, BROWN, 3);
  if (state.mode !== "play" || state.tool !== "carrot" || Math.floor(state.tick / 20) % 2 === 1) return;
  const spot = carrotSpot(state);
  screen.ring(spot.x, spot.y, TUNING.carrotReach, GOLD, 5);
}

/** With the lights in hand, the bare tree is ringed: dashed from a distance, whole once he is near enough to dress it. */
function drawLightsReach(screen: Screen, state: Roundup) {
  if (state.mode !== "play" || state.tool !== "lights") return;
  const near = treeInReach(state);
  for (const prop of state.level.props) {
    if (!prop.bare || prop.lit) continue;
    if (prop === near) screen.ring(prop.x, prop.y - 7, 13, GOLD, 0);
    else if (Math.floor(state.tick / 20) % 2 === 0) screen.ring(prop.x, prop.y - 7, 13, GOLD, 4);
  }
}

/** A cookie in the air or lying on the snow. One Santa is eating is drawn at his mouth instead. */
function drawCookie(screen: Screen, cookie: Cookie) {
  if (cookie.phase !== "sail" && cookie.phase !== "rest" && cookie.phase !== "lure") return;
  // Its shadow stays on the snow and shrinks as it climbs, so the arc reads.
  const width = cookie.z > 12 ? 3 : 5;
  screen.rect(cookie.x - Math.floor(width / 2), cookie.y + 1, width, 1, UMBER);
  screen.draw(COOKIE[0], cookie.x - 3, cookie.y - 5 - cookie.z);
}

function drawRings(screen: Screen, state: Roundup) {
  // Snow flying from a snowman that has just been knocked over: outward from where it stood.
  const middle = state.heaps.at(-1)?.x ?? 0;
  for (const puff of state.puffs) {
    if (puff.age < 0) continue;
    const size = puff.age < 0.3 ? 2 : 1;
    screen.rect(
      puff.x + (puff.x > middle ? 1 : -1) * puff.age * 4,
      puff.y - puff.age * 18 + puff.age * puff.age * 30,
      size,
      size,
      WHITE,
    );
  }
  for (const ring of state.rings) {
    const spread = 1 - (1 - Math.min(1, ring.age / 0.45)) ** 2;
    const radius = TUNING.bellRadius * spread;
    screen.ring(ring.x, ring.y - 6, radius, UMBER, 3);
    if (radius > 10) screen.ring(ring.x, ring.y - 6, radius - 6, GOLD, 2);
  }
}

function drawHud(screen: Screen, state: Roundup) {
  const top = HUD_TOP + 2;
  const y = HUD_TOP + 3;
  screen.rect(0, HUD_TOP, SCREEN_WIDTH, HUD_HEIGHT, INK);
  const penned = state.deer.filter((deer) => deer.mode === "penned").length;
  screen.draw(DEER_ICON, 2, top, { tint: penned === state.deer.length ? GOLD : WHITE });
  screen.text(`${penned}/${state.deer.length}`, 11, y, WHITE);

  // What Santa has in hand is boxed: the bell, or a carrot or the lights once he has them.
  const boxed = state.tool === "carrot" ? 36 : state.tool === "lights" ? 58 : 27;
  screen.rect(boxed - 2, HUD_TOP + 1, 9, 8, DARK);
  screen.rect(boxed - 1, HUD_TOP + 2, 7, 6, INK);
  // The bell goes dim while it's still ringing out, and while a cookie has Santa's attention.
  const ready = state.santa.bellCooldown <= 0 && state.mode === "play" && findSnack(state) == null;
  screen.draw(BELL_ICON, 27, top, { tint: ready ? GOLD : DARK });
  const { carrots, milk, lights } = state.pocket;
  screen.draw(CARROT_ICON, 36, top, { tint: carrots > 0 ? GOLD : DARK });
  if (carrots > 0) screen.text(String(carrots), 44, y, WHITE);
  screen.draw(MILK_ICON, 51, top, { tint: milk ? WHITE : DARK });
  // A string of lights: a wire with three bulbs on it, each a colour of its own and changing, once he has one.
  screen.draw(LIGHTS_ICON, 58, top + 1, { tint: lights > 0 ? LIGHT : DARK });
  if (lights > 0) {
    const colours: Shade[] = [RED, GOLD, ICE];
    for (let bulb = 0; bulb < 3; bulb++) {
      screen.rect(58 + bulb * 2, top + 2, 1, 2, colours[(bulb + Math.floor(state.tick / 16)) % colours.length]);
    }
  }
  for (let heart = 0; heart < TUNING.hearts; heart++) {
    screen.draw(HEART_ICON, 66 + heart * 6, top, { tint: heart < state.hearts ? RED : DARK });
  }

  screen.text(`L${state.level.number}`, 86, y, GOLD);
  // The clock is the colour of the best medal still to be had: gold, then silver, then bronze.
  const { par } = state.level;
  const clock = formatSeconds(state.time);
  const medal = state.time <= par.gold ? GOLD : state.time <= par.silver ? WHITE : PEACH;
  screen.text(clock, SCREEN_WIDTH - 3 - textWidth(clock), y, medal);
  const score = String(state.score);
  screen.text(score, 137 - textWidth(score), y, WHITE);
}

/** A line of news in a box at the top of the screen. */
function drawToast(screen: Screen, state: Roundup) {
  const [toast] = state.toasts;
  if (toast == null) return;
  // An achievement comes on gold, between two stars.
  const width = textWidth(toast.text) + (toast.feat ? 20 : 8);
  const left = Math.round((SCREEN_WIDTH - width) / 2);
  screen.rect(left, 0, width, 10, INK);
  screen.rect(left + 1, 0, width - 2, 9, toast.feat ? GOLD : WHITE);
  screen.text(toast.text, SCREEN_WIDTH / 2, 2, INK, { align: "center" });
  if (toast.feat) {
    screen.draw(STAR, left + 3, 3, { tint: WHITE });
    screen.draw(STAR, left + width - 6, 3, { tint: WHITE });
  }
}

/**
 * Arrows at the screen's edge for what it has scrolled away from: red for each loose deer, gold for each gate with
 * room behind it.
 */
function drawMarks(screen: Screen, state: Roundup) {
  if (state.mode !== "play") return;
  const camera = { x: Math.round(state.camera.x), y: Math.round(state.camera.y) };
  /** `over` is how far past each edge of the screen a thing can be and still show. */
  const mark = (at: Point, arrow: typeof DEER_MARK, over: { side: number; up: number; down: number }) => {
    const x = at.x - camera.x;
    const y = at.y - camera.y;
    const side = Math.max(-over.side - x, x - VIEW_WIDTH - over.side);
    const up = -over.up - y;
    const down = y - VIEW_HEIGHT - over.down;
    if (side <= 0 && up <= 0 && down <= 0) return;
    // It points along whichever way the thing is further off.
    if (side >= Math.max(up, down)) {
      screen.draw(arrow.right, x < 0 ? 1 : VIEW_WIDTH - 6, clamp(y - 8, 12, VIEW_HEIGHT - 9), { flip: x < 0 });
    } else if (down > 0) screen.draw(arrow.down, clamp(x, 5, VIEW_WIDTH - 6) - 3, VIEW_HEIGHT - 7);
    else screen.draw(arrow.up, clamp(x, 5, VIEW_WIDTH - 6) - 3, 2);
  };
  for (const deer of state.deer) {
    if (deer.mode !== "penned") mark(deer, DEER_MARK, { side: 7, up: -3, down: 6 });
  }
  // A gate's posts are still in sight until the screen has scrolled a little way down.
  for (const pen of state.level.pens) {
    if (!pen.full) mark({ x: pen.x, y: FENCE_Y }, GATE_MARK, { side: GATE_REACH, up: -11, down: 0 });
  }
}

const MEDAL_NAMES = { gold: "GOLD", silver: "SILVER", bronze: "BRONZE" } as const;

/** How the level ended, across the middle of the screen: the gate and the full stable stay in view above it. */
function drawOutcome(screen: Screen, state: Roundup, view: RoundupView) {
  if (state.mode === "play" || state.ended <= 0.7) return;
  const blink = Math.floor(state.ended * 2.5) % 2 === 0;
  const middle = SCREEN_WIDTH / 2;
  const number = state.level.number;
  if (state.mode === "over") {
    const isBest = view.best != null && state.score > view.best;
    drawPanel(screen, 57, 108, 56);
    screen.text(state.reason === "trampled" ? "FLATTENED!" : "STUFFED!", middle, 62, RED, {
      scale: 2,
      align: "center",
    });
    screen.text(`OUT OF HEARTS ON LEVEL ${number}`, middle, 77, DARK, { align: "center" });
    screen.text(isBest ? `SCORE ${state.score} BEST!` : `SCORE ${state.score}`, middle, 86, DARK, { align: "center" });
    if (blink && state.ended > CARD_SECONDS && view.action) {
      const retry = view.retry ?? `LEVEL ${number}`;
      screen.text(`${view.action} = TRY ${retry} AGAIN`, middle, 100, INK, { align: "center" });
    }
    return;
  }
  if (state.medal == null) return;
  const { par } = state.level;
  drawPanel(screen, 55, 108, 67);
  screen.text("ROUNDUP!", middle, 60, RED, { scale: 2, align: "center" });
  screen.text(`LEVEL ${state.level.number} IN ${formatSeconds(state.time)}`, middle, 74, DARK, { align: "center" });
  const prize = `${MEDAL_NAMES[state.medal]} MEDAL +${state.bonus}`;
  const left = Math.round(middle - (textWidth(prize) + 10) / 2);
  screen.draw(MEDAL[state.medal], left, 80);
  screen.text(prize, left + 10, 83, INK);
  // The times to beat, so the next go knows what it is after.
  const times = `GOLD ${formatSeconds(par.gold)}  SILVER ${formatSeconds(par.silver)}`;
  screen.text(times, middle, 93, DARK, { align: "center" });
  const isBest = view.best != null && state.score > view.best;
  screen.text(isBest ? `SCORE ${state.score} BEST!` : `SCORE ${state.score}`, middle, 102, DARK, { align: "center" });
  if (blink && state.ended > CARD_SECONDS && view.action) {
    screen.text(`${view.action} = NEXT YARD`, middle, 111, INK, { align: "center" });
  }
}

export function drawRoundup(screen: Screen, state: Roundup, view: RoundupView = {}) {
  // The world, in its own positions, seen from wherever the screen has scrolled to.
  screen.shift(-state.camera.x, -state.camera.y);
  drawGround(screen, state.level, state.tick);

  for (const print of state.imprints) screen.draw(IMPRINT, print.x - 6, print.y - 7);

  // Back to front, by where each thing's feet are: the stable's fence stands among them.
  type Drawable = { y: number; draw: () => void };
  const scene: Drawable[] = [
    { y: FENCE_Y + 1, draw: () => drawStableFence(screen, state) },
    { y: state.santa.y, draw: () => drawSanta(screen, state) },
    ...state.deer.map((deer) => ({ y: deer.y, draw: () => drawDeer(screen, deer, state.tick) })),
    ...state.level.props.map((prop) => ({ y: prop.y, draw: () => drawProp(screen, prop, state.tick) })),
  ];
  // What is left of a snowman lies a little behind its hat.
  for (const heap of state.heaps)
    scene.push({ y: heap.y - 1, draw: () => screen.draw(SNOW_HEAP, heap.x - 8, heap.y - 4) });
  for (const cookie of state.cookies) scene.push({ y: cookie.y + 0.5, draw: () => drawCookie(screen, cookie) });
  for (const pickup of state.pickups) {
    scene.push({ y: pickup.y + 0.5, draw: () => drawPickup(screen, pickup, state.tick) });
  }
  for (const bait of state.baits) scene.push({ y: bait.y - 0.5, draw: () => drawBait(screen, bait) });
  scene.sort((a, b) => a.y - b.y);
  for (const item of scene) item.draw();

  drawCarrotReach(screen, state);
  drawLightsReach(screen, state);
  drawRings(screen, state);
  // Each stable's board, where there is more than one to choose between.
  if (state.level.pens.length > 1) {
    state.level.pens.forEach((pen, index) => {
      const count = state.deer.filter((deer) => deer.mode === "penned" && deer.pen === index).length;
      drawStableSign(screen, pen, count);
    });
  }
  screen.shift(0, 0);

  drawSnowfall(screen, state.tick);
  drawWind(screen, state);
  drawMarks(screen, state);
  drawHud(screen, state);
  drawOutcome(screen, state, view);
  drawToast(screen, state);
}

/** The title card's picture: the name, and Santa facing three deer who have other plans. */
export function drawRoundupTitle(screen: Screen, tick: number) {
  screen.clear(SNOW);
  drawSnowMarks(screen, 96);
  drawSnowfall(screen, tick);
  const middle = SCREEN_WIDTH / 2;
  for (const [text, y, shade] of [
    ["REINDEER", 22, RED],
    ["ROUNDUP", 42, DARK],
  ] as const) {
    screen.text(text, middle + 1, y + 1, INK, { scale: 3, align: "center" });
    screen.text(text, middle, y, shade, { scale: 3, align: "center" });
  }
  drawRail(screen, 0, SCREEN_WIDTH, 92);
  const step = Math.floor(tick / 14) % 2;
  drawShadow(screen, 34, 88, 10);
  drawBody(screen, SANTA.side[step], 34, 88);
  [72, 98, 124].forEach((x, index) => {
    const hop = Math.floor(tick / 9 + index * 2) % 6 === 0 ? 1 : 0;
    drawShadow(screen, x, 88, 10);
    drawBody(screen, DEER.side[(step + index) % 2], x, 88, false, hop);
  });
}
