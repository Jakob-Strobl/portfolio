import {
  deerCanStand,
  gateMouth,
  inYard,
  isClearLine,
  ledgeAt,
  type Level,
  onLedge,
  type Pen,
  YARD_TOP,
} from "./level";
import { CARD_SECONDS, fearRadius, type Point, type Roundup, type RoundupInput, STABLE, TUNING } from "./sim";

/** How far behind a deer he settles before walking it forward. */
const PUSH_GAP = 13;

/** How wide a berth he gives a cookie on the snow. */
const COOKIE_BERTH = TUNING.cookieLure + 10;

/** How far down the yard from a gate a gathered herd waits, and how close to there counts as gathered. */
const MEETING_Y = 66;
const MEETING_RADIUS = 13;

function angleBetween(a: number, b: number) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function toward(from: Point, to: Point): { x: number; y: number } {
  const gap = Math.hypot(to.x - from.x, to.y - from.y);
  return gap < 0.5 ? { x: 0, y: 0 } : { x: (to.x - from.x) / gap, y: (to.y - from.y) / gap };
}

/**
 * The yard as the autopilot sees it: a grid of small squares, each open or not, and how far each is from the nearest
 * gate with room behind it.
 */
const CELL = 4;
const GRID_TOP = YARD_TOP - 8;

type Field = {
  columns: number;
  rows: number;
  /** Where a deer can stand, and where Santa can. */
  open: Uint8Array;
  walk: Uint8Array;
  /** How far each open square is from a gate, by the way a deer would have to go, and which gate that is. */
  toGate: Float32Array;
  gate: Int8Array;
  /** Which squares Santa can walk between: two with the same number here. The top of a ledge with no ramp is its own. */
  region: Int16Array;
  /** Where a deer can leap to from a square at the edge of a ledge: the squares it would come down on. */
  leaps: Map<number, number[]>;
  /** What the field was worked out from, so a yard that has since been changed is worked out again. */
  made: readonly unknown[];
};

const FIELDS = new WeakMap<Level, Field>();

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

type Grid = { columns: number; rows: number };

function centre({ columns }: Grid, cell: number): Point {
  return { x: (cell % columns) * CELL + CELL / 2, y: GRID_TOP + Math.floor(cell / columns) * CELL + CELL / 2 };
}

/** The open squares next to one, each with how far it is to step there. A diagonal step never cuts a corner. */
function* around(open: Uint8Array, { columns, rows }: Grid, cell: number): Generator<[number, number]> {
  const column = cell % columns;
  const row = Math.floor(cell / columns);
  for (const [dx, dy] of NEIGHBOURS) {
    const x = column + dx;
    const y = row + dy;
    if (x < 0 || x >= columns || y < 0 || y >= rows || !open[y * columns + x]) continue;
    if (dx !== 0 && dy !== 0 && !(open[row * columns + x] && open[y * columns + column])) continue;
    yield [y * columns + x, dx !== 0 && dy !== 0 ? Math.SQRT2 : 1];
  }
}

/**
 * The open square nearest a spot, looking a few squares out if the spot itself is closed. With `fits`, the nearest
 * that it says yes to, looking `far` squares out.
 */
function cellNear(open: Uint8Array, grid: Grid, spot: Point, fits?: (cell: number) => boolean, far = 6) {
  const { columns, rows } = grid;
  const column = Math.min(columns - 1, Math.max(0, Math.floor(spot.x / CELL)));
  const row = Math.min(rows - 1, Math.max(0, Math.floor((spot.y - GRID_TOP) / CELL)));
  let best = -1;
  let gap = Infinity;
  // One ring further than the first that has one, in case a square on that ring is nearer than its corner.
  for (let reach = 0, last = far; reach <= last; reach++) {
    if (best >= 0 && last === far) last = Math.min(far, reach);
    for (let y = Math.max(0, row - reach); y <= Math.min(rows - 1, row + reach); y++) {
      for (let x = Math.max(0, column - reach); x <= Math.min(columns - 1, column + reach); x++) {
        const cell = y * columns + x;
        if (!open[cell] || (fits != null && !fits(cell))) continue;
        const at = centre(grid, cell);
        const far = Math.hypot(at.x - spot.x, at.y - spot.y);
        if (far < gap) {
          best = cell;
          gap = far;
        }
      }
    }
  }
  return best;
}

/**
 * The square a body at a spot is in, or the nearest open one on its own level: a square just the other side of a
 * ledge's edge may be nearer, and is somewhere else entirely.
 */
function cellOf(level: Level, open: Uint8Array, grid: Grid, spot: Point) {
  if (level.ledges.length === 0) return cellNear(open, grid, spot);
  const here = ledgeAt(level, spot.x, spot.y);
  const sameLevel = (cell: number) => {
    const at = centre(grid, cell);
    return ledgeAt(level, at.x, at.y) === here;
  };
  const same = cellNear(open, grid, spot, sameLevel);
  return same >= 0 ? same : cellNear(open, grid, spot);
}

function fieldOf(level: Level) {
  // Which stables are full is part of it: a full one has its gate shut, and is nowhere to walk a deer to.
  const full = level.pens.map((pen) => (pen.full ? "full" : "open")).join();
  const made = [level.props, level.ledges, level.water, level.bridges, level.yard, full];
  const kept = FIELDS.get(level);
  if (kept != null && kept.made.every((part, index) => part === made[index])) return kept;

  const columns = Math.ceil(level.width / CELL);
  const rows = Math.ceil((level.yard.bottom + 2 - GRID_TOP) / CELL);
  const grid: Grid = { columns, rows };
  const open = new Uint8Array(columns * rows);
  const walk = new Uint8Array(columns * rows);
  for (let cell = 0; cell < open.length; cell++) {
    const { x, y } = centre(grid, cell);
    const free = level.props.every((prop) => Math.hypot(prop.x - x, prop.y - y) > prop.radius + 5);
    // With a pixel to spare all round, so a route never runs along the very edge of a bank or a bridge's rail.
    const roomy = (stand: (level: Level, x: number, y: number) => boolean) =>
      [-1, 0, 1].every((dx) => [-1, 0, 1].every((dy) => stand(level, x + dx, y + dy)));
    open[cell] = free && roomy(deerCanStand) ? 1 : 0;
    walk[cell] = free && roomy(inYard) ? 1 : 0;
  }
  // Squares hard up against something cost more, so a route keeps a little off the ledges and the banks.
  const tight = new Uint8Array(open.length);
  for (let cell = 0; cell < open.length; cell++) {
    if (!open[cell]) continue;
    const column = cell % columns;
    const row = Math.floor(cell / columns);
    // A bridge is meant to be crossed: no extra cost for the water either side of it.
    const spot = centre(grid, cell);
    const onBridge = level.bridges.some(
      (bridge) =>
        spot.x > bridge.left && spot.x < bridge.right && spot.y > bridge.top - 4 && spot.y < bridge.bottom + 4,
    );
    if (onBridge) continue;
    for (let y = row - 2; y <= row + 2 && !tight[cell]; y++) {
      for (let x = column - 2; x <= column + 2; x++) {
        // The fence doesn't count: a deer walks along it happily.
        if (x < 0 || x >= columns || y < 0 || y >= rows || open[y * columns + x]) continue;
        const at = centre(grid, y * columns + x);
        if (at.x > level.yard.left && at.x < level.yard.right && at.y > level.yard.top && at.y < level.yard.bottom) {
          tight[cell] = 1;
          break;
        }
      }
    }
  }

  // A deer on a ledge can leave it anywhere: from each square at its edge, across to the first ground beyond.
  const leaps = new Map<number, number[]>();
  const landings = new Map<number, [from: number, cost: number][]>();
  if (level.ledges.length > 0) {
    const up = (cell: number) => {
      const at = centre(grid, cell);
      return onLedge(level, at.x, at.y);
    };
    for (let cell = 0; cell < open.length; cell++) {
      if (!open[cell] || !up(cell)) continue;
      const column = cell % columns;
      const row = Math.floor(cell / columns);
      for (const [dx, dy] of NEIGHBOURS.slice(0, 4)) {
        for (let step = 1; step <= 5; step++) {
          const x = column + dx * step;
          const y = row + dy * step;
          if (x < 0 || x >= columns || y < 0 || y >= rows) break;
          const to = y * columns + x;
          // Still on the ledge: not at its edge this way, or another arm of it is in the way.
          if (up(to)) break;
          if (!open[to]) continue;
          if (step === 1) break;
          leaps.set(cell, [...(leaps.get(cell) ?? []), to]);
          landings.set(to, [...(landings.get(to) ?? []), [cell, step + 1]]);
          break;
        }
      }
    }
  }

  // Where Santa can get to from where: squares he can walk between share a number.
  const region = new Int16Array(open.length).fill(-1);
  for (let cell = 0, count = 0; cell < open.length; cell++) {
    if (!walk[cell] || region[cell] >= 0) continue;
    region[cell] = count;
    const queue = [cell];
    for (let head = 0; head < queue.length; head++) {
      for (const [next] of around(walk, grid, queue[head])) {
        if (region[next] >= 0) continue;
        region[next] = count;
        queue.push(next);
      }
    }
    count++;
  }

  const toGate = new Float32Array(open.length).fill(Infinity);
  const gate = new Int8Array(open.length).fill(-1);
  // Outward from the mouth of every gate that is open, all at once: each square ends up with its nearest.
  const frontier: number[] = [];
  level.pens.forEach((pen, index) => {
    const start = pen.full ? -1 : cellNear(open, grid, gateMouth(pen));
    if (start < 0) return;
    toGate[start] = 0;
    gate[start] = index;
    frontier.push(start);
  });
  // A small yard: looking through the whole frontier for the nearest square is quick enough.
  while (frontier.length > 0) {
    let pick = 0;
    for (let index = 1; index < frontier.length; index++) {
      if (toGate[frontier[index]] < toGate[frontier[pick]]) pick = index;
    }
    const cell = frontier[pick];
    frontier[pick] = frontier[frontier.length - 1];
    frontier.pop();
    const reach = (next: number, far: number) => {
      if (far >= toGate[next]) return;
      if (toGate[next] === Infinity) frontier.push(next);
      toGate[next] = far;
      gate[next] = gate[cell];
    };
    for (const [next, step] of around(open, grid, cell)) reach(next, toGate[cell] + step + (tight[next] ? 2.5 : 0));
    // And the squares up on a ledge that a deer would leap down to this one from.
    for (const [from, cost] of landings.get(cell) ?? []) reach(from, toGate[cell] + cost);
  }

  const field: Field = { columns, rows, open, walk, toGate, gate, region, leaps, made };
  FIELDS.set(level, field);
  return field;
}

/** A clear line with a little room either side of it. */
function isClearWay(level: Level, from: Point, to: Point, room = 4) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length < 0.5) return true;
  const sideX = (-(to.y - from.y) / length) * room;
  const sideY = ((to.x - from.x) / length) * room;
  return [-1, 0, 1].every((side) =>
    isClearLine(
      level,
      { x: from.x + sideX * side, y: from.y + sideY * side },
      { x: to.x + sideX * side, y: to.y + sideY * side },
    ),
  );
}

/**
 * Where a deer should be walked next on its way to the nearest open gate: as far along its route as it can go in a
 * straight line. None if no gate can be reached from where it stands.
 */
export function wayToGate(level: Level, from: Point): Point | undefined {
  const field = fieldOf(level);
  let cell = cellOf(level, field.open, field, from);
  if (cell < 0 || field.toGate[cell] === Infinity) return undefined;
  const route: Point[] = [];
  for (let step = 0; step < 40 && field.toGate[cell] > 0; step++) {
    let best = cell;
    for (const [next] of around(field.open, field, cell)) {
      if (field.toGate[next] < field.toGate[best]) best = next;
    }
    // Off the edge of a ledge, if that is the way.
    for (const next of field.leaps.get(cell) ?? []) {
      if (field.toGate[next] < field.toGate[best]) best = next;
    }
    if (best === cell) break;
    cell = best;
    route.push(centre(field, cell));
  }
  for (let index = route.length - 1; index > 0; index--) {
    if (isClearWay(level, from, route[index])) return route[index];
  }
  return route[Math.min(1, route.length - 1)] ?? centre(field, cell);
}

/**
 * How far a spot is from the nearest open gate by the way a deer would have to go, in pixels; Infinity if it cannot
 * get to one.
 */
export function wayLength(level: Level, from: Point) {
  const field = fieldOf(level);
  const cell = cellOf(level, field.open, field, from);
  return cell < 0 ? Infinity : field.toGate[cell] * CELL;
}

/** The stable a deer at a spot should be walked to: the open one nearest by the way it would have to go. */
export function gateFor(level: Level, from: Point): Pen | undefined {
  const field = fieldOf(level);
  const cell = cellOf(level, field.open, field, from);
  return level.pens[cell < 0 ? -1 : field.gate[cell]] ?? level.pens.find((pen) => !pen.full);
}

/** Which way round a deer he has set off, so he doesn't change his mind halfway. */
const TURNS = new WeakMap<Roundup, { deer: Point; turn: number; until: number }>();

/** How long he has stood on one spot, in seconds. */
const STANDS = new WeakMap<Roundup, { x: number; y: number; since: number }>();

function stoodStill(state: Roundup) {
  const { santa } = state;
  const stand = STANDS.get(state);
  if (stand != null && Math.hypot(stand.x - santa.x, stand.y - santa.y) < 1.5 && state.time >= stand.since) {
    return state.time - stand.since;
  }
  STANDS.set(state, { x: santa.x, y: santa.y, since: state.time });
  return 0;
}

/** Santa's way round whatever is between him and where he wants to be: the next spot to make for. */
const ROUTES = new WeakMap<Roundup, { tick: number; next: Point }>();

function wayRound(state: Roundup, target: Point): Point {
  const { level, santa } = state;
  const field = fieldOf(level);
  const start = cellOf(level, field.walk, field, santa);
  if (start < 0) return target;
  // As near to it as he can get: the top of a ledge with no ramp is nowhere he can go.
  const reachable = (cell: number) => field.region[cell] === field.region[start];
  const goal = cellNear(field.walk, field, target, reachable, 16);
  if (goal < 0) return target;
  // Somewhere he can stand, if what he wanted was in the water, or up a ledge, or hard against one.
  const near = cellNear(field.walk, field, target);
  const end = near >= 0 && reachable(near) && inYard(level, target.x, target.y) ? target : centre(field, goal);
  if (isClearLine(level, santa, end)) return end;

  const kept = ROUTES.get(state);
  if (kept != null && state.tick - kept.tick < 8 && isClearLine(level, santa, kept.next)) return kept.next;

  const from = new Int32Array(field.walk.length).fill(-1);
  from[goal] = goal;
  const queue = [goal];
  for (let head = 0; head < queue.length && from[start] < 0; head++) {
    for (const [next] of around(field.walk, field, queue[head])) {
      if (from[next] >= 0) continue;
      from[next] = queue[head];
      queue.push(next);
    }
  }
  if (from[start] < 0) return end;
  // Back along the trail toward the goal, for as long as he could walk straight there.
  // Onto the middle of the square he is in first, if he is too close to a bank to set straight off.
  let next = centre(field, start);
  for (let cell = from[start], step = 0; step < 60; cell = from[cell], step++) {
    const spot = centre(field, cell);
    if (step === 0 ? !isClearLine(level, santa, spot) : !isClearWay(level, santa, spot, 2)) break;
    next = spot;
    if (cell === goal) break;
  }
  ROUTES.set(state, { tick: state.tick, next });
  return next;
}

/**
 * Where to stand to ring a deer down off a ledge he cannot get up: on the ground within earshot of it, out of earshot
 * of the stable, and as nearly behind it as there is such a place. None if there is nowhere.
 */
function ringFrom(state: Roundup, deer: Point, behind: number): Point | undefined {
  const { level, santa } = state;
  const field = fieldOf(level);
  const start = cellOf(level, field.walk, field, santa);
  if (start < 0) return undefined;
  const penned = state.deer.filter((other) => other.mode === "penned");
  let best: { spot: Point; off: number } | undefined;
  for (let turn = 0; turn < 16; turn++) {
    const angle = (turn * Math.PI) / 8;
    for (let reach = 8; reach <= TUNING.bellRadius - 6; reach += 3) {
      const spot = { x: deer.x + Math.cos(angle) * reach, y: deer.y + Math.sin(angle) * reach };
      const cell = cellNear(field.walk, field, spot, undefined, 0);
      if (cell < 0 || field.region[cell] !== field.region[start] || onLedge(level, spot.x, spot.y)) continue;
      if (penned.some((other) => Math.hypot(other.x - spot.x, other.y - spot.y) < TUNING.bellRadius + 8)) break;
      const off = Math.abs(angleBetween(angle, behind));
      if (best == null || off < best.off) best = { spot: centre(field, cell), off };
      break;
    }
  }
  return best?.spot;
}

/**
 * A patient herder, for tests and for filming a clean run: it takes the loose deer nearest a gate with room behind
 * it, circles round behind it, and walks it in, stepping round any cookie in its way. Where a ledge or a stream is in
 * the way it walks the deer round, or over the bridge, by the shortest way there is, and finds its own way round to
 * get behind it. A deer up on a ledge it walks off the edge, going up by the ramp to do it; where there is no ramp it
 * rings the bell from the ground behind it. When a stable fills, it walks the rest to the other. With `bell`, it
 * rings once it is lined up behind a deer far down the yard, and never within earshot of a stable. With `gather`, it
 * first brings the whole herd together below a gate, fetching whichever deer is furthest out, so all of them arrive
 * at the gate at once. With `onward`, it rings for the next yard once a level's card has been up a moment.
 */
export function herd(
  state: Roundup,
  options: { bell?: boolean; gather?: boolean; onward?: boolean } = {},
): RoundupInput {
  const { santa } = state;
  const { yard } = state.level;
  const loose = state.deer.filter((deer) => deer.mode === "free");
  if (state.mode === "cleared") {
    return { x: 0, y: 0, bell: options.onward === true && state.ended > CARD_SECONDS + 0.5 };
  }
  if (loose.length === 0) return { x: 0, y: 0, bell: false };

  const from = (point: Point) => (deer: Point) => Math.hypot(deer.x - point.x, deer.y - point.y);
  const walled = state.level.ledges.length + state.level.water.length > 0;
  const fromGate = (deer: Point) => wayLength(state.level, deer);
  // A herd gathers below the first gate that has room.
  const meeting = state.level.pens.find((pen) => !pen.full) ?? state.level.pens[0];
  const fromMeet = from({ x: meeting.x, y: MEETING_Y });
  const gathering = options.gather === true && loose.some((deer) => fromMeet(deer) > MEETING_RADIUS);
  const deer = gathering
    ? loose.reduce((furthest, other) => (fromMeet(other) > fromMeet(furthest) ? other : furthest))
    : loose.reduce((nearest, other) => (fromGate(other) < fromGate(nearest) ? other : nearest));
  const home = gathering ? meeting : (gateFor(state.level, deer) ?? meeting);
  const gate = { x: home.x, y: STABLE.bottom };
  // Line it up below the gate first, then straight in.
  const lined = Math.abs(deer.x - home.x) < 7;
  let aim: Point = gathering ? { x: meeting.x, y: MEETING_Y } : lined || deer.y < 50 ? gate : { x: home.x, y: 56 };
  // With a ledge or water between the deer and there, it goes by the way round.
  if (walled && !isClearWay(state.level, deer, { x: aim.x, y: Math.max(aim.y, yard.top + 1) })) {
    aim = wayToGate(state.level, deer) ?? aim;
  }
  const push = Math.atan2(aim.y - deer.y, aim.x - deer.x);
  const inside = (spot: Point): Point => ({
    x: Math.min(yard.right, Math.max(yard.left, spot.x)),
    y: Math.min(yard.bottom, Math.max(yard.top, spot.y)),
  });
  const standAt = (angle: number) =>
    inside({ x: deer.x + Math.cos(angle) * PUSH_GAP, y: deer.y + Math.sin(angle) * PUSH_GAP });
  // Santa belongs on the far side of the deer from where it should go. Where that is up a ledge the deer is not on,
  // or off the one it is on, or in the water, he stands as nearly behind it as there is ground on its own level.
  let behind = push + Math.PI;
  if (walled) {
    const fits = (angle: number) => {
      const spot = standAt(angle);
      return inYard(state.level, spot.x, spot.y) && isClearLine(state.level, spot, deer);
    };
    const lean = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2].find((turn) => fits(behind + turn));
    behind += lean ?? 0;
  }
  const here = Math.atan2(santa.y - deer.y, santa.x - deer.x);
  const off = angleBetween(behind, here);
  const gap = Math.hypot(santa.x - deer.x, santa.y - deer.y);
  const pushFrom = standAt(behind);
  let target = pushFrom;
  if (Math.abs(off) > 0.45) {
    // Round the outside without pressing on the deer: outside the range where this one starts to edge away.
    const wide = fearRadius(deer) + 3;
    const swing = (turn: number) => {
      const next = here + turn * (turn === Math.sign(off) ? Math.min(Math.abs(off), 0.7) : 0.7);
      const at = (reach: number) => inside({ x: deer.x + Math.cos(next) * reach, y: deer.y + Math.sin(next) * reach });
      // Closer in, if going wide would put a ledge's edge or water between him and the deer.
      const reach = walled ? [1, 0.7, 0.45].find((part) => isClearLine(state.level, at(wide * part), deer)) : 1;
      return at(wide * (reach ?? 1));
    };
    // The short way round. If he has come to a stand against the fence that way and nothing is moving, the long
    // way, and no changing his mind halfway.
    let turn = Math.sign(off) || 1;
    const kept = TURNS.get(state);
    if (kept != null && kept.deer === deer && state.time < kept.until) turn = kept.turn;
    else if (stoodStill(state) > 1.2) {
      turn = -turn;
      TURNS.set(state, { deer, turn, until: state.time + 3 });
    }
    target = swing(turn);
  } else TURNS.delete(state);
  // Up on a ledge he has no way onto: round to the ground behind it, as near as the bell needs, and ring it down.
  const field = fieldOf(state.level);
  const stranded =
    onLedge(state.level, deer.x, deer.y) &&
    field.region[cellOf(state.level, field.walk, field, deer)] !==
      field.region[cellOf(state.level, field.walk, field, santa)];
  const post = stranded ? ringFrom(state, deer, behind) : undefined;
  if (post != null) target = post;
  // In the snowman's hat there is nothing to get behind: he walks up to the deer, and once it is following he leads
  // it up to the gate.
  if (state.hat > 0 && !stranded) {
    target = gap < TUNING.hatReach - 8 ? { x: home.x, y: yard.top + 5 } : { x: deer.x, y: deer.y };
  }
  const move = toward(santa, walled ? wayRound(state, target) : target);
  // Round any cookie lying near his path: the closer it is, the harder he leans away from it.
  for (const cookie of state.cookies) {
    const near = Math.hypot(santa.x - cookie.x, santa.y - cookie.y);
    if (cookie.phase !== "rest" || near >= COOKIE_BERTH || near < 0.01) continue;
    const lean = (2 * (COOKIE_BERTH - near)) / (COOKIE_BERTH - TUNING.cookieLure);
    // Mostly sideways, so he goes round it rather than stopping in front of it.
    const side = Math.sign((cookie.x - santa.x) * move.y - (cookie.y - santa.y) * move.x) || 1;
    move.x += ((santa.x - cookie.x) / near) * lean + (-(santa.y - cookie.y) / near) * lean * side * -0.8;
    move.y += ((santa.y - cookie.y) / near) * lean + ((santa.x - cookie.x) / near) * lean * side * -0.8;
  }
  const size = Math.hypot(move.x, move.y);
  if (size > 1) {
    move.x /= size;
    move.y /= size;
  }

  const farFromGate = Math.hypot(deer.x - gate.x, deer.y - gate.y) > 62;
  const stableInEarshot = state.deer.some(
    (other) => other.mode === "penned" && Math.hypot(other.x - santa.x, other.y - santa.y) < TUNING.bellRadius + 8,
  );
  // With no way up to it there is nothing else for it, whether he was asked to ring or not.
  const atPost = post != null && Math.hypot(santa.x - post.x, santa.y - post.y) < 4 && gap < TUNING.bellRadius - 2;
  const bell =
    santa.bellCooldown <= 0 &&
    deer.hurry <= 0 &&
    deer.leap == null &&
    !stableInEarshot &&
    (atPost || (options.bell === true && !stranded && Math.abs(off) < 0.25 && gap < 30 && farFromGate));

  return { ...move, bell };
}
