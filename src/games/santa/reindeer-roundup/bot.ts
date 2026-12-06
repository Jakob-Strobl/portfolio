import { CARD_SECONDS, GATE, type Point, type Roundup, type RoundupInput, STABLE, TUNING } from "./sim";

/** How far out Santa swings when he circles a deer: outside the range where it starts to edge away. */
const CIRCLE_RADIUS = TUNING.fearRadius + 3;
/** How far behind a deer he settles before walking it forward. */
const PUSH_GAP = 13;

/** How wide a berth he gives a cookie on the snow. */
const COOKIE_BERTH = TUNING.cookieLure + 10;

/** Where a gathered herd waits, a few steps below the gate, and how close to it counts as gathered. */
const MEETING_POINT = { x: GATE.x, y: 66 };
const MEETING_RADIUS = 13;

function angleBetween(a: number, b: number) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function toward(from: Point, to: Point): { x: number; y: number } {
  const gap = Math.hypot(to.x - from.x, to.y - from.y);
  return gap < 0.5 ? { x: 0, y: 0 } : { x: (to.x - from.x) / gap, y: (to.y - from.y) / gap };
}

/**
 * A patient herder, for tests and for filming a clean run: it takes the loose deer nearest the gate, circles round
 * behind it, and walks it in, stepping round any cookie in its way. With `bell`, it rings once it is lined up behind a deer far down the yard, and never
 * within earshot of the stable. With `gather`, it first brings the whole herd together below the gate, fetching
 * whichever deer is furthest out, so all three arrive at the gate at once. With `onward`, it rings for the next yard
 * once a level's card has been up a moment.
 */
export function herd(
  state: Roundup,
  options: { bell?: boolean; gather?: boolean; onward?: boolean } = {},
): RoundupInput {
  const { santa } = state;
  const { yard } = state.level;
  const gate = { x: GATE.x, y: STABLE.bottom };
  const loose = state.deer.filter((deer) => deer.mode === "free");
  if (state.mode === "cleared") {
    return { x: 0, y: 0, bell: options.onward === true && state.ended > CARD_SECONDS + 0.5 };
  }
  if (loose.length === 0) return { x: 0, y: 0, bell: false };

  const from = (point: Point) => (deer: Point) => Math.hypot(deer.x - point.x, deer.y - point.y);
  const fromGate = from(gate);
  const fromMeet = from(MEETING_POINT);
  const gathering = options.gather === true && loose.some((deer) => fromMeet(deer) > MEETING_RADIUS);
  const deer = gathering
    ? loose.reduce((furthest, other) => (fromMeet(other) > fromMeet(furthest) ? other : furthest))
    : loose.reduce((nearest, other) => (fromGate(other) < fromGate(nearest) ? other : nearest));
  // Line it up below the gate first, then straight in.
  const lined = Math.abs(deer.x - GATE.x) < 7;
  const aim = gathering ? MEETING_POINT : lined || deer.y < 50 ? gate : { x: GATE.x, y: 56 };
  const push = Math.atan2(aim.y - deer.y, aim.x - deer.x);
  // Santa belongs on the far side of the deer from where it should go.
  const behind = push + Math.PI;
  const here = Math.atan2(santa.y - deer.y, santa.x - deer.x);
  const off = angleBetween(behind, here);
  const gap = Math.hypot(santa.x - deer.x, santa.y - deer.y);

  let target: Point;
  if (Math.abs(off) > 0.45) {
    // Round the outside, the short way, without pressing on the deer.
    const next = here + Math.sign(off) * Math.min(Math.abs(off), 0.7);
    target = { x: deer.x + Math.cos(next) * CIRCLE_RADIUS, y: deer.y + Math.sin(next) * CIRCLE_RADIUS };
  } else {
    target = { x: deer.x + Math.cos(behind) * PUSH_GAP, y: deer.y + Math.sin(behind) * PUSH_GAP };
  }
  target.x = Math.min(yard.right, Math.max(yard.left, target.x));
  target.y = Math.min(yard.bottom, Math.max(yard.top, target.y));
  const move = toward(santa, target);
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
  const bell =
    options.bell === true &&
    santa.bellCooldown <= 0 &&
    deer.hurry <= 0 &&
    Math.abs(off) < 0.25 &&
    gap < 30 &&
    farFromGate &&
    !stableInEarshot;

  return { ...move, bell };
}
