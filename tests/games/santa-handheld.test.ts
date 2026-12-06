import { createHandheld, type HandheldOptions } from "../../src/games/santa/handheld";
import { SANTA_MISSION_COUNT, SANTA_MISSIONS } from "../../src/games/santa/missions";
import { herd } from "../../src/games/santa/reindeer-roundup/bot";
import {
  createRoundup,
  NO_INPUT,
  type Roundup,
  type RoundupInput,
  type RoundupOptions,
  stepRoundup,
} from "../../src/games/santa/reindeer-roundup/sim";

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

/** The inputs of a winning run on a seed, worked out on a copy of the rules. `wait` stands still first. */
function winningInputs(options: RoundupOptions, wait = 0) {
  const state = createRoundup(options);
  const inputs = [];
  while (state.mode === "play") {
    const input: RoundupInput = inputs.length < wait * 60 ? NO_INPUT : herd(state);
    inputs.push({ x: input.x, y: input.y, action: input.bell, second: false });
    stepRoundup(state, input);
  }
  return { inputs, outcome: state.mode, time: state.time, eaten: state.eaten, escapes: state.escapes };
}

describe("Santa handheld", () => {
  it("opens on the title of the mission it was given, and starts on the action button", () => {
    const game = handheld();
    expect(game.phase()).toBe("title");
    expect(game.mission()).toBe("reindeer-roundup");
    expect(game.awaitsStart()).toBe(true);
    expect(game.isLive()).toBe(false);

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

  it("restarts at once from the middle of a run, with a fresh yard", () => {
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

  it("plays a full win: reports it once, saves the best time, and restarts on the action button", () => {
    const storage = memoryStorage();
    const onOutcome = vi.fn();
    const play = vi.fn();
    const game = handheld({ storage, onOutcome, play, playtest: new URLSearchParams("cookie=never") });
    const { inputs, outcome, time } = winningInputs({ seed: 3, cookie: "never" });
    expect(outcome).toBe("won");

    game.restart();
    for (const input of inputs) game.step(input);
    expect(game.outcome()).toBe("won");
    expect(game.isLive()).toBe(false);
    expect(onOutcome).toHaveBeenCalledTimes(1);
    expect(onOutcome).toHaveBeenCalledWith("won", expect.stringContaining("All three reindeer"));
    expect(Number(storage.items.get("santas-mission:best:reindeer-roundup"))).toBeCloseTo(time, 1);
    expect(play).toHaveBeenCalled();

    // The win has to be seen before the bell starts another run.
    game.step(PRESS);
    expect(game.outcome()).toBe("won");
    for (let step = 0; step < 60; step++) game.step(IDLE);
    expect(game.awaitsStart()).toBe(true);
    game.draw();
    game.step(PRESS);
    expect(game.outcome()).toBeUndefined();
    expect(game.isLive()).toBe(true);
  });

  it("plays on through a cookie: Santa is lost to it, the stable empties, and the run can still be won", () => {
    const storage = memoryStorage();
    const onOutcome = vi.fn();
    const game = handheld({ storage, onOutcome, playtest: new URLSearchParams("shot=cookie") });
    const { inputs, outcome, eaten, escapes, time } = winningInputs({ seed: 3, cookie: "always", stage: "gate" }, 8);
    expect(outcome).toBe("won");
    expect(eaten).toBeGreaterThanOrEqual(1);
    expect(escapes).toBeGreaterThanOrEqual(2);

    game.restart();
    for (const input of inputs.slice(0, 8 * 60)) game.step(input);
    // The cookie has come and gone, and nothing has ended.
    expect((game.inspect() as Roundup).eaten).toBe(1);
    expect(game.outcome()).toBeUndefined();
    expect(game.isLive()).toBe(true);
    expect(onOutcome).not.toHaveBeenCalled();

    for (const input of inputs.slice(8 * 60)) game.step(input);
    expect(game.outcome()).toBe("won");
    expect(Number(storage.items.get("santas-mission:best:reindeer-roundup"))).toBeCloseTo(time, 1);
  });

  it("drops a cookie at Santa's feet on the playtest key", () => {
    const game = handheld({ seed: () => 21, playtest: new URLSearchParams("cookie=never") });
    game.restart();
    expect(game.playtest("KeyC")).toBe(true);
    for (let step = 0; step < 60 * 8; step++) game.step(IDLE);

    expect((game.inspect() as Roundup).eaten).toBe(1);
    expect(game.outcome()).toBeUndefined();
  });

  it("holds a run still while paused, and has nothing to pause on the title", () => {
    const game = handheld();
    game.setPaused(true);
    expect(game.paused()).toBe(false);

    game.restart();
    game.step(IDLE);
    game.draw();
    const before = [...game.screen.pixels];
    game.setPaused(true);
    expect(game.paused()).toBe(true);
    for (let step = 0; step < 90; step++) game.step({ x: 1, y: 0, action: true, second: false });
    game.setPaused(false);
    game.draw();
    expect([...game.screen.pixels]).toEqual(before);
    // Playtest keys are for a run in play.
    game.setPaused(true);
    expect(game.playtest("KeyC")).toBe(false);
  });
});
