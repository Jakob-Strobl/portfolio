/**
 * Recording a level of Reindeer Roundup as it is played, and replaying a record to see whether it gives what it
 * claims. The rules are deterministic (see `portable-math.ts`), so the same start and the same inputs give the same
 * level, bit for bit, in any engine, as long as the rules are the same version's.
 *
 * What a level's start needs, and nothing else: the seed, the level, the score so far, Santa's hearts, his carrots,
 * milk and strings of lights, what he has in hand, and the run's luck. The achievements and the herd book a device has (`feats`, `book`)
 * only decide which lines of news are shown, never what happens, so they are not kept.
 */

import {
  MAX_INPUT_CHARS,
  MAX_RUN_STEPS,
  RUN_FORMAT,
  RUN_MISSION,
  type RunEnd,
  type RunRecord,
  type RunStart,
  createStepWriter,
  decodeSteps,
  stepCode,
  stepInput,
} from "./run-record";
import { createRoundup, type Roundup, type RoundupInput, type RoundupOptions, stepRoundup } from "./sim";

/** The options that set a level up exactly as the record's started. */
export function startOptions(record: Pick<RunRecord, "seed" | "start">): RoundupOptions {
  const { start } = record;
  return {
    seed: record.seed,
    level: start.level,
    score: start.score,
    hearts: start.hearts,
    carrots: start.carrots,
    milk: start.milk,
    lights: start.lights,
    tool: start.tool,
    luck: start.luck,
  };
}

/** Where a run stands, in the terms a record keeps. `unfinished` if the level is still being played. */
export type Standing = Omit<RunEnd, "outcome"> & { outcome: RunEnd["outcome"] | "unfinished" };

export function standingOf(state: Roundup): Standing {
  return {
    outcome: state.mode === "play" ? "unfinished" : state.mode,
    reason: state.reason ?? null,
    score: state.score,
    medal: state.medal ?? null,
    hearts: state.hearts,
    carrots: state.pocket.carrots,
    milk: state.pocket.milk,
    lights: state.pocket.lights,
    tool: state.tool,
    luck: state.seed,
  };
}

/** What the rules make of a record: how the level ended, and on which step. */
export type Replay = Standing & { steps: number };

/**
 * Plays a record's inputs from its start, and stops where the level ends, cleared or lost, or where the inputs run
 * out. Throws if the inputs do not decode; check the record with `readRunRecord` first.
 */
export function replayRun(record: Pick<RunRecord, "seed" | "start" | "inputs">): Replay {
  const codes = decodeSteps(record.inputs);
  if (codes == null) throw new Error("The record's inputs do not decode");
  const state = createRoundup(startOptions(record));
  let steps = 0;
  for (const code of codes) {
    stepRoundup(state, stepInput(code));
    steps++;
    if (state.mode !== "play") break;
  }
  return { ...standingOf(state), steps };
}

const CHECKED = ["outcome", "reason", "score", "medal", "hearts", "carrots", "milk", "lights", "tool", "luck"] as const;

/** Replays a record and compares what happened with what it claims. `differences` says what does not match. */
export function verifyRun(record: RunRecord): { ok: boolean; differences: string[]; replay?: Replay } {
  let replay: Replay;
  try {
    replay = replayRun(record);
  } catch (error) {
    return { ok: false, differences: [`inputs: ${error instanceof Error ? error.message : String(error)}`] };
  }
  const differences: string[] = [];
  if (replay.outcome === "unfinished") {
    differences.push(
      `outcome: claimed ${record.result.outcome}, but the level is not over after ${replay.steps} steps`,
    );
  } else if (replay.steps !== record.steps) {
    differences.push(`steps: claimed ${record.steps}, the level ended on step ${replay.steps}`);
  }
  for (const key of CHECKED) {
    if (key === "outcome" && replay.outcome === "unfinished") continue;
    if (replay[key] !== record.result[key]) {
      differences.push(`${key}: claimed ${record.result[key]}, replay ${replay[key]}`);
    }
  }
  return { ok: differences.length === 0, differences, replay };
}

export type RunRecorder = {
  /** Steps the game on with an input, rounded as it will be recorded, and records it if the level is being kept. */
  step(input: RoundupInput): void;
};

export type RecorderOptions = {
  /** Whether to keep records at all. Off, the recorder only rounds the input and steps the game. */
  keep: boolean;
  /** The day, for a daily yard. */
  daily?: string | null;
  /** Where each finished level's record goes. It is called inside a try, and should not take long. */
  send?: (record: RunRecord) => void;
  version?: string;
};

/**
 * Steps a game and keeps a record of each level of it, from its first step until it is cleared or lost. The record
 * goes to `send` as the level ends. A level abandoned part way, or longer than the longest kept, leaves no record.
 *
 * The pad is rounded here before the rules see it, recorded or not, so the game plays the same either way.
 */
export function createRunRecorder(state: Roundup, options: RecorderOptions): RunRecorder {
  const version = options.version ?? process.env.PROJECT_VERSION ?? "dev";
  const begin = (luck: number) => ({
    start: {
      level: state.level.number,
      score: state.score,
      hearts: state.hearts,
      carrots: state.pocket.carrots,
      milk: state.pocket.milk,
      lights: state.pocket.lights,
      tool: state.tool,
      luck,
    } satisfies RunStart,
    writer: createStepWriter(),
  });
  // A game just made from its options started with the luck at the seed.
  let level = options.keep ? begin(state.run) : undefined;

  const finish = (start: RunStart, inputs: string, steps: number) => {
    const { outcome, ...end } = standingOf(state);
    if (outcome === "unfinished" || inputs.length > MAX_INPUT_CHARS) return;
    const record: RunRecord = {
      format: RUN_FORMAT,
      mission: RUN_MISSION,
      version,
      seed: state.run,
      daily: options.daily ?? null,
      start,
      inputs,
      steps,
      result: { outcome, ...end },
    };
    options.send?.(record);
  };

  return {
    step(input) {
      const code = stepCode(input);
      // The luck before the step: on the step that opens the next yard, where that yard is laid out from.
      const luck = state.seed;
      stepRoundup(state, stepInput(code));
      if (!options.keep) return;
      try {
        if (state.events.includes("next")) {
          // The press that opened this yard belongs to no level.
          level = begin(luck);
          return;
        }
        if (level == null) return;
        level.writer.push(code);
        if (level.writer.steps > MAX_RUN_STEPS || level.writer.length > MAX_INPUT_CHARS) {
          level = undefined;
          return;
        }
        if (state.mode === "play") return;
        const { start, writer } = level;
        level = undefined;
        finish(start, writer.text(), writer.steps);
      } catch (error) {
        // A record is never worth a broken game.
        console.error("Could not record the level", error);
        level = undefined;
      }
    },
  };
}
