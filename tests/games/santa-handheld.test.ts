import { DEFAULT_LEVELS, type Levels, type Note } from "../../src/games/santa/audio";
import {
  createHandheld,
  type HandheldOptions,
  readLevels,
  SOUND_PAGE,
  soundState,
} from "../../src/games/santa/handheld";
import { SANTA_MISSION_COUNT, SANTA_MISSION_DAYS, SANTA_MISSIONS } from "../../src/games/santa/missions";
import { herd } from "../../src/games/santa/reindeer-roundup/bot";
import { dailySeed } from "../../src/games/santa/reindeer-roundup/mission";
import { ROUNDUP_MUSIC } from "../../src/games/santa/reindeer-roundup/music";
import { quantiseInput } from "../../src/games/santa/reindeer-roundup/run-record";
import {
  createRoundup,
  NO_INPUT,
  type Roundup,
  type RoundupInput,
  type RoundupOptions,
  stepRoundup,
} from "../../src/games/santa/reindeer-roundup/sim";
import { DARK, LIGHT, RED } from "../../src/games/santa/screen";

const IDLE = { x: 0, y: 0, action: false, second: false };
const PRESS = { x: 0, y: 0, action: true, second: false };

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

function handheld(options: Partial<HandheldOptions> = {}) {
  return createHandheld({ mission: "reindeer-roundup", seed: () => 3, ...options });
}

/** The inputs that clear a level on a seed, worked out on a copy of the rules. `wait` stands still first. */
function clearingInputs(options: RoundupOptions, wait = 0) {
  const state = createRoundup(options);
  const inputs = [];
  while (state.mode === "play") {
    const input: RoundupInput = inputs.length < wait * 60 ? NO_INPUT : herd(state);
    inputs.push({ x: input.x, y: input.y, action: input.bell, second: false });
    // As the mission rounds the pad before the rules see it.
    stepRoundup(state, quantiseInput(input));
  }
  return { inputs, time: state.time, score: state.score, eaten: state.eaten, escapes: state.escapes };
}

const SAVE = "santas-mission:save:reindeer-roundup";
const SOUND = "santas-mission:sound";

describe("Santa handheld", () => {
  it("opens on the title of the mission it was given, and starts on the action button", () => {
    const game = handheld();
    expect(game.phase()).toBe("title");
    expect(game.mission()).toBe("reindeer-roundup");
    expect(game.awaitsStart()).toBe(true);
    expect(game.isLive()).toBe(false);
    expect(game.menu()).toEqual([{ id: "new", label: "START" }]);

    game.step(PRESS);
    expect(game.phase()).toBe("run");
    expect(game.isLive()).toBe(true);
    expect(game.awaitsStart()).toBe(false);
  });

  it("lets a mission be picked on the title, and won't start one that hasn't shipped", () => {
    const game = handheld();
    game.step({ x: 1, y: 0, action: false, second: false });
    expect(game.slot()).toBe(2);
    // Holding the pad over moves one slot, not one a frame.
    game.step({ x: 1, y: 0, action: false, second: false });
    expect(game.slot()).toBe(2);
    expect(game.mission()).toBeUndefined();
    expect(game.menu()).toEqual([]);

    game.step(PRESS);
    expect(game.phase()).toBe("title");
    game.restart();
    expect(game.phase()).toBe("title");

    game.step(IDLE);
    game.step({ x: -1, y: 0, action: false, second: false });
    expect(game.slot()).toBe(1);
    game.step(IDLE);
    game.step({ x: -1, y: 0, action: false, second: false });
    // The picker wraps round the five.
    expect(game.slot()).toBe(SANTA_MISSION_COUNT);
    game.draw();
  });

  it("lists every shipped mission once, numbered in order from 1", () => {
    expect(SANTA_MISSIONS.map(({ number }) => number)).toEqual(SANTA_MISSIONS.map((_, index) => index + 1));
    expect(SANTA_MISSIONS.length).toBeLessThanOrEqual(SANTA_MISSION_COUNT);
    expect(SANTA_MISSIONS[0].id).toBe("reindeer-roundup");
  });

  it("says which day of the calendar each mission still to come opens on", () => {
    expect(SANTA_MISSION_DAYS).toEqual([5, 10, 15, 20, 25]);
    // Each slot still wrapped names a day of its own, so no two of their screens are the same.
    const game = handheld();
    const screens = new Set<string>();
    for (let slot = 2; slot <= SANTA_MISSION_COUNT; slot++) {
      game.step({ x: 1, y: 0, action: false, second: false });
      game.step(IDLE);
      expect(game.slot()).toBe(slot);
      expect(game.mission()).toBeUndefined();
      game.draw();
      // The snow falls behind the words; the words are in the darker shades.
      screens.add([...game.screen.pixels].map((shade) => (shade === DARK || shade === RED ? shade : 0)).join(""));
    }
    expect(screens.size).toBe(SANTA_MISSION_COUNT - 1);
  });

  it("restarts at once from the middle of a run, with the same yard as it began", () => {
    const game = handheld();
    game.restart();
    for (let step = 0; step < 120; step++) game.step({ x: 1, y: 1, action: false, second: false });
    game.draw();
    const moved = [...game.screen.pixels];

    game.restart();
    expect(game.phase()).toBe("run");
    expect(game.isLive()).toBe(true);
    game.step(IDLE);
    game.draw();
    const fresh = [...game.screen.pixels];
    expect(fresh).not.toEqual(moved);

    // The same seed and no input: the same first frame as a brand new handheld.
    const other = handheld();
    other.restart();
    other.step(IDLE);
    other.draw();
    expect([...other.screen.pixels]).toEqual(fresh);
  });

  it("clears a level: says so once, keeps the progress, and opens the next yard on the action button", () => {
    const storage = memoryStorage();
    const onAnnounce = vi.fn();
    const play = vi.fn();
    const game = handheld({ storage, onAnnounce, play, playtest: new URLSearchParams("cookie=never") });
    const { inputs, score } = clearingInputs({ seed: 3, cookie: "never" });

    game.restart();
    expect(JSON.parse(storage.items.get(SAVE)!)).toMatchObject({ level: 1, seed: 3, score: 0 });
    for (const input of inputs) game.step(input);
    expect((game.inspect() as Roundup).mode).toBe("cleared");
    expect(game.outcome()).toBeUndefined();
    expect(onAnnounce).toHaveBeenCalledTimes(1);
    expect(onAnnounce).toHaveBeenCalledWith(
      expect.stringMatching(/^Level 1 cleared in \d:\d\d: a \w+ medal\. Score \d+/),
    );
    const kept = JSON.parse(storage.items.get(SAVE)!);
    expect(kept).toMatchObject({ level: 2, seed: 3, score, best: score, furthest: 2 });
    expect(kept.medals["1"]).toMatch(/gold|silver|bronze/);
    expect(play).toHaveBeenCalled();

    // The card has to be seen before the bell opens the next yard.
    game.step(PRESS);
    expect((game.inspect() as Roundup).level.number).toBe(1);
    expect(game.isLive()).toBe(true);
    for (let step = 0; step < 60; step++) game.step(IDLE);
    expect(game.awaitsStart()).toBe(true);
    expect(game.isLive()).toBe(false);
    game.draw();
    game.step(PRESS);
    expect((game.inspect() as Roundup).level.number).toBe(2);
    expect((game.inspect() as Roundup).score).toBe(score);
    expect(game.isLive()).toBe(true);
  });

  it("picks a saved run up where it left off, or starts over, from a menu on the title", () => {
    const storage = memoryStorage();
    storage.setItem(SAVE, JSON.stringify({ level: 4, seed: 11, score: 900, best: 1500, furthest: 6, medals: {} }));
    const game = handheld({ storage, seed: () => 77 });
    expect(game.menu()).toEqual([
      { id: "continue", label: "CONTINUE LEVEL 4" },
      { id: "new", label: "NEW GAME" },
      { id: "daily", label: "DAILY YARD" },
      { id: "records", label: "RECORDS", page: true },
      // The handheld's own line, under the mission's.
      { id: "sound", label: "SOUND", page: true },
    ]);
    game.draw();

    // A plain press continues: the same run's fourth yard, with the score it had.
    game.step(PRESS);
    let state = game.inspect() as Roundup;
    expect(state).toMatchObject({ run: 11, score: 900 });
    expect(state.level.number).toBe(4);
    // Restarting mid-level starts that level over, not the run.
    for (let step = 0; step < 30; step++) game.step({ x: 1, y: 0, action: false, second: false });
    game.restart();
    state = game.inspect() as Roundup;
    expect(state).toMatchObject({ run: 11, score: 900, tick: 0 });
    expect(state.level.number).toBe(4);

    // Down one line on a fresh title is a new game: the first yard of a new run. The records stay.
    const fresh = handheld({ storage, seed: () => 77 });
    fresh.step({ x: 0, y: 1, action: false, second: false });
    expect(fresh.picked()).toBe(1);
    fresh.step({ x: 0, y: 1, action: true, second: false });
    state = fresh.inspect() as Roundup;
    expect(state).toMatchObject({ run: 77, score: 0 });
    expect(state.level.number).toBe(1);
    expect(JSON.parse(storage.items.get(SAVE)!)).toMatchObject({ level: 1, seed: 77, best: 1500, furthest: 6 });
    // And restarting that is still the new run, not another new one.
    fresh.restart();
    expect((fresh.inspect() as Roundup).run).toBe(77);
  });

  it("opens the achievements from the title's menu, scrolls them with the pad, and closes them on a button", () => {
    const storage = memoryStorage();
    storage.setItem(SAVE, JSON.stringify({ level: 1, best: 800, furthest: 3, feats: ["roundup"], herd: ["plain"] }));
    const game = handheld({ storage });
    expect(game.menu().map(({ id }) => id)).toEqual(["new", "daily", "records", "sound"]);

    // Down to the records, and in.
    for (let line = 0; line < 2; line++) {
      game.step({ ...IDLE, y: 1 });
      game.step(IDLE);
    }
    expect(game.picked()).toBe(2);
    game.step(PRESS);
    expect(game.page()).toBe("records");
    expect(game.phase()).toBe("title");
    expect(game.awaitsStart()).toBe(true);
    game.draw();
    const top = [...game.screen.pixels];

    for (let step = 0; step < 30; step++) game.step({ ...IDLE, y: 1 });
    game.draw();
    expect([...game.screen.pixels]).not.toEqual(top);
    // However long the pad is held, it stops at the bottom, and comes back up.
    for (let step = 0; step < 600; step++) game.step({ ...IDLE, y: 1 });
    game.draw();
    const bottom = [...game.screen.pixels];
    for (let step = 0; step < 60; step++) game.step({ ...IDLE, y: 1 });
    game.draw();
    expect([...game.screen.pixels]).toEqual(bottom);
    for (let step = 0; step < 600; step++) game.step({ ...IDLE, y: -1 });
    game.draw();
    expect([...game.screen.pixels]).toEqual(top);

    game.step({ ...IDLE, second: true });
    expect(game.page()).toBeUndefined();
    expect(game.picked()).toBe(2);
    // Round to START again, past the sound, and the game begins.
    game.step({ ...IDLE, y: 1 });
    game.step(IDLE);
    game.step({ ...IDLE, y: 1 });
    game.step(PRESS);
    expect(game.phase()).toBe("run");
  });

  it("keeps an achievement once it is earned, and has only a start to show a new player", () => {
    const storage = memoryStorage();
    const game = handheld({ storage });
    expect(game.menu()).toEqual([{ id: "new", label: "START" }]);
    game.step(PRESS);
    // The playtest key that knocks the snowman over.
    expect(game.playtest("Digit3")).toBe(true);
    game.step(IDLE);
    expect(JSON.parse(storage.items.get(SAVE)!).feats).toEqual(["snowman"]);

    const later = handheld({ storage });
    expect(later.menu().map(({ id }) => id)).toEqual(["new", "daily", "records", "sound"]);
    later.step(PRESS);
    expect((later.inspect() as Roundup).feats).toEqual(["snowman"]);
  });

  it("plays the same daily yard on every device that day, and keeps the day's best apart from the game", () => {
    const kept = { level: 4, seed: 11, score: 900, best: 1500, furthest: 6, hearts: 2, medals: {} };
    const open = (seed: number, day: string) => {
      const storage = memoryStorage();
      storage.setItem(SAVE, JSON.stringify(kept));
      const game = handheld({ storage, seed: () => seed, today: () => day });
      // CONTINUE, NEW GAME, DAILY YARD: down twice.
      for (let line = 0; line < 2; line++) {
        game.step({ ...IDLE, y: 1 });
        game.step(IDLE);
      }
      expect(game.menu()[game.picked()]).toEqual({ id: "daily", label: "DAILY YARD" });
      game.step(PRESS);
      return { game, storage, state: game.inspect() as Roundup };
    };

    const here = open(1, "2026-12-05");
    const there = open(999, "2026-12-05");
    // Whatever seed the device would have rolled, the yard is the day's: from the first level, with nothing.
    expect(here.state.run).toBe(dailySeed("2026-12-05"));
    expect(there.state.run).toBe(here.state.run);
    expect(there.state.level).toEqual(here.state.level);
    expect(here.state).toMatchObject({ score: 0, hearts: 3, level: { number: 1 } });
    expect(here.state.toasts[0].text).toBe("DAILY YARD: THE SAME FOR ALL");
    expect(open(1, "2026-12-06").state.run).not.toBe(here.state.run);

    // Clearing its first yard keeps a best for the day, and leaves the game in progress where it was.
    const { inputs, score } = clearingInputs({ seed: dailySeed("2026-12-05") });
    for (const input of inputs) here.game.step(input);
    expect((here.game.inspect() as Roundup).mode).toBe("cleared");
    const saved = JSON.parse(here.storage.items.get(SAVE)!);
    expect(saved).toMatchObject({ level: 4, seed: 11, score: 900, hearts: 2, best: 1500 });
    expect(saved.daily).toEqual({ day: "2026-12-05", best: score });

    // A lower score later that day doesn't replace it; the next day starts from nothing.
    const again = handheld({ storage: here.storage, today: () => "2026-12-05" });
    expect(again.menu()[0]).toEqual({ id: "continue", label: "CONTINUE LEVEL 4" });
    const tomorrow = handheld({ storage: here.storage, today: () => "2026-12-06" });
    for (let line = 0; line < 2; line++) {
      tomorrow.step({ ...IDLE, y: 1 });
      tomorrow.step(IDLE);
    }
    tomorrow.step(PRESS);
    const next = clearingInputs({ seed: dailySeed("2026-12-06") });
    for (const input of next.inputs) tomorrow.step(input);
    expect(JSON.parse(here.storage.items.get(SAVE)!).daily).toEqual({ day: "2026-12-06", best: next.score });
  });

  it("starts the daily yard over from its first level when the run is lost or restarted", () => {
    const storage = memoryStorage();
    storage.setItem(SAVE, JSON.stringify({ level: 4, seed: 11, score: 900, best: 1500, furthest: 6, medals: {} }));
    const game = handheld({ storage, today: () => "2026-12-05" });
    for (let line = 0; line < 2; line++) {
      game.step({ ...IDLE, y: 1 });
      game.step(IDLE);
    }
    game.step(PRESS);
    const { inputs } = clearingInputs({ seed: dailySeed("2026-12-05") });
    for (const input of inputs) game.step(input);
    // The card has to have been up a moment before the bell answers it.
    for (let step = 0; step < 70; step++) game.step(IDLE);
    game.step(PRESS);
    expect((game.inspect() as Roundup).level.number).toBe(2);

    game.restart();
    expect(game.inspect() as Roundup).toMatchObject({ run: dailySeed("2026-12-05"), score: 0, level: { number: 1 } });
    expect(JSON.parse(storage.items.get(SAVE)!)).toMatchObject({ level: 4, seed: 11, score: 900 });
  });

  it("starts fresh from a save it cannot read, and plays without anywhere to keep one", () => {
    const storage = memoryStorage();
    storage.setItem(SAVE, "{not json");
    const game = handheld({ storage });
    expect(game.menu()).toEqual([{ id: "new", label: "START" }]);
    game.step(PRESS);
    expect((game.inspect() as Roundup).level.number).toBe(1);

    const forgetful = handheld({ storage: undefined });
    forgetful.step(PRESS);
    expect(forgetful.phase()).toBe("run");
  });

  it("goes back to the title on the second button while a level's card is up", () => {
    const storage = memoryStorage();
    const game = handheld({ storage, playtest: new URLSearchParams("cookie=never") });
    const { inputs } = clearingInputs({ seed: 3, cookie: "never" });
    // Mid-run the second button is the mission's own.
    const other = handheld();
    other.restart();
    other.step({ x: 0, y: 0, action: false, second: true });
    expect(other.phase()).toBe("run");

    game.restart();
    for (const input of inputs) game.step(input);
    for (let step = 0; step < 60; step++) game.step(IDLE);

    game.step({ x: 0, y: 0, action: false, second: true });
    expect(game.phase()).toBe("title");
    expect(game.menu()[0]).toEqual({ id: "continue", label: "CONTINUE LEVEL 2" });
  });

  it("ends the run when the hearts are gone: says so, keeps the best score, and tries the level again on the bell", () => {
    const storage = memoryStorage();
    storage.setItem(
      SAVE,
      JSON.stringify({ level: 3, seed: 11, score: 900, hearts: 1, best: 500, furthest: 3, medals: {} }),
    );
    const onAnnounce = vi.fn();
    const game = handheld({ storage, onAnnounce });
    game.step(PRESS);
    expect((game.inspect() as Roundup).hearts).toBe(1);
    expect(game.playtest("KeyC")).toBe(true);
    for (let step = 0; step < 60 * 8 && game.outcome() == null; step++) game.step(IDLE);

    expect(game.outcome()).toBe("lost");
    expect(game.isLive()).toBe(false);
    expect(onAnnounce).toHaveBeenCalledWith(expect.stringContaining("out of hearts on level 3, one cookie too many"));
    // The score is banked as a best, and the level waits to be tried again from scratch.
    expect(JSON.parse(storage.items.get(SAVE)!)).toMatchObject({ level: 3, seed: 11, score: 0, hearts: 3, best: 900 });

    game.step(PRESS);
    expect(game.outcome()).toBe("lost");
    for (let step = 0; step < 60; step++) game.step(IDLE);
    expect(game.awaitsStart()).toBe(true);
    game.draw();
    game.step(PRESS);
    const state = game.inspect() as Roundup;
    expect(game.outcome()).toBeUndefined();
    expect(state).toMatchObject({ run: 11, score: 0, hearts: 3 });
    expect(state.level.number).toBe(3);
  });

  it("keeps a lost heart lost when a level is started over, and what he carried from the level before", () => {
    const storage = memoryStorage();
    storage.setItem(
      SAVE,
      JSON.stringify({ level: 2, seed: 11, score: 400, hearts: 3, carrots: 2, milk: true, best: 400, furthest: 2 }),
    );
    const game = handheld({ storage });
    game.step(PRESS);
    expect(game.inHand()).toBe("bell");
    game.step({ x: 0, y: 0, action: false, second: true });
    expect(game.inHand()).toBe("carrot");
    game.step(PRESS);
    expect((game.inspect() as Roundup).pocket).toEqual({ carrots: 1, milk: true, lights: 0 });

    // Milk in hand, so the first cookie is free; the second costs a heart.
    for (const eaten of [1, 2]) {
      game.playtest("KeyC");
      for (let step = 0; step < 60 * 8 && (game.inspect() as Roundup).eaten < eaten; step++) game.step(IDLE);
    }
    expect((game.inspect() as Roundup).hearts).toBe(2);

    game.restart();
    const state = game.inspect() as Roundup;
    expect(state).toMatchObject({ score: 400, hearts: 2, pocket: { carrots: 2, milk: true }, tick: 0 });
    expect(game.inHand()).toBe("bell");
  });

  it("keeps no heart gained in a level that is started over: the milk it came from is back in his pocket", () => {
    const storage = memoryStorage();
    storage.setItem(
      SAVE,
      JSON.stringify({ level: 2, seed: 11, score: 400, hearts: 2, carrots: 0, milk: true, best: 400, furthest: 2 }),
    );
    const game = handheld({ storage });
    game.step(PRESS);
    // Milk and a cookie: a heart back.
    game.playtest("KeyC");
    for (let step = 0; step < 60 * 8 && (game.inspect() as Roundup).eaten < 1; step++) game.step(IDLE);
    expect(game.inspect()).toMatchObject({ hearts: 3, pocket: { milk: false } });

    game.restart();
    expect(game.inspect()).toMatchObject({ score: 400, hearts: 2, pocket: { milk: true } });
  });

  it("plays on through a cookie: Santa is lost to it, the stable empties, and the level can still be cleared", () => {
    const game = handheld({ playtest: new URLSearchParams("shot=cookie") });
    const { inputs, eaten, escapes } = clearingInputs({ seed: 3, cookie: "always", stage: "gate" }, 8);
    expect(eaten).toBeGreaterThanOrEqual(1);
    expect(escapes).toBeGreaterThanOrEqual(2);

    game.restart();
    for (const input of inputs.slice(0, 8 * 60)) game.step(input);
    // The cookie has come and gone, and nothing has ended.
    expect((game.inspect() as Roundup).eaten).toBe(1);
    expect(game.isLive()).toBe(true);

    for (const input of inputs.slice(8 * 60)) game.step(input);
    expect((game.inspect() as Roundup).mode).toBe("cleared");
  });

  it("drops a cookie at Santa's feet on the playtest key", () => {
    const game = handheld({ seed: () => 21, playtest: new URLSearchParams("cookie=never") });
    game.restart();
    expect(game.playtest("KeyC")).toBe(true);
    for (let step = 0; step < 60 * 8; step++) game.step(IDLE);

    expect((game.inspect() as Roundup).eaten).toBe(1);
    expect(game.outcome()).toBeUndefined();
  });

  it("remembers the lights in Santa's pocket, and the days the game has been played on", () => {
    const storage = memoryStorage();
    storage.setItem(SAVE, JSON.stringify({ level: 2, seed: 11, score: 400, lights: 1, best: 400, furthest: 2 }));
    const saved = () => JSON.parse(storage.items.get(SAVE)!);
    const first = handheld({ storage, today: () => "2026-12-05" });
    first.step(PRESS);
    expect((first.inspect() as Roundup).pocket.lights).toBe(1);
    expect(saved().days).toEqual(["2026-12-05"]);
    // The same day again is the same day; another is another, the daily yard included.
    first.restart();
    expect(saved().days).toEqual(["2026-12-05"]);
    const second = handheld({ storage, today: () => "2026-12-06" });
    for (let line = 0; line < 2; line++) {
      second.step({ ...IDLE, y: 1 });
      second.step(IDLE);
    }
    expect(second.menu()[second.picked()].id).toBe("daily");
    second.step(PRESS);
    expect(saved().days).toEqual(["2026-12-05", "2026-12-06"]);
    // Only the last week of them is kept.
    for (let day = 10; day < 20; day++) handheld({ storage, today: () => `2026-12-${day}` }).step(PRESS);
    expect(saved().days).toHaveLength(7);
    expect(saved().days.at(-1)).toBe("2026-12-19");
    expect(saved().lights).toBe(1);
  });

  it("writes a hat trick down against its level, and awards the holiday hat trick when the three threes meet", () => {
    const base = { level: 3, seed: 11, score: 900, best: 900, furthest: 3, medals: { 1: "gold", 2: "bronze" } };
    const open = (save: object, day: string) => {
      const storage = memoryStorage();
      storage.setItem(SAVE, JSON.stringify({ ...base, ...save }));
      const game = handheld({ storage, today: () => day });
      game.step(PRESS);
      return { game, state: game.inspect() as Roundup, saved: () => JSON.parse(storage.items.get(SAVE)!) };
    };
    /** Walks three of the herd in at the first gate under the snowman's hat. */
    const hatTrick = ({ game, state }: ReturnType<typeof open>) => {
      state.hat = 10;
      Object.assign(state.santa, { x: state.level.pens[0].x, y: 100 });
      for (const deer of state.deer.slice(0, 3)) Object.assign(deer, { x: state.level.pens[0].x, y: 30 });
      game.step(IDLE);
    };

    // The third level's hat trick, on a third day, with the first two already done: but level 3 is not cleared yet.
    const run = open({ days: ["2026-12-03", "2026-12-04"], hatTricks: [1, 2] }, "2026-12-05");
    expect(run.state.level.number).toBe(3);
    hatTrick(run);
    expect(run.state.hatTrick).toBe(true);
    expect(run.saved().hatTricks).toEqual([1, 2, 3]);
    expect(run.state.feats).toContain("hat");
    expect(run.state.feats).not.toContain("holiday");
    // The last of the herd in clears the level, and that completes it.
    for (const deer of run.state.deer.slice(3)) Object.assign(deer, { x: run.state.level.pens[0].x, y: 30 });
    run.game.step(IDLE);
    expect(run.state.mode).toBe("cleared");
    expect(run.state.feats).toContain("holiday");
    expect(run.state.toasts.map(({ text }) => text).join()).toContain("HOLIDAY HAT TRICK");
    run.game.step(IDLE);
    expect(run.saved().feats).toEqual(expect.arrayContaining(["hat", "holiday"]));

    // It may be the third day that completes it: awarded as the run opens, and kept.
    const all = { medals: { 1: "gold", 2: "bronze", 3: "silver" }, hatTricks: [3, 1, 2], feats: ["hat"] };
    const late = open({ ...all, days: ["2026-12-03", "2026-12-04"] }, "2026-12-09");
    expect(late.state.feats).toContain("holiday");
    late.game.step(IDLE);
    expect(late.saved().feats).toEqual(["hat", "holiday"]);
    // Two days are not three, and it is not awarded twice.
    const early = open({ ...all, days: ["2026-12-04"] }, "2026-12-04");
    expect(early.state.feats).toEqual(["hat"]);
    const again = open({ ...all, feats: ["hat", "holiday"], days: ["2026-12-01", "2026-12-02"] }, "2026-12-09");
    expect(again.state.toasts.some(({ text }) => text.includes("HOLIDAY"))).toBe(false);
  });

  it("holds a run still under a menu while paused, and has nothing to pause on the title", () => {
    const game = handheld({ storage: memoryStorage() });
    game.setPaused(true);
    expect(game.paused()).toBe(false);
    expect(game.pauseMenu()).toEqual([]);

    game.restart();
    game.step(IDLE);
    game.draw();
    const before = [...game.screen.pixels];
    game.setPaused(true);
    expect(game.paused()).toBe(true);
    expect(game.isLive()).toBe(false);
    // A card is up, so a tap on the screen counts as the big button.
    expect(game.awaitsStart()).toBe(true);
    expect(game.pauseMenu().map(({ id }) => id)).toEqual(["resume", "restart", "records", "sound", "title"]);
    expect(game.picked()).toBe(0);
    game.draw();
    expect([...game.screen.pixels]).not.toEqual(before);
    // The pad picks a line of the menu and does nothing to the run, however long it is held.
    for (let step = 0; step < 90; step++) game.step({ x: 1, y: 0, action: false, second: false });
    expect(game.picked()).toBe(0);
    game.setPaused(false);
    game.draw();
    expect([...game.screen.pixels]).toEqual(before);
    // Playtest keys are for a run in play.
    game.setPaused(true);
    expect(game.playtest("KeyC")).toBe(false);
  });

  it("takes a paused run up again on RESUME or the second button, without ringing the bell", () => {
    const game = handheld();
    game.restart();
    game.step(IDLE);
    const state = game.inspect() as Roundup;
    for (const resume of [PRESS, { ...IDLE, second: true }]) {
      game.setPaused(true);
      game.step(resume);
      expect(game.paused()).toBe(false);
      expect(game.isLive()).toBe(true);
      // The press that closed the menu was the menu's, not the run's.
      expect(state.tick).toBe(1);
      expect(state.bells).toBe(0);
    }
    game.step(IDLE);
    expect(state.tick).toBe(2);
  });

  it("starts the level over, opens the achievements, or goes back to the main menu from the pause menu", () => {
    const storage = memoryStorage();
    const game = handheld({ storage });
    game.restart();
    for (let step = 0; step < 40; step++) game.step({ ...IDLE, y: 1 });
    expect((game.inspect() as Roundup).tick).toBe(40);
    /** Moves the pointer down a line: the pad pushed, and let go. */
    const down = () => {
      game.step({ ...IDLE, y: 1 });
      game.step(IDLE);
    };

    // RESTART LEVEL.
    game.setPaused(true);
    down();
    expect(game.picked()).toBe(1);
    // Holding the pad moves one line, not one a frame.
    game.step({ ...IDLE, y: 1 });
    game.step({ ...IDLE, y: 1 });
    expect(game.picked()).toBe(2);
    game.step(IDLE);
    game.step({ ...IDLE, y: -1 });
    game.step(IDLE);
    game.step(PRESS);
    expect(game.paused()).toBe(false);
    expect(game.phase()).toBe("run");
    expect((game.inspect() as Roundup).tick).toBe(0);

    // RECORDS: read over the paused run, scrolled with the pad, and closed back onto the pause menu.
    for (let step = 0; step < 10; step++) game.step(IDLE);
    game.setPaused(true);
    down();
    down();
    game.step(PRESS);
    expect(game.page()).toBe("records");
    expect(game.paused()).toBe(true);
    game.draw();
    const top = [...game.screen.pixels];
    for (let step = 0; step < 40; step++) game.step({ ...IDLE, y: 1 });
    game.draw();
    expect([...game.screen.pixels]).not.toEqual(top);
    game.step(PRESS);
    expect(game.page()).toBeUndefined();
    expect(game.paused()).toBe(true);
    expect(game.picked()).toBe(2);
    expect((game.inspect() as Roundup).tick).toBe(10);
    // The pointer wraps round: down from the bottom is the top, and up from there the bottom again.
    game.step(IDLE);
    down();
    down();
    down();
    expect(game.picked()).toBe(0);
    game.step({ ...IDLE, y: -1 });
    game.step(IDLE);
    expect(game.picked()).toBe(4);

    // MAIN MENU: the title, with the run kept for another go.
    game.step(PRESS);
    expect(game.phase()).toBe("title");
    expect(game.paused()).toBe(false);
    expect(game.inspect()).toBeUndefined();
    expect(game.menu().map(({ id }) => id)).toEqual(["new", "records", "sound"]);
    game.step(IDLE);
    game.step(PRESS);
    expect(game.phase()).toBe("run");
    expect((game.inspect() as Roundup).level.number).toBe(1);
  });

  it("takes a push to the left for back: out of a page, and out of the pause menu", () => {
    const LEFT = { ...IDLE, x: -1 };
    const storage = memoryStorage();
    storage.setItem(SAVE, JSON.stringify({ level: 1, seed: 11, best: 100, furthest: 1 }));
    const game = handheld({ storage });
    // On the title, left and right pick the mission, so a page is closed without the mission changing under it.
    const lines = game.menu().map(({ id }) => id);
    for (let line = 0; line < lines.indexOf("records"); line++) {
      game.step({ ...IDLE, y: 1 });
      game.step(IDLE);
    }
    game.step(PRESS);
    expect(game.page()).toBe("records");
    for (let step = 0; step < 5; step++) game.step(LEFT);
    expect(game.page()).toBeUndefined();
    expect(game.slot()).toBe(1);
    game.step(IDLE);

    // Paused while walking left: the run stays paused until the pad is let go and pushed again.
    game.restart();
    for (let step = 0; step < 5; step++) game.step(LEFT);
    game.setPaused(true);
    for (let step = 0; step < 5; step++) game.step(LEFT);
    expect(game.paused()).toBe(true);
    game.step(IDLE);
    // Out of a page onto the pause menu, and with another push, back to the run.
    for (let line = 0; line < 2; line++) {
      game.step({ ...IDLE, y: 1 });
      game.step(IDLE);
    }
    game.step(PRESS);
    expect(game.page()).toBe("records");
    for (let step = 0; step < 5; step++) game.step(LEFT);
    expect(game.page()).toBeUndefined();
    expect(game.paused()).toBe(true);
    game.step(IDLE);
    game.step(LEFT);
    expect(game.paused()).toBe(false);
    expect(game.isLive()).toBe(true);
  });

  it("closes a page left open when the pause is lifted from outside, by the page's own pause key", () => {
    const game = handheld({ storage: memoryStorage() });
    game.restart();
    game.step(IDLE);
    game.setPaused(true);
    for (let line = 0; line < 2; line++) {
      game.step({ ...IDLE, y: 1 });
      game.step(IDLE);
    }
    game.step(PRESS);
    expect(game.page()).toBe("records");
    game.setPaused(false);
    expect(game.page()).toBeUndefined();
    expect(game.isLive()).toBe(true);
  });
});

describe("Santa handheld sound", () => {
  /** A handheld with a run in play, and everything it says about its sound written down. */
  const playing = (options: Partial<HandheldOptions> = {}) => {
    const storage = memoryStorage();
    const heard: Levels[] = [];
    const cues: (readonly Note[])[] = [];
    const game = handheld({
      storage,
      onSound: (levels) => heard.push(levels),
      play: (cue) => cues.push(cue),
      ...options,
    });
    game.restart();
    for (let step = 0; step < 10; step++) game.step(IDLE);
    cues.length = 0;
    return { game, storage, heard, cues };
  };
  const push = (game: ReturnType<typeof handheld>, input: Partial<typeof IDLE>) => {
    game.step({ ...IDLE, ...input });
    game.step(IDLE);
  };
  /** Pauses, and opens the sound page from the pause menu. */
  const open = (game: ReturnType<typeof handheld>) => {
    game.setPaused(true);
    const line = game.pauseMenu().findIndex(({ id }) => id === SOUND_PAGE);
    for (let down = 0; down < line; down++) push(game, { y: 1 });
    push(game, { action: true });
    expect(game.page()).toBe(SOUND_PAGE);
  };

  it("comes with its levels, keeps a change on the device, and reads it back on the next visit", () => {
    const { game, storage, heard } = playing();
    expect(game.sound()).toEqual({ music: 6, sfx: 8, muted: false });
    expect(storage.items.has(SOUND)).toBe(false);

    open(game);
    push(game, { x: -1 });
    expect(game.sound()).toEqual({ ...DEFAULT_LEVELS, music: DEFAULT_LEVELS.music - 1 });
    expect(heard).toEqual([game.sound()]);
    expect(JSON.parse(storage.items.get(SOUND)!)).toEqual(game.sound());
    expect(handheld({ storage }).sound()).toEqual(game.sound());

    // Anything kept that makes no sense is left for what the handheld comes with.
    expect(readLevels(undefined)).toEqual(DEFAULT_LEVELS);
    expect(readLevels("not json")).toEqual(DEFAULT_LEVELS);
    expect(readLevels('{"music":11,"sfx":-1,"muted":"yes"}')).toEqual(DEFAULT_LEVELS);
    expect(readLevels('{"music":0,"sfx":2.5,"muted":true}')).toEqual({
      music: 0,
      sfx: DEFAULT_LEVELS.sfx,
      muted: true,
    });
    // And with nowhere to keep them, they last the visit.
    const loose = handheld({ storage: undefined });
    loose.cycleSound();
    expect(loose.sound().music).toBe(0);
  });

  it("sets a level a step at a push, goes on stepping while the pad is held, and stops at either end", () => {
    const { game, cues } = playing();
    open(game);
    // The music first: nothing to play for it, since the tune itself is going.
    push(game, { x: 1 });
    expect(game.sound().music).toBe(DEFAULT_LEVELS.music + 1);
    for (let step = 0; step < 4; step++) push(game, { x: 1 });
    expect(game.sound().music).toBe(10);
    expect(cues).toHaveLength(0);

    // Held to the left: one step at once, a wait, and then a step every tenth of a second.
    game.step({ ...IDLE, x: -1 });
    expect(game.sound().music).toBe(9);
    for (let step = 0; step < 23; step++) game.step({ ...IDLE, x: -1 });
    expect(game.sound().music).toBe(9);
    game.step({ ...IDLE, x: -1 });
    expect(game.sound().music).toBe(8);
    for (let step = 0; step < 6; step++) game.step({ ...IDLE, x: -1 });
    expect(game.sound().music).toBe(7);
    for (let step = 0; step < 120; step++) game.step({ ...IDLE, x: -1 });
    expect(game.sound().music).toBe(0);
    game.step(IDLE);
    // A push to the left on a level is a step down, not the way back.
    expect(game.page()).toBe(SOUND_PAGE);

    // The effects: every change plays two notes at the new level, to hear it by.
    push(game, { y: 1 });
    push(game, { x: -1 });
    expect(game.sound().sfx).toBe(DEFAULT_LEVELS.sfx - 1);
    expect(cues).toHaveLength(1);
    expect(cues[0].length).toBeGreaterThan(0);
    // The run under it all has not moved.
    expect((game.inspect() as Roundup).tick).toBe(10);
  });

  it("switches a level off and back on with the bell, and closes on BACK, a push left there, or the second button", () => {
    const { game } = playing();
    open(game);
    push(game, { x: -1 });
    push(game, { x: -1 });
    push(game, { action: true });
    expect(game.sound().music).toBe(0);
    expect(soundState(game.sound())).toBe("effects");
    push(game, { action: true });
    expect(game.sound().music).toBe(DEFAULT_LEVELS.music - 2);
    expect(soundState(game.sound())).toBe("all");

    // BACK is the last line: the bell takes it.
    push(game, { y: -1 });
    push(game, { action: true });
    expect(game.page()).toBeUndefined();
    expect(game.paused()).toBe(true);
    // Back in, and out by a push to the left on BACK.
    push(game, { action: true });
    expect(game.page()).toBe(SOUND_PAGE);
    push(game, { y: -1 });
    push(game, { x: -1 });
    expect(game.page()).toBeUndefined();
    // And the second button closes it from any line.
    push(game, { action: true });
    push(game, { second: true });
    expect(game.page()).toBeUndefined();
    expect(game.paused()).toBe(true);
  });

  it("goes round three ways on the speaker button: everything, no music, nothing", () => {
    const { game, heard, storage } = playing();
    expect(soundState(game.sound())).toBe("all");
    game.cycleSound();
    expect(game.sound()).toEqual({ ...DEFAULT_LEVELS, music: 0 });
    expect(soundState(game.sound())).toBe("effects");
    game.cycleSound();
    // Switched off, with the music's level put back for when it is switched on again.
    expect(game.sound()).toEqual({ ...DEFAULT_LEVELS, muted: true });
    expect(soundState(game.sound())).toBe("off");
    expect(handheld({ storage }).sound().muted).toBe(true);
    game.cycleSound();
    expect(game.sound()).toEqual(DEFAULT_LEVELS);
    expect(heard).toHaveLength(3);

    // With the effects at nothing there is no "no music" to stop at: music, then nothing.
    open(game);
    push(game, { y: 1 });
    push(game, { action: true });
    expect(game.sound().sfx).toBe(0);
    game.cycleSound();
    expect(soundState(game.sound())).toBe("off");
    expect(game.sound().muted).toBe(true);
    game.cycleSound();
    expect(game.sound()).toEqual({ ...DEFAULT_LEVELS, sfx: 0 });
  });

  it("switches everything back on at the first touch of a level, without changing it", () => {
    const { game } = playing();
    game.cycleSound();
    game.cycleSound();
    expect(game.sound().muted).toBe(true);
    open(game);
    push(game, { x: -1 });
    expect(game.sound()).toEqual(DEFAULT_LEVELS);
    push(game, { x: -1 });
    expect(game.sound().music).toBe(DEFAULT_LEVELS.music - 1);
  });

  it("draws the sound page: a bar of ten for each level, and a word when the lot is off", () => {
    const { game } = playing();
    open(game);
    const count = (shade: number) => {
      game.draw();
      return game.screen.pixels.reduce((found, pixel) => found + (pixel === shade ? 1 : 0), 0);
    };
    const unlit = count(LIGHT);
    // Each cell of a bar is six by seven: one more lit is 42 fewer unlit.
    push(game, { x: 1 });
    expect(count(LIGHT)).toBe(unlit - 42);
    push(game, { action: true });
    expect(count(LIGHT)).toBe(unlit + DEFAULT_LEVELS.music * 42);
    const red = count(RED);
    game.cycleSound();
    expect(soundState(game.sound())).toBe("off");
    expect(count(RED)).toBeGreaterThan(red);
  });

  it("has the mission's tune for the title and a run, and none over a full stable's jingle or a lost run", () => {
    const game = handheld({ playtest: new URLSearchParams("cookie=never") });
    expect(game.music()).toBe(ROUNDUP_MUSIC);
    // A mission still to come has none of its own: the tune goes on.
    game.step({ ...IDLE, x: 1 });
    expect(game.mission()).toBeUndefined();
    expect(game.music()).toBe(ROUNDUP_MUSIC);
    game.step(IDLE);
    game.step({ ...IDLE, x: -1 });
    game.step(IDLE);

    game.restart();
    expect(game.music()).toBe(ROUNDUP_MUSIC);
    // Under the pause menu too, where its level is set by ear.
    game.setPaused(true);
    expect(game.music()).toBe(ROUNDUP_MUSIC);
    game.setPaused(false);
    for (const input of clearingInputs({ seed: 3, cookie: "never" }).inputs) game.step(input);
    expect((game.inspect() as Roundup).mode).toBe("cleared");
    expect(game.music()).toBeUndefined();
    // On to the next yard, and it is back.
    const yard = () => (game.inspect() as Roundup).level.number;
    for (let step = 0; step < 600 && yard() === 1; step++) game.step(step % 2 === 0 ? PRESS : IDLE);
    expect(yard()).toBe(2);
    expect(game.music()).toBe(ROUNDUP_MUSIC);
  });
});
