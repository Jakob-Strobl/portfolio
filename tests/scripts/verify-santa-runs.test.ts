// @vitest-environment happy-dom
import { report, rowsOf, type RunRow, verdictSql, verifyRows } from "../../scripts/verify-santa-runs";
import { herd } from "../../src/games/santa/reindeer-roundup/bot";
import { dailySeed } from "../../src/games/santa/reindeer-roundup/mission";
import { createRunRecorder } from "../../src/games/santa/reindeer-roundup/replay";
import type { RunRecord } from "../../src/games/santa/reindeer-roundup/run-record";
import { createRoundup, type Roundup, type RoundupOptions, TUNING } from "../../src/games/santa/reindeer-roundup/sim";

const VERSION = "2.0.0";
const DEVICE = "f".repeat(32);

/** Plays a game with the autopilot until `levels` levels have ended, and returns their records. */
function play(options: RoundupOptions, levels: number, daily: string | null = null, steer = autopilot) {
  const state = createRoundup(options);
  const kept: RunRecord[] = [];
  const recorder = createRunRecorder(state, { keep: true, version: VERSION, daily, send: (made) => kept.push(made) });
  for (let step = 0; step < 60 * 900 && kept.length < levels; step++) recorder.step(steer(state));
  return kept;
}

function autopilot(state: Roundup) {
  return herd(state, { bell: true, onward: true });
}

/** Walks Santa onto the nearest cookie, to lose a heart to it. */
function greedy(state: Roundup) {
  const cookie = state.cookies.find(({ phase }) => phase === "rest");
  if (cookie == null) return { x: 0, y: 0, bell: false };
  const size = Math.max(1, Math.hypot(cookie.x - state.santa.x, cookie.y - state.santa.y));
  return { x: (cookie.x - state.santa.x) / size, y: (cookie.y - state.santa.y) / size, bell: false };
}

let id = 0;
/** A record as the database would hold it. */
function row(record: RunRecord, change: Partial<RunRow> = {}): RunRow {
  const { outcome, reason, score, medal, ...end } = record.result;
  id++;
  return {
    id,
    mission: record.mission,
    version: record.version,
    seed: record.seed,
    level: record.start.level,
    daily: record.daily,
    device: DEVICE,
    start_state: JSON.stringify(record.start),
    inputs: record.inputs,
    steps: record.steps,
    outcome,
    reason,
    score,
    medal,
    end_state: JSON.stringify(end),
    status: "unverified",
    ...change,
  };
}

const statuses = (rows: RunRow[]) => verifyRows(rows, VERSION).map(({ status }) => status);

describe("verify-santa-runs", () => {
  const run = play({ seed: 515 }, 3);

  it("verifies a run's levels played one after another", () => {
    expect(run.map((made) => made.start.level)).toEqual([1, 2, 3]);
    expect(statuses(run.map((made) => row(made)))).toEqual(["verified", "verified", "verified"]);
  });

  it("verifies a level picked up on a later visit, and a level started over after one was lost", () => {
    const [first] = run;
    const { score, hearts, carrots, milk, lights } = first.result;
    // CONTINUE: the next level, from the save, with the luck back at the seed.
    const [picked] = play({ seed: 515, level: 2, score, hearts, carrots, milk, lights }, 1);
    expect(picked.start.luck).toBe(515);
    expect(statuses([row(first), row(picked)])).toEqual(["verified", "verified"]);

    const [lost] = play({ seed: 77 }, 1, null, greedy);
    expect(lost.result.outcome).toBe("over");
    const [again] = play({ seed: 77 }, 1);
    expect(statuses([row(lost), row(again)])).toEqual(["verified", "verified"]);
  });

  it("takes a level started over a heart down, and holds the next to the hearts and pockets the last one left", () => {
    // Level 1 again after an attempt given up with a heart lost: the attempt left no record, and he is a heart down.
    const [hurt] = play({ seed: 303, hearts: TUNING.hearts - 1 }, 1);
    expect(hurt.start).toMatchObject({ level: 1, hearts: TUNING.hearts - 1, luck: 303 });
    const { score, hearts, carrots, milk, lights } = hurt.result;
    expect(hearts).toBeLessThan(TUNING.hearts);
    const next = (change: Partial<RoundupOptions> = {}) =>
      play({ seed: 303, level: 2, score, hearts, carrots, milk, lights, ...change }, 1)[0];
    expect(statuses([row(hurt), row(next())])).toEqual(["verified", "verified"]);

    // Played honestly, from a start nobody reached: a heart from nowhere, a string of lights nobody was given.
    for (const [change, what] of [
      [{ hearts: hearts + 1 }, "hearts"],
      [{ lights: lights + 1 }, "lights"],
    ] as const) {
      const verdicts = verifyRows([row(hurt), row(next(change))], VERSION);
      expect(verdicts.map(({ status }) => status)).toEqual(["verified", "rejected"]);
      expect(verdicts[1].note).toBe(`chain: starts with another ${what} than the last level left`);
    }

    // A daily yard keeps nothing between attempts, a lost heart included: it starts with them all.
    const day = "2026-12-06";
    const [daily] = play({ seed: dailySeed(day), hearts: TUNING.hearts - 1 }, 1, day);
    expect(verifyRows([row(daily)], VERSION)[0].note).toBe("chain: daily: level 1 must start with nothing");
  });

  it("rejects a record whose replay does not give what it claims, and anything that follows it", () => {
    const rows = run.map((made) => row(made));
    rows[1].score += 500;
    const verdicts = verifyRows(rows, VERSION);
    expect(verdicts.map(({ status }) => status)).toEqual(["verified", "rejected", "rejected"]);
    expect(verdicts[1].note).toMatch(/^replay: score: claimed/);
    expect(verdicts[2].note).toBe(`chain: follows rejected #${rows[1].id}`);
  });

  it("rejects a level that starts from nowhere, even if it replays", () => {
    // Played honestly, from a start nobody reached: level 4 with a fortune.
    const [made] = play({ seed: 515, level: 4, score: 90_000 }, 1);
    const verdicts = verifyRows([row(run[0]), row(made)], VERSION);
    expect(verdicts.map(({ status }) => status)).toEqual(["verified", "rejected"]);
    expect(verdicts[1].note).toMatch(/^chain: level 4 does not follow level 1/);
    expect(verifyRows([row(made)], VERSION)[0].note).toBe("chain: no record before level 4");
  });

  it("follows a chain from rows checked before, which it leaves alone", () => {
    const rows = run.map((made) => row(made));
    rows[0].status = "verified";
    const verdicts = verifyRows(rows, VERSION);
    expect(verdicts.map((verdict) => [verdict.id, verdict.status])).toEqual([
      [rows[1].id, "verified"],
      [rows[2].id, "verified"],
    ]);
    rows[0].status = "rejected";
    expect(statuses(rows)).toEqual(["rejected", "rejected"]);
  });

  it("checks a daily yard is that day's, from level 1 with nothing", () => {
    const day = "2026-12-06";
    const daily = play({ seed: dailySeed(day) }, 2, day);
    expect(statuses(daily.map((made) => row(made)))).toEqual(["verified", "verified"]);
    const [elsewhere] = play({ seed: 4 }, 1, day);
    expect(verifyRows([row(elsewhere)], VERSION)[0].note).toBe(`chain: daily: the seed is not ${day}'s`);
    // The second level alone has nothing before it.
    expect(verifyRows([row(daily[1])], VERSION)[0].note).toBe("chain: daily: nothing before level 2");
  });

  it("leaves records from another version for that version's checkout, and waits on them", () => {
    const rows = run.map((made) => row(made));
    rows[0].version = "1.9.0";
    const verdicts = verifyRows(rows, VERSION);
    expect(verdicts.map(({ status }) => status)).toEqual(["other-version", "waiting", "waiting"]);
    expect(report(verdicts).join("\n")).toMatch(/1 from 1\.9\.0: check out the v1\.9\.0 tag/);
    // Nothing is written for them.
    expect(verdictSql(verdicts, new Date("2026-12-06T00:00:00Z"))).not.toMatch(/UPDATE/);
  });

  it("writes SQL that marks only unverified rows, with notes quoted, and clears old daily counts", () => {
    const rows = run.slice(0, 2).map((made) => row(made));
    rows[1].mission = "it's-not-a-mission";
    const sql = verdictSql(verifyRows(rows, VERSION), new Date("2026-12-06T08:00:00Z"));
    expect(sql).toContain(
      `UPDATE santa_runs SET status = 'verified', note = NULL, verified_at = '2026-12-06T08:00:00.000Z' WHERE id = ${rows[0].id} AND status = 'unverified';`,
    );
    expect(sql).toContain(`SET status = 'rejected', note = 'malformed: mission'`);
    expect(sql).toContain("DELETE FROM santa_run_quota WHERE day < '2026-12-04';");
  });

  it("reads wrangler's JSON export as well as a plain list of rows", () => {
    const rows = [row(run[0])];
    expect(rowsOf(rows)).toEqual(rows);
    expect(rowsOf([{ results: rows, success: true, meta: {} }])).toEqual(rows);
    expect(() => rowsOf({})).toThrow();
  });
});
