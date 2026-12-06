// @vitest-environment happy-dom
import { herd } from "../../src/games/santa/reindeer-roundup/bot";
import { FEATS } from "../../src/games/santa/reindeer-roundup/feats";
import { DEER_KINDS } from "../../src/games/santa/reindeer-roundup/kinds";
import {
  createRunRecorder,
  replayRun,
  standingOf,
  startOptions,
  verifyRun,
} from "../../src/games/santa/reindeer-roundup/replay";
import {
  countSteps,
  decodeSteps,
  encodeSteps,
  MAX_RUN_STEPS,
  MAX_STEP_CODE,
  quantiseInput,
  readRunRecord,
  readRunSubmission,
  type RunRecord,
  stepCode,
  stepInput,
} from "../../src/games/santa/reindeer-roundup/run-record";
import {
  createRoundup,
  type Roundup,
  type RoundupInput,
  stepRoundup,
  treeInReach,
} from "../../src/games/santa/reindeer-roundup/sim";

const SECOND = 60;

/** Plays a game through a recorder until `records` levels have ended or the time runs out, and returns them. */
function record(state: Roundup, input: (state: Roundup) => RoundupInput, records: number, seconds = 600) {
  const kept: RunRecord[] = [];
  const recorder = createRunRecorder(state, { keep: true, send: (made) => kept.push(made), version: "1.2.3" });
  for (let step = 0; step < seconds * SECOND && kept.length < records; step++) recorder.step(input(state));
  return kept;
}

/** Walks Santa to the nearest cookie lying on the snow, to eat it. */
function greedy(state: Roundup): RoundupInput {
  const cookie = state.cookies.find(({ phase }) => phase === "rest");
  if (cookie == null) return { x: 0, y: 0, bell: false };
  const dx = cookie.x - state.santa.x;
  const dy = cookie.y - state.santa.y;
  const size = Math.max(1, Math.hypot(dx, dy));
  return { x: dx / size, y: dy / size, bell: false };
}

/** Goes for a present lying on the snow, strings any lights he has on the bare tree, and herds otherwise. */
function festive(state: Roundup): RoundupInput {
  const toward = (spot: { x: number; y: number }) => {
    const dx = spot.x - state.santa.x;
    const dy = spot.y - state.santa.y;
    const size = Math.max(1, Math.hypot(dx, dy));
    return { x: dx / size, y: dy / size, bell: false };
  };
  const present = state.pickups.find(({ kind, phase }) => kind === "present" && phase === "rest");
  if (present != null) return toward(present);
  const tree = state.level.props.find((prop) => prop.bare && !prop.lit);
  if (state.pocket.lights > 0 && tree != null) {
    if (state.tool !== "lights") return { x: 0, y: 0, bell: false, swap: true };
    return treeInReach(state) != null ? { x: 0, y: 0, bell: true } : toward(tree);
  }
  return herd(state, { bell: true, onward: true });
}

function codes(seed: number, count: number) {
  let value = seed;
  const list: number[] = [];
  let code = 0;
  for (let index = 0; index < count; index++) {
    value = (Math.imul(value, 1103515245) + 12345) | 0;
    // Mostly held, as a player holds a direction.
    if ((value >>> 8) % 7 === 0) code = (value >>> 12) % (MAX_STEP_CODE + 1);
    list.push(code);
  }
  return list;
}

/** Steps as a thumb on the pad gives them: small turns, changes of lean, stops, rocking back, now and then a bell. */
function thumb(seed: number, count: number) {
  let value = seed;
  const next = (below: number) => {
    value = (Math.imul(value, 1103515245) + 12345) | 0;
    return (value >>> 8) % below;
  };
  const list: number[] = [];
  let way = 0;
  let lean = 10;
  let before = 0;
  while (list.length < count) {
    const roll = next(10);
    let pad = 1 + (lean - 1) * 64 + way;
    if (roll < 5) {
      way = (way + [-2, -1, 1, 2][next(4)] + 64) % 64;
      pad = 1 + (lean - 1) * 64 + way;
    } else if (roll === 5) pad = 0;
    else if (roll === 6) pad = before;
    else if (roll === 7) {
      lean = 1 + next(10);
      pad = 1 + (lean - 1) * 64 + way;
    }
    const buttons = next(30) === 0 ? 2 : next(60) === 0 ? 1 : 0;
    const hold = roll === 8 ? 1 + next(400) : 1 + next(12);
    for (let index = 0; index < hold; index++) list.push(pad * 4 + (index === 0 ? buttons : 0));
    before = pad;
  }
  return list.slice(0, count);
}

describe("Reindeer Roundup run records: inputs", () => {
  it("encodes and decodes any run of steps", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const list of [codes(seed, 5000), thumb(seed, 5000)]) {
        const text = encodeSteps(list);
        expect(decodeSteps(text)).toEqual(list);
        expect(countSteps(text)).toBe(list.length);
      }
    }
  });

  it("writes a thumb's short small turns, stops and returns in a character each", () => {
    const list: number[] = [];
    const hold = (code: number, count: number) => list.push(...Array.from({ length: count }, () => code));
    const lean = 7;
    let way = 62;
    const pad = () => (1 + (lean - 1) * 64 + way) * 4;
    // The first run is written in full.
    hold(pad(), 30);
    for (let index = 0; index < 100; index++) {
      if (index % 4 === 0 || index % 4 === 1) {
        way = (way + [1, -2, 2, -1][index % 3] + 64) % 64;
        hold(pad(), 1 + (index % 8));
      } else if (index % 4 === 2) hold(0, 1 + (index % 8));
      else hold(pad(), 1 + (index % 16));
    }
    const text = encodeSteps(list);
    expect(text).toHaveLength(4 + 100);
    expect(decodeSteps(text)).toEqual(list);
  });

  it("encodes nothing as nothing", () => {
    expect(encodeSteps([])).toBe("");
    expect(decodeSteps("")).toEqual([]);
    expect(countSteps("")).toBe(0);
  });

  it("writes one very long hold in a handful of characters, up to the cap and no further", () => {
    const hold = Array.from({ length: MAX_RUN_STEPS }, () => 41);
    const text = encodeSteps(hold);
    expect(text.length).toBeLessThanOrEqual(8);
    expect(countSteps(text)).toBe(MAX_RUN_STEPS);
    expect(decodeSteps(text)).toHaveLength(MAX_RUN_STEPS);
    // One more step is over the cap.
    expect(countSteps(encodeSteps([...hold, 41]))).toBeUndefined();
    expect(countSteps(encodeSteps([...hold, 40]))).toBeUndefined();
    expect(decodeSteps(encodeSteps([...hold, 40]))).toBeUndefined();
  });

  it("refuses inputs it could not have written", () => {
    const good = encodeSteps([5, 5, 5, 9]);
    expect(good).toBe("w05u09");
    expect(countSteps(good)).toBe(4);
    // An unknown character, a run cut short, a step number past the last there is.
    expect(countSteps(`${good}!`)).toBeUndefined();
    expect(countSteps(good.slice(0, -1))).toBeUndefined();
    expect(countSteps("uzz")).toBeUndefined();
    // The same step in two runs in a row.
    expect(countSteps(encodeSteps([5]) + encodeSteps([5]))).toBeUndefined();
    // A turn with nothing to turn from, a return with nothing to return to.
    expect(countSteps("0")).toBeUndefined();
    expect(countSteps("u05W")).toBeUndefined();
    // A run written the long way when a short one fits: a stop in full, a count with a needless digit.
    expect(countSteps("u00")).toBeUndefined();
    expect(countSteps("m")).toBe(1);
    expect(countSteps("_05W0")).toBeUndefined();
    expect(countSteps("_050")).toBe(8);
    expect(countSteps("_05W1")).toBe(8 + 32);
  });

  it("keeps key presses exactly as they were, and rounds a touch to the nearest of 64 ways and ten leans", () => {
    const keys = [-1, 0, 1].flatMap((x) =>
      [-1, 0, 1].map((y) => (x !== 0 && y !== 0 ? { x: x * Math.SQRT1_2, y: y * Math.SQRT1_2 } : { x, y })),
    );
    for (const { x, y } of keys) {
      for (const bell of [false, true]) {
        for (const swap of [false, true]) {
          expect(quantiseInput({ x, y, bell, swap })).toEqual({ x, y, bell, swap });
        }
      }
    }
    for (let index = 0; index < 2000; index++) {
      const angle = index * 2.399963;
      const lean = 0.18 + ((index * 0.618034) % 1) * 0.82;
      const touch = { x: Math.cos(angle) * lean, y: Math.sin(angle) * lean, bell: false };
      const rounded = quantiseInput(touch);
      expect(Math.hypot(rounded.x - touch.x, rounded.y - touch.y)).toBeLessThan(0.05 + lean * 0.05);
      // Rounding again changes nothing: what is recorded is what was played.
      expect(quantiseInput(rounded)).toEqual(rounded);
      expect(stepInput(stepCode(rounded))).toEqual(rounded);
    }
    // Too slight a lean is none.
    expect(quantiseInput({ x: 0.04, y: 0, bell: false })).toEqual({ x: 0, y: 0, bell: false, swap: false });
  });
});

describe("Reindeer Roundup run records: replay", () => {
  it("replays levels the autopilot played, one after another, to the result they claimed", () => {
    const state = createRoundup({ seed: 20261206 });
    const kept = record(state, (run) => herd(run, { bell: true, onward: true }), 3);
    expect(kept.map((made) => [made.start.level, made.result.outcome])).toEqual([
      [1, "cleared"],
      [2, "cleared"],
      [3, "cleared"],
    ]);
    for (const made of kept) {
      expect(readRunRecord(JSON.parse(JSON.stringify(made)))).toEqual({ record: made });
      expect(verifyRun(made)).toMatchObject({ ok: true, differences: [] });
      // Well under 2 KB for a level.
      expect(JSON.stringify(made).length).toBeLessThan(2048);
      console.info(
        `level ${made.start.level}: ${made.steps} steps, inputs ${made.inputs.length} characters, record ${JSON.stringify(made).length} bytes`,
      );
    }
    // Each level picks up where the last left off.
    expect(kept[1].start).toMatchObject({ score: kept[0].result.score, luck: kept[0].result.luck });
    expect(kept[2].start).toMatchObject({ score: kept[1].result.score, luck: kept[1].result.luck });
  });

  it("keeps a level played on the keys to a few hundred bytes for each minute of it", () => {
    // The autopilot, as someone on the keys would play it: eight ways, a decision every tenth of a second.
    let held: RoundupInput = { x: 0, y: 0, bell: false };
    const keys = (run: Roundup): RoundupInput => {
      const wanted = herd(run, { bell: true, onward: true });
      if (run.tick % 6 !== 0) return { ...held, bell: wanted.bell };
      const x = Math.abs(wanted.x) > 0.38 ? Math.sign(wanted.x) : 0;
      const y = Math.abs(wanted.y) > 0.38 ? Math.sign(wanted.y) : 0;
      const diagonal = x !== 0 && y !== 0 ? Math.SQRT1_2 : 1;
      held = { x: x * diagonal, y: y * diagonal, bell: false };
      return { ...held, bell: wanted.bell };
    };
    const kept = record(createRoundup({ seed: 20261206 }), keys, 3);
    expect(kept).toHaveLength(3);
    for (const made of kept) {
      expect(verifyRun(made).ok).toBe(true);
      // A quarter of a byte for each step or so: a minute's play is under a kilobyte.
      expect(JSON.stringify(made).length).toBeLessThan(300 + made.steps * 0.3);
      console.info(`keys, level ${made.start.level}: ${made.steps} steps, record ${JSON.stringify(made).length} bytes`);
    }
  });

  it("needs the run's luck to replay a level played straight on from another", () => {
    const state = createRoundup({ seed: 77 });
    const [, second] = record(state, (run) => herd(run, { bell: true, onward: true }), 2);
    expect(second.start.luck).not.toBe(second.seed);
    expect(verifyRun(second).ok).toBe(true);
    // Started from the seed instead, as a level picked up on another visit is, it is another level.
    const fresh = { ...second, start: { ...second.start, luck: second.seed } };
    expect(verifyRun(fresh).ok).toBe(false);
  });

  it("replays presents opened and lights strung, and carries the lights from one level into the next", () => {
    const state = createRoundup({ seed: 20261206, lights: 2, tool: "lights" });
    const seen = { present: 0, lights: 0 };
    const kept = record(
      state,
      (run) => {
        // What the step before this one did.
        if (run.events.includes("present")) seen.present++;
        if (run.events.includes("lights")) seen.lights++;
        return festive(run);
      },
      3,
    );
    expect(kept).toHaveLength(3);
    expect(seen.present).toBeGreaterThan(0);
    expect(seen.lights).toBe(2);
    for (const made of kept) {
      expect(readRunRecord(JSON.parse(JSON.stringify(made)))).toEqual({ record: made });
      expect(verifyRun(made)).toMatchObject({ ok: true, differences: [] });
    }
    // One string on the first yard's tree, the other carried on in hand and strung on the second's.
    const [first, second] = kept;
    expect(first.start).toMatchObject({ lights: 2, tool: "lights" });
    expect(first.result).toMatchObject({ lights: 1, tool: "lights" });
    expect(second.start).toMatchObject({ lights: 1, tool: "lights", score: first.result.score });
    expect(second.result).toMatchObject({ lights: 0, tool: "bell" });

    // Without the lights it claims to have started with, the level does not come out the same.
    expect(verifyRun({ ...first, start: { ...first.start, lights: 0, tool: "bell" } }).ok).toBe(false);
    // And a record has to say how many he had, within reason.
    expect(readRunRecord({ ...first, start: { ...first.start, lights: 10 } })).toEqual({ error: "start.lights" });
    expect(readRunRecord({ ...first, result: { ...first.result, lights: -1 } })).toEqual({ error: "result.lights" });
    const { lights: _lights, ...bare } = first.start;
    expect(readRunRecord({ ...first, start: bare })).toEqual({ error: "start" });
  });

  it("puts in Santa's hand only what is in his pocket", () => {
    expect(createRoundup({ seed: 1, tool: "lights" }).tool).toBe("bell");
    expect(createRoundup({ seed: 1, tool: "carrot" }).tool).toBe("bell");
    expect(createRoundup({ seed: 1, tool: "lights", lights: 1 }).tool).toBe("lights");
    expect(createRoundup({ seed: 1, tool: "carrot", carrots: 1 }).tool).toBe("carrot");
  });

  it("leaves the run's luck and Santa's pockets alone while the card for a cleared level is up", () => {
    // The next level's record has to start exactly where this one's ended, however long the card was read.
    const state = createRoundup({ seed: 20261206 });
    const [made] = record(state, (run) => herd(run, { bell: true }), 1);
    expect(state.mode).toBe("cleared");
    for (let step = 0; step < 60 * SECOND; step++) {
      stepRoundup(state, { x: step % 3 === 0 ? 1 : -1, y: 0.5, bell: false, swap: step % 7 === 0 });
    }
    expect(standingOf(state)).toEqual(made.result);
  });

  it("replays a level lost to a cookie", () => {
    const state = createRoundup({ seed: 5, hearts: 1 });
    const [lost] = record(state, greedy, 1);
    expect(lost.result).toMatchObject({ outcome: "over", reason: "cookies", hearts: 0, medal: null });
    expect(readRunRecord(lost)).toEqual({ record: lost });
    expect(verifyRun(lost)).toMatchObject({ ok: true, differences: [] });
  });

  it("gives the same result whatever achievements and herd book the device has", () => {
    const state = createRoundup({ seed: 31 });
    const [made] = record(state, (run) => herd(run, { bell: true }), 1);
    const steps = decodeSteps(made.inputs) ?? [];
    const seasoned = createRoundup({
      ...startOptions(made),
      feats: FEATS.map(({ id }) => id),
      book: DEER_KINDS.map(({ id }) => id),
    });
    for (const code of steps) stepRoundup(seasoned, stepInput(code));
    expect(seasoned.score).toBe(made.result.score);
    expect(seasoned.seed).toBe(made.result.luck);
    expect(replayRun(made)).toMatchObject({ ...made.result, steps: made.steps });
  });

  it("finds a record tampered with", () => {
    const state = createRoundup({ seed: 20261206 });
    const [made] = record(state, (run) => herd(run, { bell: true }), 1);
    const richer = { ...made, result: { ...made.result, score: made.result.score + 100 } };
    expect(verifyRun(richer).ok).toBe(false);
    expect(verifyRun(richer).differences.join()).toMatch(/score: claimed/);

    const quicker = { ...made, result: { ...made.result, medal: made.result.medal === "gold" ? "silver" : "gold" } };
    expect(verifyRun(quicker as RunRecord).ok).toBe(false);

    // One input changed: the first step turned round.
    const steps = decodeSteps(made.inputs) ?? [];
    const turned = encodeSteps([stepCode({ x: 0, y: -1, bell: true }), ...steps.slice(1)]);
    expect(turned).not.toBe(made.inputs);
    expect(verifyRun({ ...made, inputs: turned }).ok).toBe(false);

    expect(verifyRun({ ...made, seed: made.seed + 1 }).ok).toBe(false);

    // Inputs that end the level early, or that leave it unfinished, are caught too.
    expect(verifyRun({ ...made, inputs: encodeSteps(steps.slice(0, -60)), steps: made.steps - 60 }).ok).toBe(false);
    const padded = encodeSteps([...steps, ...Array.from({ length: 30 }, () => 0)]);
    expect(verifyRun({ ...made, inputs: padded, steps: made.steps + 30 }).differences.join()).toMatch(/steps:/);
  });
});

describe("Reindeer Roundup run records: the recorder", () => {
  it("keeps nothing when told not to, and still rounds the pad", () => {
    const state = createRoundup({ seed: 3 });
    const sent: RunRecord[] = [];
    const recorder = createRunRecorder(state, { keep: false, send: (made) => sent.push(made) });
    const twin = createRoundup({ seed: 3 });
    for (let step = 0; step < 600; step++) {
      const input = { x: Math.cos(step / 40) * 0.77, y: Math.sin(step / 31) * 0.63, bell: step % 97 === 0 };
      recorder.step(input);
      stepRoundup(twin, quantiseInput(input));
    }
    expect(sent).toEqual([]);
    expect(state.santa).toEqual(twin.santa);
  });

  it("keeps no record of a level longer than the longest kept", () => {
    const state = createRoundup({ seed: 8, cookie: "never" });
    const sent: RunRecord[] = [];
    const recorder = createRunRecorder(state, { keep: true, send: (made) => sent.push(made) });
    for (let step = 0; step <= MAX_RUN_STEPS; step++) recorder.step({ x: 0, y: 0, bell: false });
    // Then every deer in at once, as the playtest key does.
    const [pen] = state.level.pens;
    for (const deer of state.deer) Object.assign(deer, { x: pen.x, y: 33, hurry: 0 });
    for (let step = 0; step < 120 && state.mode === "play"; step++) recorder.step({ x: 0, y: 0, bell: false });
    expect(state.mode).toBe("cleared");
    expect(sent).toEqual([]);
  });

  it("never lets a failing send break the game", () => {
    const state = createRoundup({ seed: 20261206 });
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const recorder = createRunRecorder(state, {
      keep: true,
      send: () => {
        throw new Error("no room");
      },
    });
    for (let step = 0; step < 300 * SECOND && state.mode === "play"; step++) recorder.step(herd(state));
    expect(state.mode).toBe("cleared");
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
  });

  it("sends records that pass the shape check with an id and a device", () => {
    const state = createRoundup({ seed: 20261206 });
    const [made] = record(state, (run) => herd(run), 1);
    expect(readRunSubmission({ id: "abcdefgh12", device: "device-0001", record: made })).toEqual({
      submission: { id: "abcdefgh12", device: "device-0001", record: made },
    });
    expect(readRunSubmission({ id: "short", device: "device-0001", record: made })).toEqual({ error: "id" });
    expect(readRunSubmission({ id: "abcdefgh12", device: "device-0001", record: { ...made, extra: 1 } })).toEqual({
      error: "record",
    });
    expect(readRunRecord({ ...made, steps: made.steps + 1 })).toEqual({ error: "inputs" });
    expect(readRunRecord({ ...made, daily: "2026-13-01" })).toEqual({ error: "daily" });
    expect(readRunRecord({ ...made, result: { ...made.result, score: made.start.score - 1 } })).toEqual({
      error: "result.score",
    });
    expect(readRunRecord({ ...made, result: { ...made.result, reason: "cookies" } })).toEqual({
      error: "result.reason",
    });
  });
});
