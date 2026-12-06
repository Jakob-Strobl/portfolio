import { herd, wayLength, wayToGate } from "../../src/games/santa/reindeer-roundup/bot";
import { featById, FEATS } from "../../src/games/santa/reindeer-roundup/feats";
import { drawRecords } from "../../src/games/santa/reindeer-roundup/records";
import { drawRoundup } from "../../src/games/santa/reindeer-roundup/render";
import { hasHolidayHatTrick } from "../../src/games/santa/reindeer-roundup/mission";
import { emptySave, readSave, type RoundupSave } from "../../src/games/santa/reindeer-roundup/save";
import { DEER_KINDS, deerKind, NAMED_KINDS, pickHerd, PLAIN_KIND } from "../../src/games/santa/reindeer-roundup/kinds";
import {
  gateMouth,
  herdSize,
  inYard,
  isBlocked,
  isClearLine,
  type Ledge,
  LEDGE_FACE,
  ledgeAt,
  type Level,
  makeLevel,
  MAX_HERD,
  onLedge,
  sameLevel,
  stallsOf,
  surfaceAt,
  VIEW_HEIGHT,
  VIEW_WIDTH,
} from "../../src/games/santa/reindeer-roundup/level";
import {
  CARD_SECONDS,
  carrotSpot,
  COOKIE_TIMING,
  countPenned,
  createRoundup,
  type Deer,
  fearRadius,
  findSnack,
  knockSnowman,
  GATE_MOUTH,
  LEAP_SECONDS,
  NO_INPUT,
  type Roundup,
  type RoundupEvent,
  type RoundupInput,
  SCORING,
  STABLE,
  STALLS,
  stepRoundup,
  throwCookie,
  throwPickup,
  treeInReach,
  TUNING,
} from "../../src/games/santa/reindeer-roundup/sim";
import { probeInputs } from "../helpers/roundup-probe";
import {
  BROWN,
  createScreen,
  GOLD,
  ICE,
  INK,
  PEACH,
  RED,
  SCREEN_HEIGHT,
  SCREEN_PALETTE,
  SCREEN_WIDTH,
  textWidth,
  UMBER,
  WHITE,
} from "../../src/games/santa/screen";

const SECOND = 60;

/** Steps a run until `done` or the time runs out, collecting what happened and when (in steps). */
function play(
  state: Roundup,
  input: (state: Roundup) => RoundupInput,
  done: (state: Roundup) => boolean,
  seconds = 120,
) {
  const events: { event: RoundupEvent; step: number }[] = [];
  for (let step = 0; step < seconds * SECOND && !done(state); step++) {
    stepRoundup(state, input(state));
    for (const event of state.events) events.push({ event, step });
  }
  return events;
}

const names = (events: { event: RoundupEvent }[]) => events.map(({ event }) => event);
const still = () => NO_INPUT;
const isOver = (state: Roundup) => state.mode === "cleared";
const gapTo = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** The pad pushed from one spot straight at another. */
function toward(from: { x: number; y: number }, to: { x: number; y: number }) {
  const gap = gapTo(from, to) || 1;
  return { x: (to.x - from.x) / gap, y: (to.y - from.y) / gap };
}

/** Puts a deer in the first stable, as if it had just been walked in. */
function penDeer(state: Roundup, index: number) {
  const deer = state.deer[index];
  const [home] = state.level.pens;
  Object.assign(deer, stallsOf(home)[index], { mode: "penned", pen: 0, stall: index, vx: 0, vy: 0 });
  home.full = countPenned(state) >= home.room;
}

/** Stands every loose deer in a gateway with room behind it: one more step and they are all in. */
function standAtGates(state: Roundup, also: Partial<Roundup["deer"][number]> = {}) {
  const { pens } = state.level;
  const taken = pens.map(
    (_, index) => state.deer.filter((deer) => deer.mode === "penned" && deer.pen === index).length,
  );
  for (const deer of state.deer) {
    const index = taken.findIndex((count, at) => count < pens[at].room);
    if (deer.mode !== "free" || index < 0) continue;
    taken[index]++;
    Object.assign(deer, { x: pens[index].x, y: STABLE.bottom + 1 }, also);
  }
}

/** Room for a test that plays the best part of an hour of the game: several seconds, on a busy machine. */
const LONG = 30_000;

describe("Reindeer Roundup herding", () => {
  it("starts with Santa by the gate and three loose deer down the yard", () => {
    const state = createRoundup({ seed: 1 });

    expect(state.mode).toBe("play");
    expect(state.deer).toHaveLength(3);
    expect(countPenned(state)).toBe(0);
    for (const deer of state.deer) expect(deer.y).toBeGreaterThan(state.santa.y + 20);
  });

  it("moves a deer away from Santa, the faster the closer he is", () => {
    const retreat = (gap: number) => {
      const state = createRoundup({ seed: 2, cookie: "never" });
      const [deer] = state.deer;
      Object.assign(deer, { x: 80, y: 90 });
      Object.assign(state.santa, { x: 80 - gap, y: 90 });
      for (let step = 0; step < SECOND / 2; step++) stepRoundup(state);
      return deer.x - 80;
    };

    expect(retreat(60)).toBeLessThan(6);
    expect(retreat(30)).toBeGreaterThan(2);
    expect(retreat(12)).toBeGreaterThan(retreat(30) * 2);
  });

  it("lets Santa circle behind a straggler and steer it through the gate", () => {
    const state = createRoundup({ seed: 5, cookie: "never" });
    const events = play(
      state,
      (run) => herd(run),
      (run) => countPenned(run) === 1,
    );

    expect(countPenned(state)).toBe(1);
    expect(names(events)).toContain("penned");
    const penned = state.deer.find((deer) => deer.mode === "penned")!;
    expect(penned.y).toBeLessThanOrEqual(STABLE.bottom);
  });

  it("is won by herding all three in, on every seed tried, with and without the bell", () => {
    for (const bell of [false, true]) {
      for (let seed = 1; seed <= 12; seed++) {
        const state = createRoundup({ seed, cookie: "never" });
        const events = play(state, (run) => herd(run, { bell }), isOver);

        expect(state.mode, `seed ${seed}, bell ${bell}`).toBe("cleared");
        expect(countPenned(state)).toBe(3);
        expect(names(events).filter((event) => event === "cleared")).toHaveLength(1);
        expect(state.time).toBeLessThan(90);
      }
    }
  });

  it("stops the clock at the win and swings the gate shut", () => {
    const state = createRoundup({ seed: 3, cookie: "never" });
    play(state, (run) => herd(run), isOver);
    const time = state.time;
    for (let step = 0; step < SECOND; step++) stepRoundup(state);

    expect(state.time).toBe(time);
    expect(state.gates).toEqual([1]);
    expect(state.ended).toBeGreaterThan(0.9);
    // Every deer has found its own stall.
    expect(new Set(state.deer.map((deer) => deer.stall)).size).toBe(3);
  });

  it("keeps Santa in the yard and out of the stable", () => {
    const state = createRoundup({ seed: 4, cookie: "never" });
    for (let step = 0; step < 5 * SECOND; step++) stepRoundup(state, { x: 0, y: -1, bell: false });
    const { yard } = state.level;
    expect(state.santa.y).toBeGreaterThanOrEqual(yard.top);
    expect(state.santa.y).toBeLessThan(yard.top + 1);
    for (let step = 0; step < 5 * SECOND; step++) stepRoundup(state, { x: -1, y: 1, bell: false });
    expect(state.santa.x).toBeGreaterThanOrEqual(yard.left);
    expect(state.santa.x).toBeLessThan(yard.left + 1);
    expect(state.santa.y).toBeLessThanOrEqual(yard.bottom);
  });

  it("replays the same run from the same seed and inputs", () => {
    const run = (seed: number) => {
      const state = createRoundup({ seed, cookie: "never" });
      play(state, (current) => herd(current, { bell: true }), isOver);
      return JSON.stringify(state);
    };

    expect(run(9)).toBe(run(9));
    expect(run(9)).not.toBe(run(10));
  });
});

describe("Reindeer Roundup levels", () => {
  it("clears a level with a medal for the time, and opens the next yard on the bell, score and all", () => {
    const state = createRoundup({ seed: 5, cookie: "never" });
    expect(state.level.number).toBe(1);
    const events = play(state, (run) => herd(run, { bell: true }), isOver);
    expect(names(events)).toContain("cleared");
    expect(state.cleared).toBe(1);

    const { par } = state.level;
    const medal = state.time <= par.gold ? "gold" : state.time <= par.silver ? "silver" : "bronze";
    expect(state.medal).toBe(medal);
    expect(state.bonus).toBe(SCORING.medal[medal] + SCORING.second * Math.max(0, Math.floor(par.silver - state.time)));
    // The first yard's snowman stands near the herd, and a rung deer may go through him.
    expect(state.score).toBe(3 * PLAIN_KIND.points + state.bonus + state.bowled * SCORING.snowman);
    const score = state.score;

    // The card has to be seen before the bell moves on.
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.mode).toBe("cleared");
    for (let step = 0; step < CARD_SECONDS * SECOND + 1; step++) stepRoundup(state);
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.events).toContain("next");
    expect(state.mode).toBe("play");
    expect(state.level.number).toBe(2);
    expect(state.score).toBe(score);
    expect(state.time).toBe(0);
    expect(countPenned(state)).toBe(0);
    expect(state.toasts.at(-1)?.text).toBe("LEVEL 2");
  });

  it("pays for a deer once: one that gets out and is walked back in earns nothing more", () => {
    const state = createRoundup({ seed: 8, cookie: "never" });
    play(
      state,
      (run) => herd(run),
      (run) => countPenned(run) === 1,
    );
    expect(state.score).toBe(PLAIN_KIND.points);
    Object.assign(state.santa, { x: GATE_MOUTH.x, y: GATE_MOUTH.y + 20 });
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.escapes).toBe(1);
    play(
      state,
      (run) => herd(run),
      (run) => countPenned(run) === 1,
    );
    expect(state.score).toBe(PLAIN_KIND.points);
  });

  it("lays out the same yards for the same run, different ones for another, and a bigger yard and herd later on", () => {
    expect(makeLevel(7, 4)).toEqual(makeLevel(7, 4));
    expect(makeLevel(7, 4)).not.toEqual(makeLevel(8, 4));
    expect(makeLevel(7, 4)).not.toEqual(makeLevel(7, 5));
    // The first yard is the same shape for everyone.
    expect(makeLevel(1, 1).props).toEqual(makeLevel(2, 1).props);

    expect(herdSize(1)).toBe(3);
    expect(herdSize(3)).toBe(4);
    expect(herdSize(40)).toBe(MAX_HERD);
    for (let seed = 1; seed <= 20; seed++) {
      for (const number of [1, 2, 5, 9, 14]) {
        const level = makeLevel(seed, number);
        expect(level.starts).toHaveLength(herdSize(number));
        const before = makeLevel(seed, Math.max(1, number - 1));
        expect(level.yard.bottom).toBeGreaterThanOrEqual(before.yard.bottom);
        expect(level.width).toBeGreaterThanOrEqual(before.width);
        // The first yard is as wide as the screen; every one after it is wider. All are longer than the screen, with
        // the fence just inside the world's edge.
        if (number === 1) expect(level.width).toBe(VIEW_WIDTH);
        else expect(level.width).toBeGreaterThan(VIEW_WIDTH);
        expect(level.yard.bottom).toBeGreaterThan(VIEW_HEIGHT);
        // The first stable is in the middle of the top fence, and Santa starts outside it.
        expect(level.pens[0].x).toBe(level.width / 2);
        expect(level.yard.right).toBe(level.width - level.yard.left);
        expect(level.par.gold).toBeLessThan(level.par.silver);
        for (const spot of [...level.starts, ...level.props]) {
          expect(inYard(level, spot.x, spot.y), `seed ${seed} level ${number}`).toBe(true);
        }
        // Nothing stands in the lane up to a gate.
        for (const prop of level.props) {
          expect(level.pens.some((pen) => Math.abs(prop.x - pen.x) < 20 && prop.y < 80)).toBe(false);
        }
        // One tree in every yard is bare, waiting for its lights.
        expect(level.props.filter((prop) => prop.bare).map((prop) => prop.kind)).toEqual(["tree"]);
        expect(level.props.some((prop) => prop.lit)).toBe(false);
      }
    }
    // The yards grow outward from the first, and stop growing.
    const widths = [1, 2, 3, 4, 5, 7, 9, 20].map((number) => makeLevel(1, number).width);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(new Set(widths).size).toBeGreaterThanOrEqual(6);
    expect(makeLevel(1, 9).width).toBe(makeLevel(1, 20).width);
  });

  it("starts with a yard that only scrolls down, and only a little", () => {
    const state = createRoundup({ seed: 6, cookie: "never" });
    const lowest = state.level.yard.bottom + 7 - VIEW_HEIGHT;
    expect(lowest).toBeGreaterThan(20);
    expect(lowest).toBeLessThan(45);
    for (let step = 0; step < 4 * SECOND; step++) stepRoundup(state, { x: 1, y: 1, bell: false });
    expect(state.camera).toEqual({ x: 0, y: lowest });
    for (let step = 0; step < 4 * SECOND; step++) stepRoundup(state, { x: -1, y: -1, bell: false });
    expect(state.camera).toEqual({ x: 0, y: 0 });
    // Two of the herd are on the screen from the start, and the third is just below it.
    const fresh = createRoundup({ seed: 6, cookie: "never" });
    const below = fresh.deer.filter((deer) => deer.y > VIEW_HEIGHT);
    expect(below).toHaveLength(1);
    expect(below[0].y).toBeLessThan(fresh.level.yard.bottom);
  });

  it(
    "is herded level after level by the autopilot, on every seed tried",
    () => {
      for (let seed = 1; seed <= 6; seed++) {
        // Hearts to spare: this is about the yards, not about a deer running him down on the way.
        const state = createRoundup({ seed, cookie: "never", hearts: 99 });
        // Up and down the ledges of the second yard, over the stream of the fourth, through the wind of the sixth.
        play(
          state,
          (run) => herd(run, { bell: true, onward: true }),
          (run) => run.cleared === 8,
          1200,
        );
        expect(state.cleared, `seed ${seed}`).toBe(8);
        expect(state.level.number).toBe(8);
        expect(state.deer).toHaveLength(herdSize(8));
      }
    },
    LONG,
  );

  it("times the medals by how far the herd has to be walked, so that a patient herder earns gold more often than not", () => {
    const medals = { gold: 0, silver: 0, bronze: 0 };
    for (let seed = 1; seed <= 6; seed++) {
      for (const number of [1, 2, 3]) {
        // The autopilot is patient rather than quick: one deer at a time, and round the long way.
        const state = createRoundup({ seed, level: number, cookie: "never", hearts: 99 });
        play(state, (run) => herd(run, { bell: true }), isOver, 200);
        expect(state.mode, `seed ${seed} level ${number}`).toBe("cleared");
        medals[state.medal!]++;
      }
    }
    expect(medals.gold).toBeGreaterThanOrEqual(13);
    expect(medals.bronze).toBe(0);
    // And where there is a stream to get the herd across, and a wind, there is time for those too.
    const wet = { gold: 0, silver: 0, bronze: 0 };
    for (let seed = 1; seed <= 6; seed++) {
      const state = createRoundup({ seed, level: 6, cookie: "never", hearts: 99 });
      play(state, (run) => herd(run, { bell: true }), isOver, 400);
      expect(state.mode, `seed ${seed} level 6`).toBe("cleared");
      wet[state.medal!]++;
    }
    expect(wet.gold).toBeGreaterThanOrEqual(4);
    expect(wet.bronze).toBeLessThanOrEqual(1);

    const mean = (number: number, time: "gold" | "silver") =>
      Array.from({ length: 20 }, (_, seed) => makeLevel(seed, number).par[time]).reduce((sum, par) => sum + par) / 20;
    // The first yard gives half a minute for gold and most of a minute for silver, and later yards more.
    expect(mean(1, "gold")).toBeGreaterThan(28);
    expect(mean(1, "silver")).toBeGreaterThan(50);
    for (const number of [2, 5, 8, 11]) expect(mean(number, "gold")).toBeGreaterThan(mean(number - 1, "gold"));
    // Silver is always most of twice the gold time.
    for (let seed = 1; seed <= 20; seed++) {
      for (const number of [1, 4, 9]) {
        const { gold, silver } = makeLevel(seed, number).par;
        expect(silver / gold).toBeGreaterThan(1.65);
      }
    }

    // In the first yard nothing is in the way, so the times go by the walk alone: the further off the herd starts,
    // the longer it is given.
    const yards = Array.from({ length: 30 }, (_, seed) => makeLevel(seed, 1));
    const walk = (level: (typeof yards)[number]) =>
      level.starts.reduce((sum, spot) => sum + Math.hypot(spot.x - GATE_MOUTH.x, spot.y - GATE_MOUTH.y), 0);
    yards.sort((a, b) => walk(a) - walk(b));
    expect(walk(yards[29])).toBeGreaterThan(walk(yards[0]) + 10);
    for (let index = 1; index < yards.length; index++) {
      expect(yards[index].par.gold).toBeGreaterThanOrEqual(yards[index - 1].par.gold);
    }
    expect(yards[29].par.gold).toBeGreaterThan(yards[0].par.gold);
  });

  it("scrolls the screen about a yard after Santa, both ways, and back up to the stable once it is full", () => {
    const state = createRoundup({ seed: 3, level: 3, cookie: "never" });
    // Nothing in the way of a straight walk.
    Object.assign(state.level, { ledges: [], patches: [], props: [] });
    const middle = state.level.width / 2 - VIEW_WIDTH / 2;
    expect(state.camera).toEqual({ x: middle, y: 0 });
    for (let step = 0; step < 6 * SECOND; step++) stepRoundup(state, { x: 0, y: 1, bell: false });
    const lowest = state.level.yard.bottom + 7 - VIEW_HEIGHT;
    expect(lowest).toBeGreaterThan(40);
    expect(state.camera).toEqual({ x: middle, y: lowest });

    // And across: the yard is wider than the screen, and the screen stops at its far fence.
    for (let step = 0; step < 6 * SECOND; step++) stepRoundup(state, { x: 1, y: 0, bell: false });
    const furthest = state.level.width - VIEW_WIDTH;
    expect(furthest).toBeGreaterThan(40);
    expect(state.camera).toEqual({ x: furthest, y: lowest });
    // And back the other way, to its near one.
    for (let step = 0; step < 8 * SECOND; step++) stepRoundup(state, { x: -1, y: 0, bell: false });
    expect(state.camera).toEqual({ x: 0, y: lowest });
    for (let step = 0; step < 8 * SECOND; step++) stepRoundup(state, { x: 1, y: 0, bell: false });
    // Santa is on screen wherever he stands.
    expect(state.santa.x).toBeGreaterThan(state.level.yard.right - 1);
    expect(state.santa.x - state.camera.x).toBeLessThan(VIEW_WIDTH);
    expect(state.santa.y - state.camera.y).toBeLessThan(VIEW_HEIGHT);

    // Half way back, he is in the middle of it.
    Object.assign(state.santa, { x: state.level.width / 2, y: 100 });
    for (let step = 0; step < 3 * SECOND; step++) stepRoundup(state);
    expect(state.camera.x).toBe(middle);

    play(state, (run) => herd(run), isOver);
    for (let step = 0; step < 2 * SECOND; step++) stepRoundup(state);
    expect(state.camera.y).toBe(0);
  });

  it("starts a yard with the screen already on Santa, wherever its stable is", () => {
    for (let seed = 1; seed <= 12; seed++) {
      for (const number of [2, 3, 4, 7]) {
        const state = createRoundup({ seed, level: number, cookie: "never" });
        const [home] = state.level.pens;
        expect(state.santa.x).toBe(home.x);
        expect(state.camera.x).toBe(Math.min(Math.max(home.x - VIEW_WIDTH / 2, 0), state.level.width - VIEW_WIDTH));
      }
    }
  });
});

describe("Reindeer Roundup bell", () => {
  it("hurries a nearby deer away from Santa, off the straight line", () => {
    const state = createRoundup({ seed: 6, cookie: "never" });
    const [deer, ...others] = state.deer;
    Object.assign(deer, { x: 80, y: 100 });
    for (const other of others) Object.assign(other, { x: 20, y: 120 });
    Object.assign(state.santa, { x: 80, y: 124 });
    // Out of the range where Santa alone would move it.
    expect(Math.hypot(deer.x - state.santa.x, deer.y - state.santa.y)).toBeLessThan(TUNING.fearRadius);
    const walked = createRoundup({ seed: 6, cookie: "never" });
    Object.assign(walked.deer[0], { x: 80, y: 100 });
    Object.assign(walked.santa, { x: 80, y: 124 });

    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.events).toContain("bell");
    for (let step = 0; step < SECOND / 2; step++) {
      stepRoundup(state);
      stepRoundup(walked);
    }

    // Further than a walk would have taken it, up the yard, and not dead straight.
    expect(100 - deer.y).toBeGreaterThan((100 - walked.deer[0].y) * 2);
    expect(Math.abs(deer.x - 80)).toBeGreaterThan(3);
  });

  it("leaves deer out of earshot alone, and needs a moment between rings", () => {
    const state = createRoundup({ seed: 7, cookie: "never" });
    const [deer] = state.deer;
    Object.assign(deer, { x: 150, y: 120 });
    Object.assign(state.santa, { x: 20, y: 50 });

    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(deer.hurry).toBe(0);
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.events).toEqual(["bell-wait"]);
    expect(state.bells).toBe(1);

    for (let step = 0; step < TUNING.bellCooldown * SECOND + 1; step++) stepRoundup(state);
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.bells).toBe(2);
  });

  it("ruins a nearly perfect run when rung at the gate: penned deer bolt back out", () => {
    const state = createRoundup({ seed: 8, cookie: "never" });
    penDeer(state, 0);
    penDeer(state, 1);
    Object.assign(state.deer[2], { x: GATE_MOUTH.x, y: GATE_MOUTH.y + 6 });
    Object.assign(state.santa, { x: GATE_MOUTH.x, y: GATE_MOUTH.y + 20 });
    expect(countPenned(state)).toBe(2);

    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.events).toEqual(expect.arrayContaining(["bell", "spooked"]));
    expect(countPenned(state)).toBe(0);
    expect(state.escapes).toBe(2);

    for (let step = 0; step < 2 * SECOND; step++) stepRoundup(state);
    // Both are back out in the yard, loose again.
    for (const deer of state.deer.slice(0, 2)) {
      expect(deer.mode).toBe("free");
      expect(deer.y).toBeGreaterThan(state.level.yard.top + 20);
    }
    expect(state.mode).toBe("play");
  });

  it("is safe to ring from far down the yard with deer already penned", () => {
    const state = createRoundup({ seed: 8, cookie: "never" });
    penDeer(state, 0);
    Object.assign(state.santa, { x: 80, y: 110 });

    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.events).toContain("bell");
    expect(countPenned(state)).toBe(1);
  });
});

/** A run with a cookie lying on the snow at Santa's feet, about to take him over. */
function withCookieAtFeet(seed: number, setUp: (state: Roundup) => void = () => {}) {
  const state = createRoundup({ seed, cookie: "never" });
  // The herd out of earshot unless a test says otherwise.
  state.deer.forEach((deer, index) => Object.assign(deer, { x: 130 + index * 10, y: 50 }));
  Object.assign(state.santa, { x: 30, y: 118 });
  setUp(state);
  throwCookie(state, true);
  return state;
}

describe("Reindeer Roundup cookie", () => {
  it("comes over the fence a while into a run, at once in a rigged playtest, and never when told never", () => {
    const never = createRoundup({ seed: 1, cookie: "never" });
    expect(names(play(never, still, () => false, 40))).not.toContain("cookie");
    expect(never.cookies).toHaveLength(0);

    for (let seed = 1; seed <= 10; seed++) {
      const state = createRoundup({ seed });
      const events = play(state, still, (run) => run.cookies.some((cookie) => cookie.phase === "rest"), 40);
      const thrown = events.find(({ event }) => event === "cookie")!.step / SECOND;
      expect(thrown).toBeGreaterThanOrEqual(TUNING.cookieFirst[0] - 0.1);
      expect(thrown).toBeLessThanOrEqual(TUNING.cookieFirst[1] + 0.1);
      expect(names(events).at(-1)).toBe("land");

      // It lands in the open yard, not on top of him and not in the gateway.
      const [cookie] = state.cookies;
      const { yard } = state.level;
      expect(cookie.x).toBeGreaterThan(yard.left);
      expect(cookie.x).toBeLessThan(yard.right);
      expect(cookie.y).toBeGreaterThan(yard.top + 10);
      expect(cookie.y).toBeLessThan(yard.bottom);
      expect(gapTo(cookie, state.santa)).toBeGreaterThan(TUNING.cookieLure);
      expect(state.santa.pose).toBe("walk");
    }

    const rigged = createRoundup({ seed: 1, cookie: "always" });
    const events = play(rigged, still, (run) => run.cookies.length > 0, 5);
    expect(events.at(-1)!.step / SECOND).toBeLessThan(1);
  });

  it("lies where it lands and is no bother from a few steps off, until Santa strays right up to it", () => {
    const state = createRoundup({ seed: 4 });
    play(state, still, (run) => run.cookies.some((cookie) => cookie.phase === "rest"), 40);
    const [cookie] = state.cookies;
    const spot = { x: cookie.x, y: cookie.y };

    // From whichever side has the room: up the yard of it, or down.
    const { yard } = state.level;
    const side = cookie.y > (yard.top + yard.bottom) / 2 ? -1 : 1;
    Object.assign(state.santa, { x: cookie.x, y: cookie.y + side * (TUNING.cookieLure + 3) });
    for (let step = 0; step < 2 * SECOND; step++) stepRoundup(state);
    expect(cookie.phase).toBe("rest");
    expect({ x: cookie.x, y: cookie.y }).toEqual(spot);
    expect(findSnack(state)).toBeUndefined();

    // One step closer than that.
    for (let step = 0; step < SECOND && findSnack(state) == null; step++)
      stepRoundup(state, { x: 0, y: -side, bell: false });
    expect(findSnack(state)).toBe(cookie);
    expect(state.santa.pose).toBe("spot");
    expect(state.events).toContain("spot");
  });

  it("takes Santa out of the player's hands: he walks up, eats it, a quiet beat, a belch, and he is theirs again", () => {
    const state = withCookieAtFeet(7);
    const start = { x: state.santa.x, y: state.santa.y };
    play(state, still, (run) => findSnack(run) != null, 5);
    expect(state.events).toContain("spot");
    // Holding left and hammering the bell changes nothing once he has seen it.
    const bells = state.bells;
    const events = play(
      state,
      () => ({ x: -1, y: 0, bell: true }),
      (run) => run.eaten === 1,
      12,
    );

    // The belch costs him a heart, on the step the pad comes back.
    expect(names(events)).toEqual(["catch", "munch", "munch", "munch", "belch", "hurt"]);
    expect(state.hearts).toBe(TUNING.hearts - 1);
    const at = (event: RoundupEvent) => events.find((entry) => entry.event === event)!.step / SECOND;
    const lastBite = events.filter(({ event }) => event === "munch").at(-1)!.step / SECOND;
    // Nothing at all happens between the last bite and the belch.
    expect(at("belch") - lastBite).toBeGreaterThanOrEqual(COOKIE_TIMING.beat);
    expect(state.bells).toBe(bells);
    // He went to the cookie, not left.
    expect(gapTo(state.santa, start)).toBeLessThan(TUNING.cookieLure + 60);
    expect(state.cookies).toHaveLength(0);
    expect(state.mode).toBe("play");

    // The clock never stopped, and the pad works again.
    expect(state.time).toBeCloseTo(state.tick / SECOND, 5);
    const x = state.santa.x;
    for (let step = 0; step < SECOND / 2; step++) stepRoundup(state, { x: 1, y: 0, bell: false });
    expect(state.santa.x).toBeGreaterThan(x + 10);
    expect(state.santa.pose).toBe("aghast");
    for (let step = 0; step < SECOND; step++) stepRoundup(state);
    expect(state.santa.pose).toBe("walk");
  });

  it("may send deer back out of the stable with the belch, but not always, and none leaves the yard", () => {
    const fled: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const state = withCookieAtFeet(seed, (run) => {
        penDeer(run, 0);
        penDeer(run, 1);
      });
      const events = play(state, still, (run) => run.eaten === 1, 12);
      fled.push(state.escapes);
      expect(names(events).filter((event) => event === "spooked")).toHaveLength(state.escapes);
      expect(countPenned(state)).toBe(2 - state.escapes);

      for (let step = 0; step < 4 * SECOND; step++) {
        stepRoundup(state);
        for (const deer of state.deer) {
          expect(deer.x).toBeGreaterThanOrEqual(state.level.yard.left);
          expect(deer.x).toBeLessThanOrEqual(state.level.yard.right);
          expect(deer.y).toBeGreaterThanOrEqual(STABLE.top);
          expect(deer.y).toBeLessThanOrEqual(state.level.yard.bottom);
        }
      }
      expect(state.mode).toBe("play");
    }

    // Sometimes both stay put, sometimes one goes, sometimes both: more often than not at least one.
    expect(new Set(fled)).toEqual(new Set([0, 1, 2]));
    const some = fled.filter((count) => count > 0).length / fled.length;
    expect(some).toBeGreaterThan(0.5);
    expect(some).toBeLessThan(0.95);
  });

  it("empties the stable every time in a rigged playtest, so the shot can be filmed", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const state = createRoundup({ seed, cookie: "always", stage: "gate" });
      expect(countPenned(state)).toBe(2);
      const events = play(state, still, (run) => run.eaten === 1, 12);

      expect(names(events)).toEqual(expect.arrayContaining(["cookie", "land", "spot", "belch", "scatter"]));
      expect(state.escapes).toBe(2);
      expect(countPenned(state)).toBe(0);
      expect(state.time).toBeLessThan(8);
    }
  });

  it("holds the loose deer still to watch through the quiet beat, then scatters the ones in earshot", () => {
    const state = withCookieAtFeet(11, (run) => {
      Object.assign(run.deer[0], { x: 60, y: 100 });
      Object.assign(run.deer[1], { x: 150, y: 44 });
      Object.assign(run.deer[2], { x: 100, y: 46 });
    });
    play(state, still, (run) => findSnack(run)?.phase === "beat", 12);
    const before = state.deer.map((deer) => ({ x: deer.x, y: deer.y }));
    // Right up to the last moment of the belch, nobody moves.
    play(
      state,
      still,
      (run) => (findSnack(run)?.phase === "belch" && findSnack(run)!.t > COOKIE_TIMING.belch - 0.05) ?? false,
      12,
    );
    expect(state.deer.map((deer) => ({ x: deer.x, y: deer.y }))).toEqual(before);
    play(state, still, (run) => run.eaten === 1, 12);

    const [near, far] = state.deer;
    expect(gapTo(near, state.santa)).toBeLessThan(TUNING.belchRadius);
    expect(gapTo(far, state.santa)).toBeGreaterThan(TUNING.belchRadius);
    expect(near.hurry).toBeGreaterThan(0);
    expect(far.hurry).toBe(0);
    for (let step = 0; step < SECOND; step++) stepRoundup(state);
    expect(gapTo(near, before[0])).toBeGreaterThan(20);
  });

  it("keeps coming while the run drags on, with never more than a few lying about", () => {
    const state = createRoundup({ seed: 9 });
    // Parked in a corner, where nothing lands.
    Object.assign(state.santa, { x: state.level.yard.left, y: state.level.yard.top });
    let most = 0;
    for (let step = 0; step < 90 * SECOND; step++) {
      stepRoundup(state);
      most = Math.max(most, state.cookies.length);
    }

    expect(most).toBe(TUNING.cookieMax);
    expect(state.eaten).toBe(0);
    expect(state.time).toBeCloseTo(90, 0);
  });

  it("can be thrown at his feet on demand in a playtest, but only during play", () => {
    const state = createRoundup({ seed: 13, cookie: "never" });
    throwCookie(state, true);
    expect(state.cookies).toHaveLength(1);
    play(state, still, (run) => run.eaten === 1, 12);
    expect(state.eaten).toBe(1);

    const won = createRoundup({ seed: 13, cookie: "never" });
    play(won, (run) => herd(run), isOver);
    throwCookie(won, true);
    expect(won.cookies).toHaveLength(0);
  });

  it("is stepped round by a careful herder, who still gets all three in", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const state = createRoundup({ seed });
      play(state, (run) => herd(run), isOver, 180);
      expect(state.mode, `seed ${seed}`).toBe("cleared");
    }
  });
});

/** A run with one deer of a kind out in the open, the rest out of the way, and Santa placed by the test. */
function withKind(kind: string, seed = 4) {
  const state = createRoundup({ seed, cookie: "never" });
  const [deer, ...others] = state.deer;
  Object.assign(deer, { kind, x: 80, y: 100, idle: 99, wanderX: 0, wanderY: 0 });
  others.forEach((other, index) =>
    Object.assign(other, { x: 14 + index * 14, y: 146, idle: 99, wanderX: 0, wanderY: 0 }),
  );
  Object.assign(state.santa, { x: 20, y: 44 });
  return { state, deer, others };
}

describe("Reindeer Roundup kinds", () => {
  it("picks a plain herd first, then names, coats and the red nose as the levels go by", () => {
    const pick = (seed: number, number: number) => makeLevel(seed, number).herd;
    const named = new Set(NAMED_KINDS.map(({ id }) => id));
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      expect(pick(seed, 1)).toEqual(["plain", "plain", "plain"]);
      expect(pick(seed, 2).filter((id) => named.has(id)).length).toBeGreaterThanOrEqual(1);
      expect(pick(seed, 3).some((id) => deerKind(id).coat !== "plain")).toBe(true);
      expect(pick(seed, 3)).not.toContain("gold");
      expect(pick(seed, 5)).toContain("red-nose");
      for (const number of [2, 3, 4, 5, 8, 12, 20]) {
        const herd = pick(seed, number);
        expect(herd).toHaveLength(herdSize(number));
        // No name twice, one red nose and one golden deer at most.
        const special = herd.filter((id) => id !== "plain" && deerKind(id).coat === "plain");
        expect(new Set(special).size).toBe(special.length);
        expect(herd.filter((id) => id === "gold").length).toBeLessThanOrEqual(1);
        for (const id of herd) seen.add(id);
      }
    }
    // Every kind turns up sooner or later.
    expect(seen).toEqual(new Set(DEER_KINDS.map(({ id }) => id)));
    expect(pickHerd(() => 0.99, 9, 5)).toEqual(Array(5).fill("plain"));
  });

  it("pays what a kind is worth when it is walked in, and says its name", () => {
    const state = createRoundup({ seed: 5, cookie: "never" });
    state.deer[0].kind = "dasher";
    state.deer[1].kind = "gold";
    play(state, (run) => herd(run), isOver, 180);

    const worth = deerKind("dasher").points + deerKind("gold").points + PLAIN_KIND.points;
    expect(state.score).toBe(worth + state.bonus);
    expect([...state.caught].sort()).toEqual(["dasher", "gold", "plain"]);
    expect(deerKind("gold").points).toBeGreaterThan(deerKind("dasher").points);
    expect(deerKind("dasher").points).toBeGreaterThan(PLAIN_KIND.points);
    expect(deerKind("no such deer")).toBe(PLAIN_KIND);
  });

  it("announces a named deer as it goes in, and not a plain one", () => {
    const { state, deer, others } = withKind("blitzen");
    Object.assign(deer, { x: GATE_MOUTH.x, y: GATE_MOUTH.y });
    play(state, still, (run) => countPenned(run) === 1, 4);
    expect(state.toasts.at(-1)?.text).toBe("BLITZEN +150");
    const toasts = state.toasts.length;
    Object.assign(others[0], { x: GATE_MOUTH.x, y: GATE_MOUTH.y });
    play(state, still, (run) => countPenned(run) === 2, 4);
    expect(state.toasts).toHaveLength(toasts);
  });

  it("gives each temper its own way with Santa and the bell", () => {
    /** How far a deer of a kind has moved a second after Santa turns up `gap` away, or rings from there. */
    const moved = (kind: string, gap: number, bell = false, seconds = 1) => {
      const { state, deer } = withKind(kind);
      Object.assign(state.santa, { x: 80 - gap, y: 100 });
      stepRoundup(state, { x: 0, y: 0, bell });
      for (let step = 0; step < seconds * SECOND; step++) stepRoundup(state);
      return gapTo(deer, { x: 80, y: 100 });
    };

    // A golden deer minds Santa from further off than a plain one; a stubborn one lets him closer.
    expect(moved("plain", 46)).toBeLessThan(1);
    expect(moved("gold", 46)).toBeGreaterThan(3);
    expect(moved("plain", 30)).toBeGreaterThan(2);
    expect(moved("donner", 30)).toBeLessThan(1);
    expect(fearRadius(withKind("gold").deer)).toBeGreaterThan(fearRadius(withKind("plain").deer));
    // The bell sends a swift deer further, and a stubborn one further still.
    expect(moved("dasher", 30, true)).toBeGreaterThan(moved("plain", 30, true) * 1.15);
    expect(moved("donner", 30, true)).toBeGreaterThan(moved("dasher", 30, true));
    // A frost deer is slow to get going, as if the whole yard were ice.
    expect(moved("frost", 14, false, 0.3)).toBeLessThan(moved("plain", 14, false, 0.3) * 0.5);
  });

  it("weaves a lively deer from side to side as it is walked, where a plain one goes straight", () => {
    const drift = (kind: string) => {
      const { state, deer } = withKind(kind);
      // To one side of the gate's lane, with room to run up the yard.
      Object.assign(deer, { x: 40, y: 124 });
      let widest = 0;
      for (let step = 0; step < 1.5 * SECOND; step++) {
        // Santa keeps station a few steps behind it, walking it straight up the yard.
        Object.assign(state.santa, { x: 40, y: deer.y + 16 });
        stepRoundup(state);
        widest = Math.max(widest, Math.abs(deer.x - 40));
      }
      return widest;
    };

    expect(drift("plain")).toBeLessThan(1);
    expect(drift("dancer")).toBeGreaterThan(4);
    expect(drift("candy")).toBeGreaterThan(drift("dancer"));
  });

  it("draws the herd to the red-nosed deer, and a fond deer to any company", () => {
    const closing = (kind: string, companion: string) => {
      const { state, deer, others } = withKind(kind);
      Object.assign(others[0], { kind: companion, x: 80 + 44, y: 100 });
      for (let step = 0; step < 3 * SECOND; step++) stepRoundup(state);
      return 44 - gapTo(deer, others[0]);
    };

    expect(closing("plain", "plain")).toBeLessThan(1);
    expect(closing("plain", "red-nose")).toBeGreaterThan(15);
    expect(closing("cupid", "plain")).toBeGreaterThan(15);
    // And they stop a body or so apart rather than pile up.
    expect(closing("cupid", "plain")).toBeLessThan(44 - TUNING.flockGap + 2);
  });

  it("sends a gingerbread deer after a cookie, which it eats before Santa can", () => {
    const { state, deer } = withKind("ginger");
    Object.assign(state.santa, { x: 40, y: 60 });
    throwCookie(state);
    play(state, still, (run) => run.cookies[0]?.phase === "rest", 5);
    const [cookie] = state.cookies;
    Object.assign(deer, { x: cookie.x + 30, y: cookie.y });

    const events = play(state, still, (run) => run.cookies.length === 0, 6);
    expect(state.cookies).toHaveLength(0);
    expect(names(events)).toContain("munch");
    expect(state.eaten).toBe(0);
    expect(state.hearts).toBe(3);
  });
});

/** A level-one run with one patch of ground laid across the middle of the yard. */
function withPatch(kind: "ice" | "drift", seed = 4) {
  const state = createRoundup({ seed, cookie: "never" });
  state.level.patches = [{ kind, x: 80, y: 100, rx: 30, ry: 16 }];
  state.deer.forEach((deer, index) =>
    Object.assign(deer, { x: 14 + index * 14, y: 146, idle: 99, wanderX: 0, wanderY: 0 }),
  );
  Object.assign(state.santa, { x: 80, y: 100 });
  return state;
}

describe("Reindeer Roundup ground and weather", () => {
  it("has a drift from the first yard, brings in ice in the third and wind in the sixth, and mixes them later", () => {
    const kinds = (seed: number, number: number) => new Set(makeLevel(seed, number).patches.map(({ kind }) => kind));
    for (let seed = 1; seed <= 20; seed++) {
      expect(kinds(seed, 1)).toEqual(new Set(["drift"]));
      expect(kinds(seed, 2)).toEqual(new Set(["drift"]));
      expect(kinds(seed, 3)).toEqual(new Set(["ice"]));
      expect(kinds(seed, 4)).toEqual(new Set(["ice"]));
      for (const number of [1, 2, 3, 4, 5]) expect(makeLevel(seed, number).wind).toBe(0);
      expect(Math.abs(makeLevel(seed, 6).wind)).toBe(1);
      for (const number of [2, 4, 7, 11, 16]) {
        const level = makeLevel(seed, number);
        for (const patch of level.patches) {
          // In open ground; or, the frozen edge of a pond, round its water.
          const rim = patch.kind === "ice" && isBlocked(level, patch.x, patch.y);
          expect(rim || inYard(level, patch.x, patch.y)).toBe(true);
          expect(surfaceAt(level, patch.x, patch.y)).toBe(patch.kind);
          // Never across a gate's mouth.
          for (const pen of level.pens) expect(surfaceAt(level, pen.x, gateMouth(pen).y)).toBe("snow");
        }
      }
    }
    const late = Array.from({ length: 30 }, (_, seed) => makeLevel(seed, 12));
    expect(late.some((level) => level.wind !== 0)).toBe(true);
    expect(late.some((level) => level.patches.some(({ kind }) => kind === "ice"))).toBe(true);
  });

  it("heaps its drifts up differently every time: a mound alone, or a few run together, small or big", () => {
    /** The drifts of a yard: mounds that touch are one drift. */
    const driftsOf = (seed: number, number: number) => {
      const mounds = makeLevel(seed, number).patches.filter(({ kind }) => kind === "drift");
      const drifts: (typeof mounds)[] = [];
      for (const mound of mounds) {
        const touching = drifts.find((drift) =>
          drift.some((other) => Math.abs(other.x - mound.x) < other.rx + mound.rx && Math.abs(other.y - mound.y) < 20),
        );
        if (touching != null) touching.push(mound);
        else drifts.push([mound]);
      }
      return drifts;
    };
    const drifts = Array.from({ length: 30 }, (_, seed) => driftsOf(seed, 2)).flat();
    const counts = new Set(drifts.map((drift) => drift.length));
    expect(counts.has(1)).toBe(true);
    expect(counts.has(2)).toBe(true);
    expect([...counts].some((count) => count >= 3)).toBe(true);
    // From a heap a deer could step over to a bank across a third of the screen.
    const widths = drifts.map((drift) => {
      const left = Math.min(...drift.map((mound) => mound.x - mound.rx));
      return Math.max(...drift.map((mound) => mound.x + mound.rx)) - left;
    });
    expect(Math.min(...widths)).toBeLessThan(26);
    expect(Math.max(...widths)).toBeGreaterThan(55);
    expect(new Set(drifts.map((drift) => drift.map(({ rx, ry }) => `${rx}x${ry}`).join())).size).toBeGreaterThan(
      drifts.length * 0.8,
    );
    // Every mound of one is wider than it is tall, and none is a speck.
    for (const mound of drifts.flat()) {
      expect(mound.rx).toBeGreaterThan(mound.ry);
      expect(mound.rx).toBeGreaterThanOrEqual(6);
      expect(mound.ry).toBeGreaterThanOrEqual(4);
    }
    // The first yard's is a big mound with two small ones run into it, the same for everyone.
    expect(driftsOf(1, 1)).toHaveLength(1);
    expect(driftsOf(1, 1)[0]).toHaveLength(3);
    expect(driftsOf(1, 1)).toEqual(driftsOf(9, 1));
  });

  it("freezes its ice differently every time, a puddle or a rink, and the edge of a pond with it", () => {
    /** The sheets of ice in a yard: panes that touch are one sheet. A pond's frozen edge is left out. */
    const sheetsOf = (seed: number, number: number) => {
      const level = makeLevel(seed, number);
      const panes = level.patches.filter(({ kind, x, y }) => kind === "ice" && !isBlocked(level, x, y));
      const sheets: (typeof panes)[] = [];
      for (const pane of panes) {
        const touching = sheets.find((sheet) =>
          sheet.some(
            (other) =>
              Math.abs(other.x - pane.x) < other.rx + pane.rx && Math.abs(other.y - pane.y) < other.ry + pane.ry,
          ),
        );
        if (touching != null) touching.push(pane);
        else sheets.push([pane]);
      }
      return sheets;
    };
    const sheets = Array.from({ length: 30 }, (_, seed) => sheetsOf(seed, 3)).flat();
    const counts = new Set(sheets.map((sheet) => sheet.length));
    expect(counts.has(1)).toBe(true);
    expect([...counts].some((count) => count >= 2)).toBe(true);
    const widths = sheets.map((sheet) => {
      const left = Math.min(...sheet.map((pane) => pane.x - pane.rx));
      return Math.max(...sheet.map((pane) => pane.x + pane.rx)) - left;
    });
    expect(Math.min(...widths)).toBeLessThan(30);
    expect(Math.max(...widths)).toBeGreaterThan(60);
    expect(new Set(sheets.map((sheet) => sheet.map(({ rx, ry }) => `${rx}x${ry}`).join())).size).toBeGreaterThan(
      sheets.length * 0.8,
    );
    for (const pane of sheets.flat()) {
      expect(pane.rx).toBeGreaterThanOrEqual(6);
      expect(pane.ry).toBeGreaterThanOrEqual(4);
    }

    // The fourth yard has ice and a pond, and the pond's edge is frozen: a ring of ice round the water.
    const rims = (level: ReturnType<typeof makeLevel>) =>
      level.patches.filter(({ kind, x, y }) => kind === "ice" && isBlocked(level, x, y));
    for (let seed = 1; seed <= 12; seed++) {
      const level = makeLevel(seed, 4);
      const [rim] = rims(level);
      expect(rims(level), `seed ${seed}`).toHaveLength(1);
      // Water in the middle of it, and ice to stand on all the way round.
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const edge = { x: rim.x + dx * (rim.rx - 3), y: rim.y + dy * (rim.ry - 3) };
        expect(surfaceAt(level, edge.x, edge.y), `seed ${seed}`).toBe("ice");
      }
    }
    // In later yards some water has a frozen edge and some has none.
    const wet = Array.from({ length: 60 }, (_, seed) => makeLevel(seed, 8)).filter((level) => level.water.length > 0);
    expect(wet.some((level) => rims(level).length === 1)).toBe(true);
    expect(wet.some((level) => rims(level).length === 0)).toBe(true);
  });

  it("lets nobody stop or turn on ice: Santa slides on when the pad is let go", () => {
    const slideAfter = (state: Roundup) => {
      for (let step = 0; step < SECOND; step++) stepRoundup(state, { x: 1, y: 0, bell: false });
      const x = state.santa.x;
      for (let step = 0; step < SECOND / 2; step++) stepRoundup(state);
      return state.santa.x - x;
    };
    // A stretch of the first yard with nothing standing in it: he stops dead, and nothing nudges him after.
    const onSnow = createRoundup({ seed: 4, cookie: "never" });
    Object.assign(onSnow.santa, { x: 30, y: 86 });
    expect(slideAfter(onSnow)).toBe(0);

    const onIce = withPatch("ice");
    Object.assign(onIce.santa, { x: 60, y: 100 });
    expect(slideAfter(onIce)).toBeGreaterThan(4);
    // And he is slow to get going on it.
    const start = withPatch("ice");
    for (let step = 0; step < SECOND / 2; step++) stepRoundup(start, { x: 1, y: 0, bell: false });
    expect(start.santa.x - 80).toBeLessThan((TUNING.santaSpeed / 2) * 0.6);
  });

  it("slides Santa off the ice and into a cookie he was steering round", () => {
    const state = withPatch("ice");
    Object.assign(state.santa, { x: 58, y: 100 });
    for (let step = 0; step < SECOND; step++) stepRoundup(state, { x: 1, y: 0, bell: false });
    throwCookie(state);
    const [cookie] = state.cookies;
    Object.assign(cookie, { phase: "rest", x: state.santa.x + TUNING.cookieLure + 6, y: 100, z: 0 });

    // The pad is let go well short of it. On snow that would be that.
    play(state, still, (run) => findSnack(run) != null, 2);
    expect(findSnack(state)).toBe(cookie);
  });

  it("halves the going in a drift, for Santa and for a deer he is walking", () => {
    const walked = (state: Roundup) => {
      Object.assign(state.santa, { x: 60, y: 100 });
      for (let step = 0; step < SECOND / 2; step++) stepRoundup(state, { x: 1, y: 0, bell: false });
      return state.santa.x - 60;
    };
    const snow = walked(createRoundup({ seed: 4, cookie: "never" }));
    const drift = walked(withPatch("drift"));
    expect(drift).toBeCloseTo(snow * TUNING.driftPace, 0);

    const pushed = (state: Roundup) => {
      const [deer] = state.deer;
      Object.assign(deer, { x: 80, y: 100 });
      Object.assign(state.santa, { x: 68, y: 100 });
      for (let step = 0; step < SECOND / 2; step++) stepRoundup(state);
      return deer.x - 80;
    };
    expect(pushed(withPatch("drift"))).toBeLessThan(pushed(createRoundup({ seed: 4, cookie: "never" })) * 0.7);
  });

  it("blows each gust from another quarter, so nothing piles up against one fence", () => {
    const state = createRoundup({ seed: 4, cookie: "never", level: 6 });
    Object.assign(state.level, { patches: [], props: [], water: [], bridges: [], ledges: [] });
    // One deer, dozing in a corner out of his way, so there is a level to play.
    state.deer.length = 1;
    Object.assign(state.deer[0], { x: 20, y: 60, idle: 9999, wanderX: 0, wanderY: 0 });
    const ways: { x: number; y: number }[] = [];
    for (let gust = 0; gust < 12; gust++) {
      play(state, still, (run) => run.wind.strength > 0, 12);
      const from = { x: state.level.width / 2, y: 130 };
      Object.assign(state.santa, from);
      const way = { x: state.wind.x, y: state.wind.y };
      ways.push(way);
      play(state, still, (run) => run.wind.blowing <= 0, 5);
      // He is carried the way it blows, and no other.
      const gone = { x: state.santa.x - from.x, y: state.santa.y - from.y };
      expect(Math.hypot(way.x, way.y)).toBeCloseTo(1, 10);
      expect(gone.x * way.x + gone.y * way.y).toBeGreaterThan(25);
      expect(Math.abs(gone.x * way.y - gone.y * way.x)).toBeLessThan(0.001);
    }
    // The first goes straight across, the way the level says.
    expect(ways[0]).toEqual({ x: state.level.wind, y: 0 });
    // After it they come both ways across, some slanting up the yard and some down it.
    expect(ways.some(({ x }) => x > 0) && ways.some(({ x }) => x < 0)).toBe(true);
    expect(ways.some(({ y }) => y > 0) && ways.some(({ y }) => y < 0)).toBe(true);
    // More often than not a gust comes from the other side to the one before.
    const turns = ways.filter((way, index) => index > 0 && Math.sign(way.x) !== Math.sign(ways[index - 1].x));
    expect(turns.length).toBeGreaterThan((ways.length - 1) / 2);
  });

  it("gusts across the yard after a warning, pushing Santa, the deer and the cookies, then dies away", () => {
    const state = createRoundup({ seed: 4, cookie: "never", level: 6 });
    const { wind } = state.level;
    expect(Math.abs(wind)).toBe(1);
    state.level.patches = [];
    state.level.props = [];
    Object.assign(state.santa, { x: 80, y: 100 });
    const [deer] = state.deer;
    state.deer.forEach((other, index) =>
      Object.assign(other, { x: 80, y: 130 + index * 14, kind: "plain", idle: 99, wanderX: 0, wanderY: 0 }),
    );
    throwCookie(state);
    const [cookie] = state.cookies;
    Object.assign(cookie, { phase: "rest", x: 80, y: 60, z: 0 });

    // Still air first, and a warning before the first gust.
    const events = play(state, still, (run) => run.wind.strength > 0, 10);
    expect(names(events)).toContain("gust");
    const warned = events.find(({ event }) => event === "gust")!.step;
    expect((events.length > 0 ? state.tick - 1 - warned : 0) / SECOND).toBeCloseTo(TUNING.gustWarning, 1);
    expect(state.santa.x).toBeCloseTo(80, 1);
    expect(cookie.x).toBeCloseTo(80, 1);

    play(state, still, (run) => run.wind.blowing <= 0, 5);
    expect(state.wind.strength).toBe(0);
    // Everything has gone the wind's way: Santa furthest, then the deer, then the cookie.
    const blown = (x: number) => (x - 80) * wind;
    expect(blown(state.santa.x)).toBeGreaterThan(25);
    expect(blown(deer.x)).toBeGreaterThan(15);
    expect(blown(cookie.x)).toBeGreaterThan(10);
    expect(blown(state.santa.x)).toBeGreaterThan(blown(deer.x));
    expect(blown(deer.x)).toBeGreaterThan(blown(cookie.x));

    // Then a lull, in which nothing is pushed.
    const x = state.santa.x;
    for (let step = 0; step < 2 * SECOND; step++) stepRoundup(state);
    expect(state.santa.x).toBe(x);
  });
});

/** A ledge across the middle of the first yard: sixty wide, with its rock face below it. */
const LEDGE = { left: 50, right: 110, top: 92, bottom: 106 };

/** A level-one run with a ledge or a stream laid across the yard, and the herd out of the way below it. */
function withWall(kind: "ledge" | "ramp" | "stream", seed = 4) {
  const state = createRoundup({ seed, cookie: "never" });
  const { level } = state;
  if (kind === "stream") {
    level.water = [{ left: 0, right: 110, top: 96, bottom: 105 }];
    level.bridges = [{ left: 60, right: 76, top: 93, bottom: 108 }];
  } else {
    // With `ramp`, steps up the middle of its face.
    const ramps: Ledge["ramps"] =
      kind === "ramp" ? [{ side: "south", left: 73, right: 87, top: LEDGE.bottom - 2, bottom: LEDGE.bottom + 8 }] : [];
    level.ledges = [{ parts: [{ ...LEDGE }], ramps }];
  }
  level.props = [];
  level.patches = [];
  state.deer.forEach((deer, index) =>
    Object.assign(deer, { x: 14 + index * 14, y: 146, idle: 99, wanderX: 0, wanderY: 0 }),
  );
  return state;
}

/** Everywhere Santa could walk to from where he starts: by the ground, and up any ramp. */
function santaReach(level: Level) {
  const key = (x: number, y: number) => `${x},${y}`;
  const from = { x: Math.round(level.santa.x / 2) * 2, y: Math.round(level.santa.y / 2) * 2 };
  const seen = new Set([key(from.x, from.y)]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    for (const [dx, dy] of [
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2],
    ]) {
      const next = { x: at.x + dx, y: at.y + dy };
      if (seen.has(key(next.x, next.y)) || !inYard(level, next.x, next.y)) continue;
      if (!sameLevel(level, at.x, at.y, next.x, next.y)) continue;
      seen.add(key(next.x, next.y));
      queue.push(next);
    }
  }
  return (spot: { x: number; y: number }) => seen.has(key(Math.round(spot.x / 2) * 2, Math.round(spot.y / 2) * 2));
}

describe("Reindeer Roundup ledges and streams", () => {
  it(
    "raises ledges from the second yard and lays a stream with a bridge in the fourth, and leaves a way to a gate",
    () => {
      const shapes = new Set<string>();
      const ways = new Set<string>();
      for (let seed = 1; seed <= 30; seed++) {
        expect(makeLevel(seed, 1)).toMatchObject({ ledges: [], water: [] });
        for (const number of [2, 3, 5]) {
          const level = makeLevel(seed, number);
          const where = `seed ${seed} level ${number}`;
          expect(level.ledges.length, where).toBeGreaterThanOrEqual(1);
          expect(level.water).toHaveLength(0);
          const reach = seed <= 10 ? santaReach(level) : undefined;
          for (const ledge of level.ledges) {
            // One box of raised ground, or a few run together, with or without a way up.
            shapes.add(`${ledge.parts.length} ${ledge.ramps.length > 0 ? "ramped" : "bare"}`);
            for (const ramp of ledge.ramps) ways.add(ramp.side);
            const [main] = ledge.parts;
            const middle = { x: (main.left + main.right) / 2, y: (main.top + main.bottom) / 2 };
            expect(ledgeAt(level, middle.x, middle.y), where).toBe(ledge);
            // Every box of it touches the big one, so it is one piece of ground.
            for (const part of ledge.parts.slice(1)) {
              expect(part.left <= main.right && part.right >= main.left, where).toBe(true);
              expect(part.top <= main.bottom && part.bottom >= main.top, where).toBe(true);
            }
            // Nobody stands on its rock face, nor hard up against its sides or its back.
            for (const part of ledge.parts) {
              for (const x of [part.left + 2, part.right - 2]) {
                const below = { x, y: part.bottom + LEDGE_FACE / 2 };
                if (!onLedge(level, below.x, below.y) && ledge.ramps.every((ramp) => x < ramp.left || x > ramp.right))
                  expect(isBlocked(level, below.x, below.y), where).toBe(true);
              }
            }
            // Santa can walk up onto one with a ramp, and not onto one without.
            if (reach != null) expect(reach(middle), where).toBe(ledge.ramps.length > 0);
            if (ledge.ramps.length > 0) continue;
            // A ledge with no way up is small: from anywhere on it, the bell carries to ground beside it.
            for (const part of ledge.parts) {
              for (let y = part.top; y <= part.bottom; y += 4) {
                for (let x = part.left; x <= part.right; x += 4) {
                  let near = Infinity;
                  for (let turn = 0; turn < 16 && near > 8; turn++) {
                    for (let far = 8; far < near; far += 2) {
                      const spot = {
                        x: x + Math.cos((turn * Math.PI) / 8) * far,
                        y: y + Math.sin((turn * Math.PI) / 8) * far,
                      };
                      if (inYard(level, spot.x, spot.y) && !onLedge(level, spot.x, spot.y)) near = far;
                    }
                  }
                  expect(near, `${where} at ${x},${y}`).toBeLessThan(TUNING.bellRadius - 8);
                }
              }
            }
          }
          // The first ledge in a yard always has a ramp, and no more than half the herd is up on ledges.
          expect(level.ledges[0].ramps.length, where).toBeGreaterThanOrEqual(1);
          const perched = level.starts.filter((spot) => onLedge(level, spot.x, spot.y));
          expect(perched.length, where).toBeLessThanOrEqual(level.starts.length / 2);
          // The second yard is where a run meets them: the ramp is in the face, and one deer is up there.
          if (number === 2) {
            expect(level.ledges[0].ramps[0].side, where).toBe("south");
            expect(perched, where).toHaveLength(1);
          }
          // Nothing else stands on one: the trees and the snowman are on the ground, and so is Santa.
          for (const spot of [...level.props, level.santa]) expect(onLedge(level, spot.x, spot.y), where).toBe(false);
        }
        for (const number of [4, 6]) {
          const level = makeLevel(seed, number);
          expect(level.ledges).toHaveLength(0);
          expect(level.water.length).toBeGreaterThanOrEqual(1);
          expect(level.bridges.length).toBeGreaterThanOrEqual(1);
        }

        for (const number of [2, 3, 4, 5, 6, 7, 9, 12, 15, 20]) {
          const level = makeLevel(seed, number);
          const where = `seed ${seed} level ${number}`;
          // Every deer, every tree, and Santa start on dry ground, and can get to the gate from there.
          for (const spot of [...level.starts, ...level.props, level.santa]) {
            expect(inYard(level, spot.x, spot.y), where).toBe(true);
            expect(wayLength(level, spot), where).toBeLessThan(Infinity);
          }
          // So can anything, from anywhere it can stand: no corner of a yard is walled off.
          for (let y = level.yard.top + 2; y < level.yard.bottom; y += 6) {
            for (let x = level.yard.left + 2; x < level.yard.right; x += 6) {
              if (inYard(level, x, y))
                expect(wayLength(level, { x, y }), `${where} at ${x},${y}`).toBeLessThan(Infinity);
            }
          }
          // Every gate's lane is clear, and each bridge lies right across the stream.
          for (const pen of level.pens) {
            for (let y = level.yard.top; y < 86; y += 4) expect(isBlocked(level, pen.x, y), where).toBe(false);
          }
          for (const bridge of level.bridges) {
            // The water under a bridge: it lies right across all of it, inside the yard.
            const under = level.water.filter((slice) => slice.right > bridge.left && slice.left < bridge.right);
            expect(under.length, where).toBeGreaterThanOrEqual(1);
            for (const slice of under) {
              expect(bridge.top).toBeLessThan(slice.top);
              expect(bridge.bottom).toBeGreaterThan(slice.bottom);
            }
            expect(bridge.left).toBeGreaterThan(level.yard.left);
            expect(bridge.right).toBeLessThan(level.yard.right);
            const middle = (bridge.left + bridge.right) / 2;
            const stream = under[Math.floor(under.length / 2)];
            expect(isBlocked(level, middle, (stream.top + stream.bottom) / 2), where).toBe(false);
            // And there is water either side of it: a bridge goes over the stream, not off the end of it.
            for (const x of [bridge.left - 4, bridge.right + 4]) {
              const beside = level.water.find((slice) => x >= slice.left && x <= slice.right);
              expect(beside, where).toBeDefined();
              expect(isBlocked(level, x, (beside!.top + beside!.bottom) / 2), where).toBe(true);
            }
          }
        }
      }
      // No two alike: one box, two or three, with a ramp or without, and the ramp in the face or at either side.
      expect([...shapes].sort()).toEqual(["1 bare", "1 ramped", "2 bare", "2 ramped", "3 bare", "3 ramped"]);
      expect([...ways].sort()).toEqual(["east", "south", "west"]);
    },
    LONG,
  );

  it("never stops a stream short in open snow: it runs through the yard, or out under the bottom, or into a pond", () => {
    /** How a stream runs, from where its water is. */
    const shapeOf = (level: ReturnType<typeof makeLevel>) => {
      const { water, yard } = level;
      const deepest = Math.max(...water.map((slice) => slice.bottom - slice.top));
      const atLeft = water[0].left <= yard.left;
      const atRight = water.at(-1)!.right >= yard.right;
      if (atLeft && atRight) {
        const middles = water.map((slice) => (slice.top + slice.bottom) / 2);
        const ends = Math.abs(middles[0] - middles.at(-1)!);
        const sag = Math.max(...middles.map((middle) => Math.abs(middle - middles[0])));
        return water.length === 1 ? "straight" : ends > 12 ? "slant" : sag > 6 ? "bow" : "straight";
      }
      // One side only: the other end of it is under the bottom fence, or a pond.
      expect(atLeft || atRight).toBe(true);
      if (Math.max(...water.map((slice) => slice.bottom)) >= yard.bottom) return "bend";
      expect(deepest).toBeGreaterThanOrEqual(20);
      return "pond";
    };
    const shapes = new Map<string, number[]>();
    for (let seed = 1; seed <= 60; seed++) {
      for (const number of [4, 6]) {
        const level = makeLevel(seed, number);
        const { water } = level;
        // One body of water, left to right: each column of it meets the next.
        for (let index = 1; index < water.length; index++) {
          expect(water[index].left).toBe(water[index - 1].right);
          expect(water[index].top).toBeLessThan(water[index - 1].bottom);
          expect(water[index].bottom).toBeGreaterThan(water[index - 1].top);
        }
        // It keeps clear of the lane under every gate.
        for (const slice of water) expect(slice.top).toBeGreaterThan(88);
        const shape = shapeOf(level);
        // The first stream a run meets ends in a pond, so there is a way round it as well as over it.
        if (number === 4) expect(shape, `seed ${seed}`).toBe("pond");
        else shapes.set(shape, [...(shapes.get(shape) ?? []), level.bridges.length]);
        // A pond or a bend has one bridge; a stream that cuts the yard in two has more.
        if (shape === "pond") expect(level.bridges).toHaveLength(1);
        else if (shape !== "bend") expect(level.bridges.length, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      }
    }
    expect([...shapes.keys()].sort()).toEqual(["bend", "bow", "pond", "slant", "straight"]);
  });

  it("stops Santa at a ledge on every side of it, and lets him walk round the end of it", () => {
    const state = withWall("ledge");
    const walk = (from: { x: number; y: number }, x: number, y: number, seconds = 2) => {
      Object.assign(state.santa, from, { vx: 0, vy: 0 });
      for (let step = 0; step < seconds * SECOND; step++) stepRoundup(state, { x, y, bell: false });
      expect(onLedge(state.level, state.santa.x, state.santa.y)).toBe(false);
      return state.santa;
    };
    // From behind it, from below its face, and from either side: he is brought up short each time.
    expect(walk({ x: 80, y: 70 }, 0, 1).y).toBeLessThan(LEDGE.top);
    expect(walk({ x: 80, y: 130 }, 0, -1).y).toBeGreaterThan(LEDGE.bottom + LEDGE_FACE);
    expect(walk({ x: 30, y: 100 }, 1, 0).x).toBeLessThan(LEDGE.left);
    expect(walk({ x: 130, y: 100 }, -1, 0).x).toBeGreaterThan(LEDGE.right);

    // Along the back of it to the end, and down past it.
    walk({ x: 80, y: 70 }, 0, 1);
    for (let step = 0; step < 3 * SECOND; step++) stepRoundup(state, { x: 1, y: 1, bell: false });
    expect(state.santa.x).toBeGreaterThan(LEDGE.right + 2);
    expect(state.santa.y).toBeGreaterThan(LEDGE.bottom + LEDGE_FACE);
  });

  it("lets Santa up a ledge by its ramp, and down again the same way, and no other", () => {
    const state = withWall("ramp");
    // Straight up the steps in the middle of its face.
    Object.assign(state.santa, { x: 80, y: 130 });
    for (let step = 0; step < 2 * SECOND; step++) stepRoundup(state, { x: 0, y: -1, bell: false });
    expect(onLedge(state.level, state.santa.x, state.santa.y)).toBe(true);
    // Up there he can walk about, and every edge stops him: he does not jump.
    for (const [x, y] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0.6, 1],
    ]) {
      for (let step = 0; step < 3 * SECOND; step++) stepRoundup(state, { x, y, bell: false });
      expect(onLedge(state.level, state.santa.x, state.santa.y)).toBe(true);
    }
    // Back to the top of the steps, and down them.
    for (let step = 0; step < 3 * SECOND; step++)
      stepRoundup(state, { ...toward(state.santa, { x: 80, y: 104 }), bell: false });
    for (let step = 0; step < 2 * SECOND; step++) stepRoundup(state, { x: 0, y: 1, bell: false });
    expect(onLedge(state.level, state.santa.x, state.santa.y)).toBe(false);
    expect(state.santa.y).toBeGreaterThan(LEDGE.bottom + LEDGE_FACE);
  });

  it("has a deer leap off a ledge when Santa walks it to the edge, and land past the foot of it", () => {
    for (const [from, pad, landed] of [
      // Walked at the face from behind, at the back from the front, and at each side from the other.
      [{ x: 80, y: 94 }, { x: 0, y: 1 }, (deer: { x: number; y: number }) => deer.y > LEDGE.bottom + LEDGE_FACE],
      [{ x: 80, y: 104 }, { x: 0, y: -1 }, (deer: { x: number; y: number }) => deer.y < LEDGE.top],
      [{ x: 58, y: 99 }, { x: 1, y: 0 }, (deer: { x: number; y: number }) => deer.x > LEDGE.right],
      [{ x: 102, y: 99 }, { x: -1, y: 0 }, (deer: { x: number; y: number }) => deer.x < LEDGE.left],
    ] as const) {
      const state = withWall("ledge");
      const [deer] = state.deer;
      Object.assign(deer, { x: 80, y: 99 });
      Object.assign(state.santa, from);
      const events = play(
        state,
        () => ({ ...pad, bell: false }),
        () => deer.leap == null && !onLedge(state.level, deer.x, deer.y),
        4,
      );
      // Up, over, and down: it is in the air for a moment, and comes down on ground it can stand on.
      expect(names(events)).toEqual(expect.arrayContaining(["leap", "alight"]));
      const up = events.find(({ event }) => event === "leap")!.step;
      const down = events.find(({ event }) => event === "alight")!.step;
      expect((down - up) / SECOND).toBeCloseTo(LEAP_SECONDS, 1);
      expect(landed(deer)).toBe(true);
      expect(inYard(state.level, deer.x, deer.y)).toBe(true);
      // Santa is still up there: he has no way down but a ramp, and this ledge has none.
      expect(onLedge(state.level, state.santa.x, state.santa.y)).toBe(true);
    }
  });

  it("keeps a deer that is only grazing up on its ledge, and one on the ground off it", () => {
    const state = withWall("ledge");
    const [up, down] = state.deer;
    Object.assign(up, { x: 80, y: 99, kind: "plain", idle: 0 });
    Object.assign(down, { x: 80, y: 122, kind: "plain", idle: 0 });
    Object.assign(state.santa, { x: 150, y: 50 });
    for (let step = 0; step < 60 * SECOND; step++) {
      stepRoundup(state);
      expect(onLedge(state.level, up.x, up.y)).toBe(true);
      expect(onLedge(state.level, down.x, down.y)).toBe(false);
    }
    expect(up.leap).toBeUndefined();
  });

  it("brings a deer down off a ledge with no ramp when the bell is rung from the ground beside it", () => {
    const state = withWall("ledge");
    const [deer] = state.deer;
    Object.assign(deer, { x: 80, y: 99, kind: "plain" });
    // Santa below the face: too far off to press it, near enough for the bell.
    Object.assign(state.santa, { x: 80, y: 99 + TUNING.fearRadius + 4 });
    for (let step = 0; step < 3 * SECOND; step++) stepRoundup(state);
    expect(onLedge(state.level, deer.x, deer.y)).toBe(true);
    stepRoundup(state, { x: 0, y: 0, bell: true });
    const events = play(state, still, () => deer.leap == null && !onLedge(state.level, deer.x, deer.y), 3);
    expect(names(events)).toContain("leap");
    // Away from him: off the back of it, and over his head is not the way it went.
    expect(deer.y).toBeLessThan(LEDGE.top);
    expect(state.hearts).toBe(TUNING.hearts);
  });

  it("says to ring the bell when Santa walks into a ledge that has a deer on it and no way up", () => {
    const state = withWall("ledge");
    Object.assign(state.deer[0], { x: 80, y: 99 });
    Object.assign(state.santa, { x: 80, y: 126 });
    state.toasts = [];
    for (let step = 0; step < SECOND; step++) stepRoundup(state, { x: 0, y: -1, bell: false });
    expect(state.toasts.map((toast) => toast.text)).toEqual(["NO WAY UP? RING THE BELL"]);
    expect(textWidth("NO WAY UP? RING THE BELL")).toBeLessThan(SCREEN_WIDTH - 8);
    // Not where there is a ramp to take.
    const ramped = withWall("ramp");
    Object.assign(ramped.deer[0], { x: 60, y: 99 });
    Object.assign(ramped.santa, { x: 60, y: 126 });
    ramped.toasts = [];
    for (let step = 0; step < SECOND; step++) stepRoundup(ramped, { x: 0, y: -1, bell: false });
    expect(ramped.toasts).toEqual([]);
  });

  it("brings a deer off or onto a ledge to reach a carrot", () => {
    const state = withWall("ledge");
    const [up, down] = state.deer;
    Object.assign(up, { x: 80, y: 102, kind: "plain" });
    Object.assign(state.santa, { x: 150, y: 150 });
    state.baits.push({ x: 80, y: 124, left: 30 });
    play(state, still, () => up.eating, 6);
    expect(up.eating).toBe(true);
    expect(onLedge(state.level, up.x, up.y)).toBe(false);

    state.baits = [{ x: 80, y: 99, left: 30 }];
    Object.assign(down, { x: 80, y: 126, kind: "plain" });
    const events = play(state, still, () => down.eating, 6);
    expect(names(events)).toEqual(expect.arrayContaining(["leap", "alight"]));
    expect(down.eating).toBe(true);
    expect(onLedge(state.level, down.x, down.y)).toBe(true);
  });

  it("stops Santa at the stream's bank, and carries him over by the bridge", () => {
    const wade = withWall("stream");
    Object.assign(wade.santa, { x: 30, y: 80 });
    for (let step = 0; step < 2 * SECOND; step++) stepRoundup(wade, { x: 0, y: 1, bell: false });
    expect(wade.santa.y).toBeLessThan(96);

    const cross = withWall("stream");
    Object.assign(cross.santa, { x: 68, y: 80 });
    for (let step = 0; step < 2 * SECOND; step++) stepRoundup(cross, { x: 0, y: 1, bell: false });
    expect(cross.santa.y).toBeGreaterThan(110);
    // And no stepping off the side of it into the water.
    Object.assign(cross.santa, { x: 68, y: 100 });
    for (let step = 0; step < SECOND; step++) stepRoundup(cross, { x: 1, y: 0, bell: false });
    expect(cross.santa.x).toBeLessThanOrEqual(74);
  });

  it.each([30, 68])("draws deer over a bridge for a fallen carrot but stops the lure across water (x=%s)", (x) => {
    const state = withWall("stream");
    Object.assign(state.santa, { x, y: 85 });
    throwPickup(state, "carrot", true);
    const [carrot] = state.pickups;
    Object.assign(state.santa, { x: 150, y: 50 });
    const [deer] = state.deer;
    Object.assign(deer, { x, y: 126, kind: "plain" });

    play(state, still, () => deer.eating, 5);
    if (x === 68) {
      expect(deer.y).toBeLessThan(105);
      expect(deer.eating).toBe(true);
    } else {
      expect(deer.y).toBe(126);
      expect(deer.eating).toBe(false);
    }
    expect(carrot.phase).toBe("rest");
  });

  it("lets a deer follow the wall at a glancing angle or leap up when dashed straight toward it", () => {
    const state = withWall("ledge");
    const [deer] = state.deer;
    Object.assign(deer, { x: 65, y: 89.9, kind: "plain" });
    Object.assign(state.santa, { x: 51, y: 83 });
    const along = play(state, still, () => deer.x > 77, 1);
    expect(deer.x).toBeGreaterThan(77);
    expect(deer.y).toBeLessThan(LEDGE.top);
    expect(names(along)).not.toContain("leap");

    Object.assign(deer, { x: 80, y: 80, vx: 0, vy: 0, hurry: TUNING.hurrySeconds, hurryX: 0, hurryY: 1 });
    const up = play(state, still, () => deer.leap == null && onLedge(state.level, deer.x, deer.y), 2);
    expect(names(up)).toEqual(expect.arrayContaining(["leap", "alight"]));
    expect(onLedge(state.level, deer.x, deer.y)).toBe(true);
  });

  it(
    "crosses ledges by ramp or leap, and keeps everyone on solid ground when they are standing",
    () => {
      for (let seed = 1; seed <= 6; seed++) {
        for (const number of [2, 3, 5, 9]) {
          const state = createRoundup({ seed, level: number, hearts: 99 });
          if (state.level.ledges.length === 0) continue;
          const input = probeInputs(seed * 31 + number);
          const where = `seed ${seed} level ${number}`;
          const above = state.deer.map((deer) => ledgeAt(state.level, deer.x, deer.y));
          const leaping = new Set<Deer>();
          for (let step = 0; step < 60 * SECOND && state.mode === "play"; step++) {
            stepRoundup(state, input());
            const { santa, level } = state;
            // Santa: never against a ledge's foot, and only ever up one that has a ramp.
            expect(isBlocked(level, santa.x, santa.y), where).toBe(false);
            expect(ledgeAt(level, santa.x, santa.y)?.ramps.length ?? 1, where).toBeGreaterThan(0);
            state.deer.forEach((deer, index) => {
              const now = ledgeAt(level, deer.x, deer.y);
              if (deer.mode !== "free") {
                above[index] = undefined;
                return;
              }
              if (deer.leap != null) {
                const { fromX, fromY, toX, toY } = deer.leap;
                expect(inYard(level, toX, toY), where).toBe(true);
                expect(onLedge(level, fromX, fromY), where).not.toBe(onLedge(level, toX, toY));
                leaping.add(deer);
                return;
              }
              const landed = leaping.delete(deer);
              expect(isBlocked(level, deer.x, deer.y), where).toBe(false);
              // A deer that walked onto a ledge used its ramp.
              if (!landed && above[index] == null && now != null) {
                const byRamp = now.ramps.some(
                  (ramp) =>
                    deer.x > ramp.left - 3 &&
                    deer.x < ramp.right + 3 &&
                    deer.y > ramp.top - 3 &&
                    deer.y < ramp.bottom + 3,
                );
                expect(byRamp, `${where} deer at ${deer.x.toFixed(1)},${deer.y.toFixed(1)}`).toBe(true);
              }
              above[index] = now;
            });
          }
        }
      }
    },
    LONG,
  );

  it("never throws a cookie, a carrot or a glass of milk into the water or up onto a ledge", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const state = createRoundup({ seed, cookie: "never", level: 7 + (seed % 6) });
      Object.assign(state.santa, { x: 20, y: 50 });
      for (let throws = 0; throws < 8; throws++) {
        throwCookie(state);
        throwPickup(state, throws % 2 === 0 ? "carrot" : "milk");
        play(state, still, (run) => [...run.cookies, ...run.pickups].every(({ phase }) => phase === "rest"), 5);
        for (const thing of [...state.cookies, ...state.pickups]) {
          expect(inYard(state.level, thing.x, thing.y), `seed ${seed}`).toBe(true);
          expect(onLedge(state.level, thing.x, thing.y), `seed ${seed}`).toBe(false);
        }
        state.cookies = [];
        state.pickups = [];
      }
    }
  });

  it("rejects a landing on a ledge's rock face even when the snow around it is clear", () => {
    const state = createRoundup({ seed: 101, level: 10, cookie: "never" });
    throwPickup(state, "carrot");
    const [carrot] = state.pickups;
    play(state, still, () => carrot.phase === "rest", 5);
    expect(carrot.phase).toBe("rest");
    expect(inYard(state.level, carrot.x, carrot.y)).toBe(true);
    expect(onLedge(state.level, carrot.x, carrot.y)).toBe(false);
  });

  it("leaves a cookie alone when it lies across the stream from Santa", () => {
    const state = withWall("stream");
    Object.assign(state.santa, { x: 30, y: 94 });
    throwCookie(state);
    Object.assign(state.cookies[0], { phase: "rest", x: 30, y: 107, z: 0 });
    for (let step = 0; step < SECOND; step++) stepRoundup(state);
    expect(findSnack(state)).toBeUndefined();
    expect(state.eaten).toBe(0);
  });

  it("finds the autopilot a way to the gate round a ledge, off the top of one, and over a bridge", () => {
    const ledge = withWall("ledge");
    const below = { x: 80, y: 124 };
    const first = wayToGate(ledge.level, below)!;
    // Not straight up through it: out toward one end.
    expect(isClearLine(ledge.level, below, first)).toBe(true);
    expect(Math.abs(first.x - 80)).toBeGreaterThan(20);
    expect(wayLength(ledge.level, below)).toBeGreaterThan(gapTo(below, GATE_MOUTH) + 20);
    // A straight line over the top of it is no way at all, though every spot along it can be stood on or near.
    expect(isClearLine(ledge.level, { x: 80, y: 80 }, { x: 80, y: 100 })).toBe(false);
    // From up on it a deer has a short way: off the back, and straight on to the gate.
    const top = { x: 80, y: 99 };
    expect(wayLength(ledge.level, top)).toBeLessThan(wayLength(ledge.level, below) - 20);

    const stream = withWall("stream");
    // From below the stream near its head, the bridge is the short way; the end of the stream is the long one.
    const viaBridge = wayLength(stream.level, { x: 40, y: 120 });
    stream.level.bridges = [];
    expect(wayLength(stream.level, { x: 40, y: 120 })).toBeGreaterThan(viaBridge + 30);
    expect(wayLength(stream.level, { x: 40, y: 120 })).toBeLessThan(Infinity);
  });
});

/** A level-one run with one deer set dashing at the snowman from the left, and Santa well out of the way. */
function dashAtSnowman(seed = 4) {
  const state = createRoundup({ seed, cookie: "never" });
  const snowman = state.level.props.find((prop) => prop.kind === "snowman")!;
  const [deer, ...others] = state.deer;
  Object.assign(deer, { x: snowman.x - 40, y: snowman.y, hurry: 0.9, hurryX: 1, hurryY: 0, idle: 99 });
  others.forEach((other, index) =>
    Object.assign(other, { x: 20 + index * 16, y: 144, idle: 99, wanderX: 0, wanderY: 0 }),
  );
  Object.assign(state.santa, { x: 20, y: 60 });
  return { state, snowman, deer, others };
}

describe("Reindeer Roundup snowman", () => {
  it("is knocked over by a dashing deer, which sees stars, and leaves its hat on the snow", () => {
    const { state, snowman, deer } = dashAtSnowman();
    const events = play(state, still, (run) => run.bowled > 0, 2);

    expect(names(events)).toContain("crash");
    expect(state.level.props.some((prop) => prop.kind === "snowman")).toBe(false);
    expect(state.heaps).toEqual([{ x: snowman.x, y: snowman.y }]);
    expect(state.pickups).toMatchObject([{ kind: "hat", phase: "rest", x: snowman.x, y: snowman.y }]);
    expect(state.score).toBe(SCORING.snowman);
    expect(state.toasts.at(-2)?.text).toBe(`SNOWMAN DOWN! +${SCORING.snowman}`);
    expect(state.toasts.at(-1)).toMatchObject({ text: "BOWLED OVER", feat: true });

    // The deer stands where it stopped until its head clears.
    expect(deer.dazed).toBeGreaterThan(1);
    const stopped = { x: deer.x, y: deer.y };
    for (let step = 0; step < SECOND; step++) stepRoundup(state);
    expect(gapTo(deer, stopped)).toBeLessThan(0.5);
    for (let step = 0; step < SECOND; step++) stepRoundup(state);
    expect(deer.dazed).toBeLessThanOrEqual(0);
  });

  it("stands up to a deer that is only being walked past it", () => {
    const { state, snowman, deer } = dashAtSnowman();
    Object.assign(deer, { hurry: 0, x: snowman.x - 30 });
    for (let step = 0; step < 1.2 * SECOND; step++) {
      // Santa walks it straight at the snowman: it goes round.
      Object.assign(state.santa, { x: deer.x - 16, y: deer.y });
      stepRoundup(state);
    }
    expect(state.bowled).toBe(0);
    expect(state.level.props).toContain(snowman);
    // Up against it, and no nearer than a body can get.
    expect(deer.x).toBeGreaterThan(snowman.x - 20);
    expect(gapTo(deer, snowman)).toBeGreaterThanOrEqual(snowman.radius + 3.9);
  });

  it("puts the hat on Santa, and the herd walks after him instead of away", () => {
    const { state, others } = dashAtSnowman();
    play(state, still, (run) => run.bowled > 0, 2);
    const [hat] = state.pickups;
    Object.assign(state.santa, { x: hat.x - 4, y: hat.y + 3 });
    const events = play(state, still, (run) => run.hat > 0, 1);
    expect(names(events)).toContain("hat");
    expect(state.pickups).toHaveLength(0);
    expect(state.hat).toBeCloseTo(TUNING.hatSeconds, 0);

    // A deer he would have sent running comes to him, and stops a step or two short.
    const [follower] = others;
    Object.assign(state.santa, { x: 60, y: 110 });
    Object.assign(follower, { x: 60, y: 140 });
    for (let step = 0; step < 1.5 * SECOND; step++) stepRoundup(state);
    expect(gapTo(follower, state.santa)).toBeLessThan(TUNING.hatGap + 6);
    expect(gapTo(follower, state.santa)).toBeGreaterThan(TUNING.hatGap - 4);
  });

  it("lets Santa lead the herd in at the gate under the hat, until its time runs out", () => {
    const { state, others } = dashAtSnowman();
    play(state, still, (run) => run.bowled > 0, 2);
    Object.assign(state.santa, { x: state.pickups[0].x, y: state.pickups[0].y + 2 });
    play(state, still, (run) => run.hat > 0, 1);
    // The rest of the herd is near enough to see him in it.
    others.forEach((other, index) => Object.assign(other, { x: 96 + index * 20, y: 118 }));

    const toGate = (run: Roundup) => {
      const gap = gapTo(run.santa, { x: GATE_MOUTH.x, y: 44 });
      return gap > 1
        ? { x: (GATE_MOUTH.x - run.santa.x) / gap, y: (44 - run.santa.y) / gap, bell: false }
        : { x: 0, y: 0, bell: false };
    };
    play(state, toGate, isOver, TUNING.hatSeconds);
    expect(state.mode).toBe("cleared");
    expect(state.bells).toBe(0);

    // The next yard has a snowman of its own, and no hat.
    play(
      state,
      (run) => ({ x: 0, y: 0, bell: run.ended > CARD_SECONDS }),
      (run) => run.mode === "play",
      3,
    );
    expect(state.hat).toBe(0);
    expect(state.heaps).toHaveLength(0);
    expect(state.level.props.filter((prop) => prop.kind === "snowman")).toHaveLength(1);
  });

  it("takes the hat off after its ten seconds, and the deer mind Santa again", () => {
    const { state, others } = dashAtSnowman();
    play(state, still, (run) => run.bowled > 0, 2);
    Object.assign(state.santa, { x: state.pickups[0].x, y: state.pickups[0].y + 2 });
    play(state, still, (run) => run.hat > 0, 1);
    Object.assign(state.santa, { x: 20, y: 60 });

    const events = play(state, still, (run) => run.hat === 0, TUNING.hatSeconds + 1);
    expect(names(events)).toContain("hat-off");
    const [shy] = others;
    Object.assign(state.santa, { x: 60, y: 100 });
    Object.assign(shy, { x: 60, y: 120 });
    for (let step = 0; step < SECOND; step++) stepRoundup(state);
    expect(shy.y).toBeGreaterThan(125);
  });

  it("can be knocked over from the playtest keys", () => {
    const state = createRoundup({ seed: 4, cookie: "never" });
    knockSnowman(state);
    expect(state.bowled).toBe(1);
    expect(state.pickups).toMatchObject([{ kind: "hat" }]);
    // Once is all there is to knock over.
    knockSnowman(state);
    expect(state.bowled).toBe(1);
  });
});

describe("Reindeer Roundup achievements", () => {
  it("earns the first roundup once, with a line of news on gold, and not again", () => {
    const state = createRoundup({ seed: 5, cookie: "never" });
    const events = play(state, (run) => herd(run), isOver, 180);
    expect(names(events).filter((event) => event === "feat").length).toBeGreaterThanOrEqual(1);
    // No bell rung all level, so the quiet one too.
    expect(state.feats).toEqual(expect.arrayContaining(["roundup", "quiet"]));
    expect(state.toasts.some((toast) => toast.feat && toast.text === "FIRST ROUNDUP")).toBe(true);
    for (const id of state.feats) expect(featById(id), id).toBeDefined();

    // A device that has them already hears nothing more about them.
    const again = createRoundup({ seed: 5, cookie: "never", feats: state.feats });
    const quiet = play(again, (run) => herd(run), isOver, 180);
    expect(names(quiet)).not.toContain("feat");
    expect(again.toasts.some((toast) => toast.feat)).toBe(false);
  });

  it("does not call a level quiet if the bell rang in it", () => {
    const state = createRoundup({ seed: 5, cookie: "never" });
    stepRoundup(state, { x: 0, y: 0, bell: true });
    play(state, (run) => herd(run), isOver, 180);
    expect(state.feats).toContain("roundup");
    expect(state.feats).not.toContain("quiet");
  });

  it("marks the red-nosed and the golden deer, the eight with names, and a full herd book", () => {
    const pen = (state: Roundup, kind: string) => {
      const deer = state.deer.find((other) => other.mode === "free")!;
      Object.assign(deer, { kind, x: state.level.pens[0].x, y: STABLE.bottom - 1, scored: false });
      stepRoundup(state);
      expect(deer.mode).toBe("penned");
    };
    const state = createRoundup({ seed: 4, cookie: "never", level: 12 });
    pen(state, "red-nose");
    expect(state.feats).toEqual(["red-nose"]);
    pen(state, "gold");
    expect(state.feats).toEqual(["red-nose", "gold"]);
    expect(state.book).toEqual(["red-nose", "gold"]);

    // Seven of the eight are in the book from earlier visits: the eighth makes the set.
    const names = NAMED_KINDS.map(({ id }) => id);
    const nearly = createRoundup({ seed: 4, cookie: "never", level: 12, book: names.slice(1) });
    pen(nearly, "plain");
    expect(nearly.feats).toEqual([]);
    pen(nearly, names[0]);
    expect(nearly.feats).toEqual(["eight"]);

    const all = DEER_KINDS.map(({ id }) => id);
    const last = createRoundup({ seed: 4, cookie: "never", level: 12, book: all.slice(1), feats: ["eight"] });
    pen(last, all[0]);
    expect(last.feats).toEqual(["eight", "book"]);
  });

  it("marks a gold medal, and the tenth level reached", () => {
    const state = createRoundup({ seed: 5, cookie: "never", level: 9, feats: ["roundup", "quiet"] });
    standAtGates(state);
    play(state, still, isOver, 5);
    expect(state.medal).toBe("gold");
    expect(state.feats).toEqual(expect.arrayContaining(["gold-medal", "ten"]));
  });

  it("marks a carrot eaten, a snowman bowled over, and three deer penned under its hat", () => {
    const fed = createRoundup({ seed: 4, cookie: "never", carrots: 1 });
    const [deer] = fed.deer;
    Object.assign(fed.santa, { x: 40, y: 60, facing: "down" });
    stepRoundup(fed, { x: 0, y: 0, bell: false, swap: true });
    stepRoundup(fed, { x: 0, y: 0, bell: true });
    Object.assign(deer, { x: fed.baits[0].x + 4, y: fed.baits[0].y });
    Object.assign(fed.santa, { x: 140, y: 140 });
    play(fed, still, (run) => run.feats.length > 0, 3);
    expect(fed.feats).toEqual(["carrot"]);

    const { state } = dashAtSnowman();
    play(state, still, (run) => run.bowled > 0, 2);
    expect(state.feats).toEqual(["snowman"]);
    Object.assign(state.santa, { x: state.pickups[0].x, y: state.pickups[0].y + 2 });
    play(state, still, (run) => run.hat > 0, 1);
    standAtGates(state, { dazed: 0 });
    play(state, still, isOver, 3);
    expect(state.feats).toEqual(expect.arrayContaining(["snowman", "hat", "roundup"]));
  });

  it("needs three days of play, the first three yards cleared and a hat trick in each for the holiday hat trick", () => {
    const done: RoundupSave = {
      ...emptySave(),
      days: ["2026-12-01", "2026-12-02", "2026-12-03"],
      medals: { 1: "bronze", 2: "gold", 3: "silver" },
      hatTricks: [2, 1, 3],
    };
    expect(hasHolidayHatTrick(done)).toBe(true);
    expect(hasHolidayHatTrick(emptySave())).toBe(false);
    expect(hasHolidayHatTrick({ ...done, days: done.days.slice(1) })).toBe(false);
    expect(hasHolidayHatTrick({ ...done, medals: { 1: "gold", 2: "gold", 4: "gold" } })).toBe(false);
    expect(hasHolidayHatTrick({ ...done, hatTricks: [1, 2, 4] })).toBe(false);
    // More of any of them is still enough.
    expect(hasHolidayHatTrick({ ...done, days: [...done.days, "2026-12-08"], hatTricks: [1, 2, 3, 5] })).toBe(true);

    // What is kept of it between visits: the last week of days, and levels that are levels.
    const kept = readSave(
      JSON.stringify({
        lights: 2,
        days: ["a", "b", "c", "d", "e", "f", "g", "h", 9],
        hatTricks: [1, "2", 3.5, -1, 4],
      }),
    );
    expect(kept.lights).toBe(2);
    expect(kept.days).toEqual(["b", "c", "d", "e", "f", "g", "h"]);
    expect(kept.hatTricks).toEqual([1, 4]);
    expect(readSave(JSON.stringify({ level: 2 }))).toMatchObject({ lights: 0, days: [], hatTricks: [] });
  });

  it("gives every achievement a name that fits the screen, and keeps the secret ones secret", () => {
    expect(new Set(FEATS.map(({ id }) => id)).size).toBe(FEATS.length);
    for (const feat of FEATS) {
      // A name fits in a line of news between its stars; how to earn it fits a line of the records page.
      expect(textWidth(feat.name), feat.id).toBeLessThanOrEqual(SCREEN_WIDTH - 24);
      expect(textWidth(feat.how), feat.id).toBeLessThanOrEqual(SCREEN_WIDTH - 23);
      expect(feat.name).toBe(feat.name.toUpperCase());
    }
    expect(FEATS.filter(({ secret }) => secret).map(({ id }) => id)).toEqual([
      "snowman",
      "hat",
      "holiday",
      "flat",
      "stuffed",
    ]);
    expect(featById("hat")?.name).toBe("HAT TRICK");
    expect(featById("holiday")?.name).toBe("HOLIDAY HAT TRICK");
  });

  it("draws the records page taller than the screen, for a new device and a well-used one", () => {
    const screen = createScreen();
    const fresh = drawRecords(screen, emptySave(), 0);
    expect(fresh).toBeGreaterThan(40);
    const top = [...screen.pixels];

    const used: RoundupSave = {
      ...emptySave(),
      best: 12340,
      furthest: 12,
      medals: { 1: "gold", 2: "silver", 3: "silver", 4: "bronze" },
      herd: DEER_KINDS.map(({ id }) => id),
      feats: FEATS.map(({ id }) => id),
    };
    expect(drawRecords(screen, used, 0)).toBe(fresh);
    expect([...screen.pixels]).not.toEqual(top);
    // Scrolled to the bottom it shows something else again, under the same header.
    const first = [...screen.pixels];
    drawRecords(screen, used, fresh);
    expect([...screen.pixels]).not.toEqual(first);
    expect([...screen.pixels].slice(0, SCREEN_WIDTH * 12)).toEqual(first.slice(0, SCREEN_WIDTH * 12));
  });
});

describe("Reindeer Roundup hearts", () => {
  it("costs a heart for every cookie, and ends the run on the last one", () => {
    const state = withCookieAtFeet(3);
    expect(state.hearts).toBe(3);
    play(state, still, (run) => run.eaten === 1, 12);
    expect(state.hearts).toBe(2);
    expect(state.mode).toBe("play");

    throwCookie(state, true);
    play(state, still, (run) => run.eaten === 2, 12);
    throwCookie(state, true);
    const events = play(state, still, (run) => run.eaten === 3, 12);
    // The last heart, an achievement of sorts for losing it this way, and the end.
    expect(names(events).slice(-3)).toEqual(["hurt", "feat", "over"]);
    expect(state.feats).toContain("stuffed");
    expect(state).toMatchObject({ hearts: 0, mode: "over", reason: "cookies" });

    // Nothing more comes of the pad or the bell, and the clock has stopped.
    const time = state.time;
    const spot = { x: state.santa.x, y: state.santa.y };
    for (let step = 0; step < 2 * SECOND; step++) stepRoundup(state, { x: 1, y: 0, bell: true });
    expect(state.time).toBe(time);
    expect({ x: state.santa.x, y: state.santa.y }).toEqual(spot);
    expect(state.mode).toBe("over");
    expect(state.ended).toBeGreaterThan(CARD_SECONDS);
  });

  it("is safe to eat a cookie with milk in hand: no belch, no upset deer, points, and a heart back", () => {
    const state = withCookieAtFeet(5, (run) => {
      penDeer(run, 0);
      penDeer(run, 1);
      Object.assign(run.deer[2], { x: 60, y: 100 });
      run.pocket.milk = true;
      run.hearts = 2;
    });
    const score = state.score;
    const events = play(state, still, (run) => run.eaten === 1, 12);

    expect(names(events)).toEqual(["land", "spot", "catch", "munch", "munch", "munch", "sip", "ahh", "feat", "heart"]);
    expect(state.feats).toEqual(["milk"]);
    expect(state.hearts).toBe(3);
    expect(state.pocket.milk).toBe(false);
    expect(state.score).toBe(score + SCORING.milk);
    expect(countPenned(state)).toBe(2);
    expect(state.deer[2].hurry).toBe(0);
    expect(state.santa.pose).toBe("content");
    expect(state.santa.burp).toBe(0);
    expect(state.toasts.at(-2)?.text).toBe(`MILK AND COOKIES +${SCORING.milk}`);
    expect(state.toasts.at(-1)).toMatchObject({ text: "GOOD MANNERS", feat: true });

    // The glass is empty: the next cookie is an ordinary one.
    throwCookie(state, true);
    play(state, still, (run) => run.eaten === 2, 12);
    expect(state.hearts).toBe(2);
  });

  it("flattens Santa under a dashing deer: a heart gone, a print in the snow, and a moment before it can happen again", () => {
    const state = createRoundup({ seed: 6, cookie: "never" });
    const [runner, second] = state.deer;
    // Off to one side, so a deer that has gone over him doesn't run on into the stable.
    Object.assign(state.santa, { x: 40, y: 100 });
    const charge = (deer: typeof runner) =>
      Object.assign(deer, { x: state.santa.x, y: state.santa.y + 28, hurry: 0.9, hurryX: 0, hurryY: -1, vy: -90 });
    charge(runner);
    const events = play(state, still, (run) => run.santa.flat > 0, 2);
    expect(names(events).slice(-3)).toEqual(["trample", "feat", "hurt"]);
    expect(state.feats).toEqual(["flat"]);
    expect(state.hearts).toBe(2);
    expect(state.santa.pose).toBe("flat");
    expect(state.imprints).toEqual([{ x: 40, y: 100 }]);

    // Flat on his back the pad does nothing, and a second deer goes over him without further harm.
    charge(second);
    for (let step = 0; step < TUNING.flatSeconds * SECOND - 2; step++) stepRoundup(state, { x: 1, y: 0, bell: false });
    expect(state.santa.x).toBe(40);
    expect(state.hearts).toBe(2);
    for (let step = 0; step < SECOND / 2; step++) stepRoundup(state, { x: 1, y: 0, bell: false });
    expect(state.santa.x).toBeGreaterThan(50);
    expect(state.santa.pose).toBe("walk");

    for (let step = 0; step < TUNING.safeSeconds * SECOND; step++) stepRoundup(state);
    charge(runner);
    play(state, still, (run) => run.santa.flat > 0, 2);
    expect(state.hearts).toBe(1);
    state.santa.safe = 0;
    state.santa.flat = 0;
    state.santa.pose = "walk";
    charge(second);
    play(state, still, (run) => run.mode === "over", 2);
    expect(state).toMatchObject({ mode: "over", reason: "trampled", hearts: 0 });
  });

  it("is never flattened by a deer he is only walking, however close", () => {
    const state = createRoundup({ seed: 2, cookie: "never" });
    const events = play(state, (run) => herd(run), isOver, 120);
    expect(state.mode).toBe("cleared");
    expect(names(events)).not.toContain("trample");
    expect(state.hearts).toBe(3);
  });
});

describe("Reindeer Roundup carrots and milk", () => {
  it("comes over the fence after the first cookie, with no more than a couple lying about", () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      const state = createRoundup({ seed });
      Object.assign(state.santa, { x: state.level.yard.left, y: state.level.yard.top });
      const thrown: string[] = [];
      for (let step = 0; step < 120 * SECOND; step++) {
        stepRoundup(state);
        if (state.events.includes("cookie")) thrown.push("cookie");
        if (state.events.includes("toss")) thrown.push(state.pickups.at(-1)!.kind);
        expect(state.pickups.length).toBeLessThanOrEqual(TUNING.pickupMax);
        expect(state.pickups.filter((pickup) => pickup.kind === "milk").length).toBeLessThanOrEqual(1);
        expect(state.pickups.filter((pickup) => pickup.kind === "present").length).toBeLessThanOrEqual(1);
      }
      expect(thrown[0]).toBe("cookie");
      for (const kind of thrown) kinds.add(kind);
    }
    expect(kinds).toEqual(new Set(["cookie", "carrot", "milk", "present"]));
  });

  it("is picked up by walking over it, as far as his pockets go", () => {
    const state = createRoundup({ seed: 4, cookie: "never" });
    Object.assign(state.santa, { x: 80, y: 100 });
    for (let count = 1; count <= TUNING.carrotMax + 1; count++) {
      throwPickup(state, "carrot", true);
      const landed = play(state, still, (run) => run.pickups[0]?.phase === "rest", 5);
      expect(names(landed)).toEqual(["land"]);
      const [carrot] = state.pickups;
      play(
        state,
        (run) => ({ ...toward(run.santa, carrot), bell: false }),
        (run) => run.pickups.length === 0,
        1,
      );
      expect(state.pocket.carrots).toBe(Math.min(count, TUNING.carrotMax));
      // One more than he can carry stays where it is.
      expect(state.pickups).toHaveLength(count > TUNING.carrotMax ? 1 : 0);
      state.pickups = [];
    }
    expect(state.hinted).toContain("carrot");

    throwPickup(state, "milk", true);
    play(state, still, (run) => run.pickups[0]?.phase === "rest", 5);
    const [milk] = state.pickups;
    const events = play(
      state,
      (run) => ({ ...toward(run.santa, milk), bell: false }),
      (run) => run.pocket.milk,
      1,
    );
    expect(state.pocket.milk).toBe(true);
    expect(names(events)).toContain("pickup");
  });

  it.each([true, false])("lets Santa and a deer race for a fallen carrot (Santa wins: %s)", (santaWins) => {
    const state = createRoundup({ seed: 4, cookie: "never" });
    Object.assign(state.santa, { x: 80, y: 100 });
    throwPickup(state, "carrot", true);
    const [carrot] = state.pickups;
    const [deer, ...others] = state.deer;
    for (const other of others) other.dazed = 20;
    Object.assign(deer, { x: carrot.to.x - 22, y: carrot.to.y, kind: "plain", idle: 20 });
    Object.assign(state.santa, { x: 150, y: 50 });

    play(state, still, () => carrot.phase === "rest", 5);
    expect(deer.eating).toBe(false);
    play(state, still, () => deer.eating, 4);
    expect(deer.eating).toBe(true);
    expect(state.pickups).toContain(carrot);

    if (santaWins) {
      Object.assign(state.santa, { x: carrot.x, y: carrot.y + 12 });
      const events = play(
        state,
        (run) => ({ ...toward(run.santa, carrot), bell: false }),
        () => !state.pickups.length,
        1,
      );
      expect(names(events)).toContain("pickup");
      expect(state.pocket.carrots).toBe(1);
      Object.assign(state.santa, { x: 120, y: 100 });
      stepRoundup(state, { ...NO_INPUT, swap: true });
      stepRoundup(state, { ...NO_INPUT, bell: true });
      expect(state.pocket.carrots).toBe(0);
      expect(state.baits[0]).toMatchObject(carrotSpot(state));
      expect(gapTo(carrot, state.baits[0])).toBeGreaterThan(20);
    } else {
      play(state, still, () => !state.pickups.length, 6);
      expect(state.pickups).toHaveLength(0);
      Object.assign(state.santa, { x: carrot.x, y: carrot.y });
      stepRoundup(state);
      expect(state.pocket.carrots).toBe(0);
      expect(deer.eating).toBe(false);
    }
  });

  it("swaps the bell for a carrot on the second button, and puts it down on the first", () => {
    const state = createRoundup({ seed: 4, cookie: "never", carrots: 2 });
    Object.assign(state.santa, { x: 80, y: 70, facing: "down" });
    expect(state.tool).toBe("bell");
    stepRoundup(state, { x: 0, y: 0, bell: false, swap: true });
    expect(state.tool).toBe("carrot");
    expect(state.events).toEqual(["swap"]);

    const spot = carrotSpot(state);
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.events).toEqual(["drop"]);
    expect(state.bells).toBe(0);
    expect(state.baits).toHaveLength(1);
    // A step in front of him.
    expect(state.baits[0]).toMatchObject(spot);
    expect(state.baits[0].y).toBeGreaterThan(state.santa.y);
    expect(state.pocket.carrots).toBe(1);

    stepRoundup(state, { x: 0, y: 0, bell: true });
    // The last one down, and the bell is back in hand.
    expect(state.pocket.carrots).toBe(0);
    expect(state.tool).toBe("bell");
    stepRoundup(state, { x: 0, y: 0, bell: false, swap: true });
    expect(state.tool).toBe("bell");
    expect(state.events).toEqual(["bell-wait"]);
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.bells).toBe(1);
  });

  it("draws the deer in reach to a carrot, holds them there with Santa beside them, and is eaten up", () => {
    const state = createRoundup({ seed: 9, cookie: "never", carrots: 1 });
    const [near, edge, far] = state.deer;
    Object.assign(state.santa, { x: 60, y: 100, facing: "right" });
    Object.assign(near, { x: 96, y: 100 });
    Object.assign(edge, { x: 67 + TUNING.carrotReach - 6, y: 112 });
    Object.assign(far, { x: 150, y: 60 });
    const start = { x: far.x, y: far.y };
    stepRoundup(state, { x: 0, y: 0, bell: false, swap: true });
    stepRoundup(state, { x: 0, y: 0, bell: true });
    const [bait] = state.baits;
    expect(gapTo(far, bait)).toBeGreaterThan(TUNING.carrotReach + 12);

    // Both come to it, though it is right at Santa's feet.
    const events = play(state, still, (run) => run.deer.filter((deer) => deer.eating).length === 2, 6);
    expect(gapTo(near, bait)).toBeLessThan(12);
    expect(gapTo(edge, bait)).toBeLessThan(12);
    expect(gapTo(near, state.santa)).toBeLessThan(TUNING.fearRadius / 2);
    expect(names(events)).toContain("nibble");
    // The one out of reach never noticed.
    expect(gapTo(far, start)).toBeLessThan(12);

    play(state, still, (run) => run.baits.length === 0, 6);
    expect(state.baits).toHaveLength(0);
    for (let step = 0; step < SECOND; step++) stepRoundup(state);
    // With nothing left to eat, Santa is someone to back away from again.
    expect(gapTo(near, state.santa)).toBeGreaterThan(12);
    expect(near.eating).toBe(false);
  });

  it("walks a deer into the stable from a carrot put down in the gateway", () => {
    const state = createRoundup({ seed: 9, cookie: "never", carrots: 1 });
    Object.assign(state.santa, { x: GATE_MOUTH.x, y: state.level.yard.top, facing: "up" });
    Object.assign(state.deer[0], { x: GATE_MOUTH.x + 30, y: 76 });
    stepRoundup(state, { x: 0, y: 0, bell: false, swap: true });
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.baits[0].y).toBeLessThan(state.level.yard.top);

    play(state, still, (run) => countPenned(run) === 1, 12);
    expect(countPenned(state)).toBe(1);
    expect(state.deer[0].mode).toBe("penned");
  });
});

describe("Reindeer Roundup presents and lights", () => {
  /** A present thrown at Santa's feet, and the run stepped until he has opened it. */
  const openPresent = (state: Roundup) => {
    throwPickup(state, "present", true);
    expect(state.events).toContain("toss");
    const fetch = (run: Roundup): RoundupInput => {
      const [present] = run.pickups;
      return present?.phase === "rest" ? { ...toward(run.santa, present), bell: false } : NO_INPUT;
    };
    return names(play(state, fetch, (run) => run.events.includes("present"), 6));
  };

  it("opens a present Santa walks into: points, or something he has room for, and the first is an achievement", () => {
    const found = new Map<string, number>();
    for (let seed = 1; seed <= 60; seed++) {
      // Down a heart and with empty pockets, so anything may be in it.
      const state = createRoundup({ seed, cookie: "never", hearts: 2 });
      Object.assign(state.santa, { x: 80, y: 100 });
      state.deer.forEach((deer, index) => Object.assign(deer, { x: 20 + index * 14, y: 150, idle: 99 }));
      const events = openPresent(state);
      expect(events).toEqual(expect.arrayContaining(["land", "present", "feat"]));
      expect(state.pickups).toHaveLength(0);
      expect(state.feats).toEqual(["present"]);
      const [news] = state.toasts.filter(({ text }) => text.startsWith("A PRESENT!"));
      expect(textWidth(news.text)).toBeLessThan(SCREEN_WIDTH - 8);
      const { pocket } = state;
      const got = `${state.score > 0 ? "points" : ""}${pocket.lights ? "lights" : ""}${pocket.carrots ? "carrot" : ""}${
        pocket.milk ? "milk" : ""
      }${state.hearts === 3 ? "heart" : ""}`;
      // One thing, and only one.
      expect(["points", "lights", "carrot", "milk", "heart"]).toContain(got);
      if (got === "points") {
        expect(SCORING.present).toContain(state.score);
        expect(news.text).toBe(`A PRESENT! +${state.score}`);
      }
      if (got === "heart") expect(events).toContain("heart");
      found.set(got, (found.get(got) ?? 0) + 1);
    }
    expect([...found.keys()].sort()).toEqual(["carrot", "heart", "lights", "milk", "points"]);

    // With full hearts and full pockets there is nothing to give him but points.
    const full = createRoundup({ seed: 3, cookie: "never", carrots: TUNING.carrotMax, milk: true, lights: 9 });
    expect(full.pocket.lights).toBe(TUNING.lightsMax);
    Object.assign(full.santa, { x: 80, y: 100 });
    openPresent(full);
    expect(SCORING.present).toContain(full.score);
    expect(full.pocket).toEqual({ carrots: TUNING.carrotMax, milk: true, lights: TUNING.lightsMax });
    // And a second present is no second achievement.
    const before = full.toasts.length;
    openPresent(full);
    expect(full.feats).toEqual(["present"]);
    expect(full.toasts.slice(before).some((toast) => toast.feat)).toBe(false);
  });

  it("swaps round whatever Santa has in hand: the bell, then a carrot, then the lights", () => {
    const tools = (options: { carrots?: number; lights?: number }) => {
      const state = createRoundup({ seed: 4, cookie: "never", ...options });
      const seen = [state.tool];
      for (let press = 0; press < 4; press++) {
        stepRoundup(state, { x: 0, y: 0, bell: false, swap: true });
        seen.push(state.tool);
      }
      return { seen, state };
    };
    expect(tools({}).seen).toEqual(["bell", "bell", "bell", "bell", "bell"]);
    expect(tools({}).state.events).toEqual(["bell-wait"]);
    expect(tools({ carrots: 1 }).seen).toEqual(["bell", "carrot", "bell", "carrot", "bell"]);
    expect(tools({ lights: 1 }).seen).toEqual(["bell", "lights", "bell", "lights", "bell"]);
    expect(tools({ carrots: 2, lights: 1 }).seen).toEqual(["bell", "carrot", "lights", "bell", "carrot"]);
    expect(tools({ lights: 1 }).state.events).toEqual(["swap"]);
  });

  it("strings the lights on the bare tree from close by, for points and an achievement, and nowhere else", () => {
    const state = createRoundup({ seed: 4, cookie: "never", lights: 2 });
    const tree = state.level.props.find((prop) => prop.bare)!;
    const dressed = state.level.props.find((prop) => prop.kind === "tree" && !prop.bare)!;
    state.deer.forEach((deer, index) => Object.assign(deer, { x: 100 + index * 14, y: 150, idle: 99 }));
    stepRoundup(state, { x: 0, y: 0, bell: false, swap: true });
    expect(state.tool).toBe("lights");

    // By a tree that has its baubles already, or out in the open: nothing doing, and nothing spent.
    for (const spot of [
      { x: dressed.x, y: dressed.y + 10 },
      { x: 80, y: 100 },
    ]) {
      Object.assign(state.santa, spot);
      state.toasts = [];
      expect(treeInReach(state)).toBeUndefined();
      stepRoundup(state, { x: 0, y: 0, bell: true });
      expect(state.events).toEqual(["bell-wait"]);
      expect(state.toasts.map(({ text }) => text)).toEqual(["LIGHTS GO ON THE BARE TREE"]);
      expect(state.pocket.lights).toBe(2);
      // The bell did not ring instead.
      expect(state.bells).toBe(0);
    }

    // Within a few steps of the bare one, it is dressed.
    Object.assign(state.santa, { x: tree.x + 12, y: tree.y + 10 });
    expect(treeInReach(state)).toBe(tree);
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(tree.lit).toBe(true);
    expect(state.events).toEqual(expect.arrayContaining(["lights", "feat"]));
    expect(state.score).toBe(SCORING.lights);
    expect(state.feats).toEqual(["lights"]);
    expect(state.toasts.map(({ text }) => text)).toContain(`LIGHTS ON! +${SCORING.lights}`);
    expect(state.pocket.lights).toBe(1);
    // He has another string, so it stays in his hand; but a tree is only dressed once.
    expect(state.tool).toBe("lights");
    expect(treeInReach(state)).toBeUndefined();
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.score).toBe(SCORING.lights);
    expect(state.pocket.lights).toBe(1);

    // The last string used puts the bell back in his hand.
    const last = createRoundup({ seed: 4, cookie: "never", lights: 1 });
    const bare = last.level.props.find((prop) => prop.bare)!;
    Object.assign(last.santa, { x: bare.x, y: bare.y + 8 });
    stepRoundup(last, { x: 0, y: 0, bell: false, swap: true });
    stepRoundup(last, { x: 0, y: 0, bell: true });
    expect(last.pocket.lights).toBe(0);
    expect(last.tool).toBe("bell");
  });

  it("carries unused lights on to the next yard, which has a bare tree of its own", () => {
    const state = createRoundup({ seed: 4, cookie: "never", lights: 1 });
    const first = state.level.props.find((prop) => prop.bare)!;
    first.lit = true;
    standAtGates(state);
    play(state, still, isOver, 3);
    for (let step = 0; step < CARD_SECONDS * SECOND + 1; step++) stepRoundup(state);
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.level.number).toBe(2);
    expect(state.pocket.lights).toBe(1);
    const next = state.level.props.filter((prop) => prop.bare);
    expect(next).toHaveLength(1);
    expect(next[0].lit).toBeUndefined();
  });

  it("draws the bare tree plainer than the others, lit once it has its lights, and the lights in the status strip", () => {
    const screen = createScreen();
    const picture = (state: Roundup) => {
      state.toasts = [];
      drawRoundup(screen, state);
      return [...screen.pixels];
    };
    /** How much of a colour there is in a box of the picture. */
    const count = (
      pixels: number[],
      shade: number,
      box: { left: number; right: number; top: number; bottom: number },
    ) => {
      let found = 0;
      for (let y = box.top; y < box.bottom; y++) {
        for (let x = box.left; x < box.right; x++) if (pixels[y * SCREEN_WIDTH + x] === shade) found++;
      }
      return found;
    };
    const state = createRoundup({ seed: 4, cookie: "never" });
    state.deer.forEach((deer, index) => Object.assign(deer, { x: 100 + index * 14, y: 150 }));
    Object.assign(state.santa, { x: 80, y: 60 });
    state.camera = { x: 0, y: 30 };
    const tree = state.level.props.find((prop) => prop.bare)!;
    const around = (prop: { x: number; y: number }) => ({
      left: prop.x - 9,
      right: prop.x + 9,
      top: prop.y - 30 - 22,
      bottom: prop.y - 30 + 3,
    });
    // No star and no baubles on it.
    const plain = picture(state);
    expect(count(plain, GOLD, around(tree))).toBe(0);
    expect(count(plain, RED, around(tree))).toBe(0);
    const dressed = state.level.props.find((prop) => prop.kind === "tree" && !prop.bare && prop.y > 60)!;
    expect(count(plain, GOLD, around(dressed)) + count(plain, RED, around(dressed))).toBeGreaterThan(0);

    // Lit, it has a star, and bulbs that change as time goes by.
    tree.lit = true;
    const lit = picture(state);
    expect(count(lit, GOLD, around(tree)) + count(lit, WHITE, around(tree))).toBeGreaterThan(
      count(plain, GOLD, around(tree)) + count(plain, WHITE, around(tree)),
    );
    const frames = new Set<string>();
    for (let frame = 0; frame < 60; frame++) {
      state.tick += 4;
      frames.add(picture(state).join(""));
    }
    expect(frames.size).toBeGreaterThan(3);

    // The strip shows a string of lights once he has one, and boxes it when it is in his hand.
    const strip = { left: 56, right: 65, top: VIEW_HEIGHT, bottom: SCREEN_HEIGHT };
    const without = picture(state);
    state.pocket.lights = 1;
    const carried = picture(state);
    expect(count(carried, GOLD, strip)).toBeGreaterThan(count(without, GOLD, strip));
    state.tool = "lights";
    const inHand = picture(state);
    expect(inHand).not.toEqual(carried);
  });
});

describe("Reindeer Roundup stables", () => {
  /** A yard with two stables, Santa out of everyone's way, and the herd out of the gates'. */
  const twoStables = () => {
    const state = createRoundup({ seed: 2, level: 5, stables: 2, cookie: "never" });
    // Open ground, so that everyone stays where they are put.
    Object.assign(state.level, { ledges: [], patches: [], props: [] });
    Object.assign(state.santa, { x: 160, y: state.level.yard.bottom });
    state.deer.forEach((deer, index) => Object.assign(deer, { x: 130 + index * 14, y: 110, idle: 99 }));
    return state;
  };
  /** Walks one deer in at a gate. */
  const walkIn = (state: Roundup, deer: Roundup["deer"][number], x: number) => {
    Object.assign(deer, { x, y: STABLE.bottom - 1 });
    stepRoundup(state);
  };

  it("has one stable in the middle that holds the herd, in every yard of the game; a yard can be made with more", () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (let number = 1; number <= 14; number++) {
        // The game's own yards: one stable, however far the run has got.
        expect(makeLevel(seed, number).pens).toEqual([
          { x: makeLevel(seed, number).width / 2, room: herdSize(number), full: false },
        ]);
        if (number < 5) continue;
        const stables = number >= 9 ? 3 : 2;
        const level = makeLevel(seed, number, stables);
        const count = herdSize(number);
        const rooms = level.pens.map((pen) => pen.room);
        expect(level.pens).toHaveLength(stables);
        // The first is always in the middle of the top fence, where Santa starts.
        expect(level.pens[0].x).toBe(level.width / 2);
        expect(level.santa.x).toBe(level.pens[0].x);
        expect(level.pens.every((pen) => !pen.full)).toBe(true);
        // None holds the herd, nor do all but one of them; between them all there is a stall or two to spare.
        expect(new Set(rooms).size).toBe(1);
        expect(rooms[0] * (stables - 1)).toBeLessThan(count);
        expect(rooms[0] * stables).toBeGreaterThan(count);
        expect(rooms[0] * stables).toBeLessThanOrEqual(count + stables);
        expect(rooms[0]).toBeLessThanOrEqual(STALLS.length);
        // The others are well out to the side, clear of the first and of the world's edge.
        for (const pen of level.pens.slice(1)) {
          expect(Math.abs(pen.x - level.pens[0].x)).toBeGreaterThanOrEqual(100);
          expect(pen.x).toBeGreaterThanOrEqual(48);
          expect(pen.x).toBeLessThanOrEqual(level.width - 48);
        }
        // With three, there is one either side.
        if (stables === 3) expect(level.pens[1].x).toBeLessThan(level.pens[0].x);
        if (stables === 3) expect(level.pens[2].x).toBeGreaterThan(level.pens[0].x);
      }
    }
    // The first yard's stable is where it always was. A second stable may be on either side of the first.
    expect(makeLevel(3, 1).pens[0].x).toBe(GATE_MOUTH.x);
    const sides = Array.from({ length: 30 }, (_, seed) => makeLevel(seed, 5, 2).pens);
    expect(new Set(sides.map(([first, second]) => Math.sign(second.x - first.x)))).toEqual(new Set([-1, 1]));
  });

  it("says there are two stables, and how many each holds, the first time a run meets them", () => {
    const state = createRoundup({ seed: 2, level: 5, stables: 2, cookie: "never" });
    expect(state.toasts.map((toast) => toast.text)).toContain("TWO STABLES! EACH HOLDS 3");
    for (const toast of state.toasts) expect(textWidth(toast.text)).toBeLessThan(SCREEN_WIDTH - 8);

    // And three, when they come.
    const later = createRoundup({ seed: 2, level: 9, stables: 3, cookie: "never" });
    expect(later.level.pens).toHaveLength(3);
    expect(later.toasts.map((toast) => toast.text)).toContain("THREE STABLES! EACH HOLDS 3");
    for (const toast of later.toasts) expect(textWidth(toast.text)).toBeLessThan(SCREEN_WIDTH - 8);
  });

  it("sends a deer turned away at a full stable to another, when there are three", () => {
    const state = createRoundup({ seed: 2, level: 9, stables: 3, cookie: "never" });
    Object.assign(state.level, { ledges: [], patches: [], props: [], water: [], bridges: [] });
    Object.assign(state.santa, { x: 200, y: state.level.yard.bottom });
    state.deer.forEach((deer, index) => Object.assign(deer, { x: 150 + index * 14, y: 120, idle: 99 }));
    const [first, left, right] = state.level.pens;
    const [a, b, c, late, ...rest] = state.deer;
    for (const deer of [a, b, c]) walkIn(state, deer, first.x);
    expect(first.full).toBe(true);
    Object.assign(late, { x: first.x, y: STABLE.bottom + 6 });
    stepRoundup(state);
    const said = state.toasts.map((toast) => toast.text);
    expect(said).toContain("THAT STABLE IS FULL! TRY ANOTHER");
    for (const text of said) expect(textWidth(text)).toBeLessThan(SCREEN_WIDTH - 8);
    // Either of the others will have it.
    walkIn(state, late, left.x);
    expect([late.mode, late.pen]).toEqual(["penned", 1]);
    for (const deer of rest) walkIn(state, deer, right.x);
    expect(state.mode).toBe("cleared");
    expect(state.level.pens.map((pen) => pen.full)).toEqual([true, false, true]);
  });

  it("shuts a stable's gate when it is full, turns away a deer on its way in, and says so once", () => {
    const state = twoStables();
    const [first, second] = state.level.pens;
    const [a, b, c, late, last] = state.deer;
    walkIn(state, a, first.x);
    walkIn(state, b, first.x);
    expect(first.full).toBe(false);
    expect(state.gates[0]).toBe(0);
    // One more is already in the gateway when the third goes in.
    Object.assign(late, { x: first.x + 4, y: STABLE.bottom + 6 });
    walkIn(state, c, first.x - 4);

    expect([a, b, c].map((deer) => [deer.mode, deer.pen])).toEqual(Array(3).fill(["penned", 0]));
    expect(new Set([a, b, c].map((deer) => deer.stall)).size).toBe(3);
    expect(first.full).toBe(true);
    expect(second.full).toBe(false);
    expect(late.mode).toBe("spooked");
    expect(state.toasts.map((toast) => toast.text)).toContain("THAT STABLE IS FULL! TRY THE OTHER");
    expect(state.mode).toBe("play");

    for (let step = 0; step < SECOND; step++) stepRoundup(state);
    expect(state.gates).toEqual([1, 0]);
    // The one turned away is back out in the yard, loose, and not in a hurry.
    expect(late.mode).toBe("free");
    expect(late.y).toBeGreaterThan(state.level.yard.top);
    expect(countPenned(state)).toBe(3);

    // Nothing gets in at a shut gate, however long it stands at it.
    Object.assign(late, { x: first.x, y: GATE_MOUTH.y, idle: 99, wanderX: 0, wanderY: 0 });
    for (let step = 0; step < 3 * SECOND; step++) stepRoundup(state);
    expect(late.mode).toBe("free");
    expect(late.y).toBeGreaterThanOrEqual(state.level.yard.top);

    // The other stable takes the rest, and that clears the yard.
    walkIn(state, late, second.x);
    expect([late.mode, late.pen]).toEqual(["penned", 1]);
    walkIn(state, last, second.x);
    expect(state.mode).toBe("cleared");
    expect(state.toasts.filter((toast) => toast.text.startsWith("THAT STABLE IS FULL"))).toHaveLength(1);
    for (let step = 0; step < SECOND; step++) stepRoundup(state);
    expect(state.gates).toEqual([1, 1]);
  });

  it("keeps a full stable shut against the bell, which still empties one that has room", () => {
    const state = twoStables();
    const [first, second] = state.level.pens;
    for (const deer of state.deer.slice(0, 3)) walkIn(state, deer, first.x);
    walkIn(state, state.deer[3], second.x);
    for (let step = 0; step < SECOND; step++) stepRoundup(state);
    expect([first.full, second.full]).toEqual([true, false]);
    expect(state.gates).toEqual([1, 0]);

    // Rung right at the full stable's gate: nothing stirs.
    Object.assign(state.santa, { x: first.x, y: GATE_MOUTH.y + 10 });
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.events).toContain("bell");
    expect(state.escapes).toBe(0);
    expect(first.full).toBe(true);
    for (const deer of state.deer.slice(0, 3)) expect([deer.mode, deer.pen]).toEqual(["penned", 0]);

    // At the other, which has room yet, the one deer in it is off.
    for (let step = 0; step < 2 * SECOND; step++) stepRoundup(state);
    Object.assign(state.santa, { x: second.x, y: GATE_MOUTH.y + 10 });
    stepRoundup(state, { x: 0, y: 0, bell: true });
    expect(state.escapes).toBe(1);
    expect([state.deer[3].mode, state.deer[3].pen, state.deer[3].stall]).toEqual(["spooked", -1, -1]);
    expect(countPenned(state)).toBe(3);
  });

  it("may still lose a full stable to a belch, and opens its gate again when it does", () => {
    // Rigged, the belch empties every stable every time.
    const state = createRoundup({ seed: 2, level: 5, stables: 2, cookie: "always", hearts: 3 });
    Object.assign(state.level, { ledges: [], patches: [], props: [] });
    const [first] = state.level.pens;
    Object.assign(state.santa, { x: 160, y: 150 });
    state.deer.forEach((deer, index) => Object.assign(deer, { x: 60 + index * 14, y: 200, idle: 99 }));
    for (const deer of state.deer.slice(0, 3)) walkIn(state, deer, first.x);
    expect(first.full).toBe(true);
    const events = play(state, still, (run) => run.eaten > 0, 20);
    expect(names(events)).toContain("belch");
    expect(state.escapes).toBe(3);
    expect(first.full).toBe(false);
    for (let step = 0; step < SECOND; step++) stepRoundup(state);
    expect(state.gates[0]).toBe(0);
  });

  it("is filled one after the other by the autopilot, which walks the rest of the herd across to the next", () => {
    for (const [number, stables] of [
      [5, 2],
      [9, 3],
    ] as const) {
      for (let seed = 1; seed <= 3; seed++) {
        const state = createRoundup({ seed, level: number, stables, cookie: "never", hearts: 99 });
        play(state, (run) => herd(run, { bell: true }), isOver, 400);
        expect(state.mode, `seed ${seed} level ${number}`).toBe("cleared");
        const inEach = state.level.pens.map((_, index) => state.deer.filter((deer) => deer.pen === index).length);
        expect(inEach.reduce((sum, count) => sum + count)).toBe(state.deer.length);
        for (const [index, count] of inEach.entries()) {
          expect(count).toBeGreaterThan(0);
          expect(count).toBeLessThanOrEqual(state.level.pens[index].room);
        }
      }
    }
  });

  it("leads the herd in at whichever gate is open under the snowman's hat", () => {
    const state = twoStables();
    const [first, second] = state.level.pens;
    for (const deer of state.deer.slice(0, 3)) walkIn(state, deer, first.x);
    const [, , , late, last] = state.deer;
    state.hat = TUNING.hatSeconds;
    // At the full stable's gate nobody goes in...
    Object.assign(state.santa, { x: first.x, y: 46 });
    Object.assign(late, { x: first.x - 10, y: 58 });
    Object.assign(last, { x: first.x + 10, y: 58 });
    for (let step = 0; step < 2 * SECOND; step++) stepRoundup(state);
    expect(countPenned(state)).toBe(3);
    // ...and at the other they follow him straight in.
    state.hat = TUNING.hatSeconds;
    Object.assign(state.santa, { x: second.x, y: 46 });
    Object.assign(late, { x: second.x - 10, y: 58 });
    Object.assign(last, { x: second.x + 10, y: 58 });
    play(state, still, isOver, 6);
    expect(state.mode).toBe("cleared");
  });
});

describe("Reindeer Roundup picture", () => {
  it("draws a ledge as raised ground over a rock face, with steps at its ramp, and lifts a deer leaping off one", () => {
    const state = withWall("ramp");
    const screen = createScreen();
    state.camera = { x: 0, y: 0 };
    drawRoundup(screen, state);
    const at = (x: number, y: number) => screen.pixels[y * SCREEN_WIDTH + x];
    // Fresh snow on top, whiter than the yard; rock down its face and round its sides; packed snow on the steps.
    expect(at(64, 99)).toBe(WHITE);
    expect(at(64, 80)).not.toBe(WHITE);
    for (const x of [56, 60, 64, 100]) expect([UMBER, BROWN, INK]).toContain(at(x, LEDGE.bottom + 4));
    for (const x of [77, 80, 83]) expect([WHITE, ICE]).toContain(at(x, LEDGE.bottom + 4));
    expect(at(LEDGE.left - 1, 99)).toBe(UMBER);
    expect(at(LEDGE.right + 1, 99)).toBe(UMBER);
    // The same picture every frame: it is part of the ground.
    const first = [...screen.pixels];
    drawRoundup(screen, state);
    expect([...screen.pixels]).toEqual(first);

    // A deer in the middle of its leap is drawn a hand higher than one standing on the same spot.
    const [deer] = state.deer;
    Object.assign(deer, { x: 30, y: 126, facing: "down", moving: false });
    const head = () => {
      drawRoundup(screen, state);
      for (let y = 90; y < 126; y++) {
        for (let x = 22; x < 38; x++) if ([UMBER, BROWN].includes(at(x, y))) return y;
      }
      return -1;
    };
    const standing = head();
    deer.leap = { fromX: 30, fromY: 120, toX: 30, toY: 132, t: LEAP_SECONDS / 2 };
    expect(head()).toBe(standing - 8);
  });

  it("points at loose deer and open gates the screen has scrolled away from, whichever way they are", () => {
    const state = createRoundup({ seed: 2, level: 9, stables: 3, cookie: "never" });
    const [first, left, right] = state.level.pens;
    const screen = createScreen();
    /** How much of a colour shows in a strip down one edge of the picture, below the top line of news. */
    const count = (side: "left" | "right", shade: number) => {
      state.toasts = [];
      drawRoundup(screen, state);
      const from = side === "left" ? 0 : SCREEN_WIDTH - 7;
      let found = 0;
      for (let y = 11; y < VIEW_HEIGHT; y++) {
        for (let x = from; x < from + 7; x++) if (screen.pixels[y * SCREEN_WIDTH + x] === shade) found++;
      }
      return found;
    };
    /** Whether a pointer in that colour is at that edge: more of the colour than the yard has there without them. */
    const atEdge = (side: "left" | "right", shade: number) => {
      const pointed = count(side, shade);
      // Only a run in play has pointers.
      state.mode = "cleared";
      const plain = count(side, shade);
      state.mode = "play";
      return pointed > plain;
    };
    const top = (shade: number) => {
      state.toasts = [];
      drawRoundup(screen, state);
      return [...screen.pixels.slice(SCREEN_WIDTH * 2, SCREEN_WIDTH * 7)].includes(shade);
    };

    // At the left-hand end of the yard: the herd and two of the gates are all off to the right.
    state.camera = { x: 0, y: 0 };
    state.deer.forEach((deer, index) => Object.assign(deer, { x: right.x + index * 9 - 30, y: 70 }));
    expect(atEdge("right", RED)).toBe(true);
    expect(atEdge("right", GOLD)).toBe(true);
    expect(atEdge("left", RED)).toBe(false);

    // From the right-hand end, looking back: the herd is off to the left now, and so are the other gates.
    state.camera = { x: state.level.width - VIEW_WIDTH, y: 0 };
    state.deer.forEach((deer, index) => Object.assign(deer, { x: left.x + index * 9 - 30, y: 70 }));
    expect(atEdge("left", RED)).toBe(true);
    expect(atEdge("left", GOLD)).toBe(true);
    expect(atEdge("right", RED)).toBe(false);

    // A full stable is nowhere to go: no arrow for it.
    first.full = true;
    left.full = true;
    expect(atEdge("left", GOLD)).toBe(false);
    first.full = false;
    left.full = false;

    // Down the yard, the gates are above; the nearest is straight up, the others off to the side.
    state.camera = { x: 0, y: 60 };
    state.deer.forEach((deer, index) => Object.assign(deer, { x: 20 + index * 18, y: 130 }));
    expect(top(GOLD)).toBe(true);
    expect(atEdge("right", GOLD)).toBe(true);
    expect(atEdge("right", RED)).toBe(false);
  });

  it("colours the clock by the best medal still to be had", () => {
    const state = createRoundup({ seed: 3, cookie: "never" });
    const screen = createScreen();
    const { par } = state.level;
    /** The colours of the clock, at the right-hand end of the status strip. */
    const clock = () => {
      drawRoundup(screen, state);
      return new Set(screen.pixels.slice(SCREEN_WIDTH * VIEW_HEIGHT).filter((_, at) => at % SCREEN_WIDTH >= 140));
    };
    state.time = par.gold - 1;
    expect(clock().has(GOLD)).toBe(true);
    state.time = par.gold + 1;
    expect(clock().has(GOLD)).toBe(false);
    expect(clock().has(WHITE)).toBe(true);
    state.time = par.silver + 1;
    expect(clock().has(WHITE)).toBe(false);
    expect(clock().has(PEACH)).toBe(true);
  });

  it("draws every moment of a win and of a cookie gag in the series' colours, without leaving the screen", () => {
    const screen = createScreen();
    const lost = createRoundup({ seed: 7, cookie: "always", stage: "gate", hearts: 1 });
    const stocked = createRoundup({ seed: 5, carrots: 2, milk: true });
    stepRoundup(stocked, { x: 0, y: 0, bell: false, swap: true });
    stepRoundup(stocked, { x: 0, y: 0, bell: true });
    throwPickup(stocked, "milk");
    throwCookie(stocked, true);
    for (const state of [
      createRoundup({ seed: 3, cookie: "never" }),
      createRoundup({ seed: 7, cookie: "always", stage: "gate" }),
      lost,
      stocked,
    ]) {
      for (let step = 0; step < 60 * SECOND && !(state.mode !== "play" && state.ended > 2); step++) {
        stepRoundup(state, state.eaten === 0 && state.rigged ? NO_INPUT : herd(state, { bell: true }));
        if (step % 7 === 0) drawRoundup(screen, state, { best: 30, action: "BELL" });
      }
      drawRoundup(screen, state, { action: "BELL" });
      expect(screen.pixels).toHaveLength(SCREEN_WIDTH * SCREEN_HEIGHT);
      expect(Math.max(...screen.pixels)).toBeLessThan(SCREEN_PALETTE.length);
    }
    expect(SCREEN_HEIGHT).toBe(144);
  });

  it("keeps the gate and the full stable in view above the news of a win", () => {
    const state = createRoundup({ seed: 7, cookie: "never" });
    play(state, (run) => herd(run), isOver);
    for (let step = 0; step < 3 * SECOND; step++) stepRoundup(state);
    const without = createScreen();
    const withPanel = createScreen();
    const ended = state.ended;
    state.ended = 0;
    drawRoundup(without, state);
    state.ended = ended;
    drawRoundup(withPanel, state, { action: "BELL" });

    // The stable, its fence and its shut gate are untouched by the panel.
    const gateRows = SCREEN_WIDTH * (GATE_MOUTH.y + 10);
    expect([...withPanel.pixels.slice(0, gateRows)]).toEqual([...without.pixels.slice(0, gateRows)]);
    expect([...withPanel.pixels]).not.toEqual([...without.pixels]);
  });

  it("parks Santa's sleigh beside the first stable, and stacks presents beside the others", () => {
    const screen = createScreen();
    /** Whether any red shows above the top fence between two places along it, with the screen's corner at `left`. */
    const redBetween = (state: Roundup, from: number, to: number) => {
      state.toasts = [];
      state.camera = { x: clamp(from - 40, 0, state.level.width - VIEW_WIDTH), y: 0 };
      drawRoundup(screen, state);
      for (let y = 14; y < 34; y++) {
        for (let x = from; x < to; x++) {
          if (screen.pixels[y * SCREEN_WIDTH + x - state.camera.x] === RED) return true;
        }
      }
      return false;
    };
    const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
    for (const [number, stables] of [
      [1, 1],
      [3, 1],
      [9, 1],
      [5, 2],
      [9, 3],
    ] as const) {
      for (let seed = 1; seed <= 6; seed++) {
        const state = createRoundup({ seed, level: number, stables, cookie: "never" });
        const [first, ...others] = state.level.pens;
        // Something red stands just past one wall or the other of every stable: the sleigh, or a present.
        for (const pen of [first, ...others]) {
          const beside =
            redBetween(state, pen.x + 46, pen.x + 46 + 26) || redBetween(state, pen.x - 46 - 26, pen.x - 46);
          expect(beside, `seed ${seed} level ${number} stable at ${pen.x}`).toBe(true);
        }
      }
    }
  });
});
