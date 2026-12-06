// @vitest-environment happy-dom
import { herd } from "../../src/games/santa/reindeer-roundup/bot";
import { createReindeerRoundup, dailySeed } from "../../src/games/santa/reindeer-roundup/mission";
import { verifyRun } from "../../src/games/santa/reindeer-roundup/replay";
import type { RunRecord } from "../../src/games/santa/reindeer-roundup/run-record";
import type { Roundup } from "../../src/games/santa/reindeer-roundup/sim";

const sent: RunRecord[] = [];

// As a build with the flag set: records go to the queue, caught here instead.
vi.mock("../../src/games/santa/reindeer-roundup/run-uploads", () => ({
  RUN_UPLOADS: true,
  queueRun: (record: RunRecord) => sent.push(record),
}));

function play(query = "", mode = "new", levels = 1, seconds = 600, saved?: Record<string, unknown>) {
  let text = saved == null ? undefined : JSON.stringify(saved);
  const game = createReindeerRoundup({
    save: { read: () => text, write: (next) => void (text = next) },
    today: () => "2026-12-06",
  });
  const run = game.start({ mode, again: false, seed: 4242, playtest: new URLSearchParams(query) });
  const state = run.inspect?.() as Roundup;
  const before = sent.length;
  for (let step = 0; step < 60 * seconds && sent.length - before < levels; step++) {
    const input = herd(state, { bell: true, onward: true });
    run.step({ x: input.x, y: input.y, action: input.bell, second: input.swap === true });
  }
  return Object.assign(sent.slice(before), { cleared: state.cleared });
}

describe("Reindeer Roundup mission records", () => {
  beforeEach(() => void (sent.length = 0));

  it("records each level played and cleared, ready to replay", () => {
    const records = play("", "new", 2);
    expect(records).toHaveLength(2);
    expect(records.map((made) => [made.seed, made.start.level, made.daily])).toEqual([
      [4242, 1, null],
      [4242, 2, null],
    ]);
    for (const made of records) expect(verifyRun(made).ok).toBe(true);
  });

  it("starts a level picked up from a save with what the save had: the score, the hearts and the pockets", () => {
    const [made] = play("", "continue", 1, 600, {
      level: 2,
      seed: 4242,
      score: 900,
      hearts: 2,
      carrots: 1,
      milk: true,
      lights: 1,
      furthest: 2,
    });
    expect(made).toMatchObject({
      seed: 4242,
      // The luck starts from the seed again, and the bell is in hand, on a visit of its own.
      start: { level: 2, score: 900, hearts: 2, carrots: 1, milk: true, lights: 1, tool: "bell", luck: 4242 },
    });
    expect(verifyRun(made).ok).toBe(true);
  });

  it("marks the daily yard with its day", () => {
    const [made] = play("", "daily");
    expect(made).toMatchObject({ seed: dailySeed("2026-12-06"), daily: "2026-12-06", start: { level: 1, score: 0 } });
    expect(verifyRun(made).ok).toBe(true);
  });

  it("never records a playtest", () => {
    for (const query of ["seed=5", "level=2", "cookie=never"]) {
      const records = play(query, "new", 1, 120);
      // A level was cleared, and nothing was kept of it.
      expect(records.cleared, query).toBeGreaterThan(0);
      expect([...records], query).toEqual([]);
    }
  });
});
