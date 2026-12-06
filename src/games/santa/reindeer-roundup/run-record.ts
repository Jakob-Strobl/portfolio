/**
 * What is kept of one attempt at one level of Reindeer Roundup, so it can be replayed later to check its score: where
 * the level started, every input, and what the player's game said came of it. A record is plain JSON and a level's
 * inputs fit in a short string.
 *
 * Nothing here runs the game, so the server can check a record's shape without loading the rules.
 */

import { PortableMath } from "./portable-math";
import type { Medal, RoundupInput } from "./sim";

export const RUN_FORMAT = 1;
export const RUN_MISSION = "reindeer-roundup";

/** The longest attempt kept: ten minutes of play. A longer one is not recorded. */
export const MAX_RUN_STEPS = 60 * 60 * 10;
/** The longest input string kept. Ten minutes of the busiest touch play fits; anything longer is not recorded. */
export const MAX_INPUT_CHARS = 24_000;

/** What Santa can have in hand. */
export type RunTool = "bell" | "carrot" | "lights";

/** Where a level started: the level, the score so far, what Santa had left and carried, and the run's luck. */
export type RunStart = {
  level: number;
  score: number;
  hearts: number;
  carrots: number;
  milk: boolean;
  lights: number;
  tool: RunTool;
  /** The run's random state as the level was laid out: the seed itself, unless the level followed another unbroken. */
  luck: number;
};

/** How a level ended, and where that left the run, so the next level's record can be checked against it. */
export type RunEnd = {
  outcome: "cleared" | "over";
  reason: "cookies" | "trampled" | null;
  score: number;
  medal: Medal | null;
  hearts: number;
  carrots: number;
  milk: boolean;
  lights: number;
  tool: RunTool;
  luck: number;
};

export type RunRecord = {
  format: typeof RUN_FORMAT;
  mission: typeof RUN_MISSION;
  /** The site's version: a record replays only with that version's rules. */
  version: string;
  /** The run's seed, and the day, for the daily yard, whose seed is the day's. */
  seed: number;
  daily: string | null;
  start: RunStart;
  /** Every step's input, run-length encoded (see `encodeSteps`), and how many steps that is. */
  inputs: string;
  steps: number;
  /** What the game said came of it. */
  result: RunEnd;
};

/** A record as it is sent: with a random id of its own, so a retried send is stored once, and the device's id. */
export type RunSubmission = { id: string; device: string; record: RunRecord };

/**
 * The pad, as the rules see it: which way it leans, in 64ths of a turn from the right, and how far, in tenths. Keys
 * give exactly the same values as before (straight, or the diagonal's √½), and a touch is rounded to the nearest. A
 * lean of less than a twentieth is none.
 */
export const PAD_TURNS = 64;
export const PAD_LEAN = 10;
/** A step's input as one number: the pad (0 for none), then the action button, then the second button. */
const PAD_CODES = 1 + PAD_LEAN * PAD_TURNS;
export const MAX_STEP_CODE = PAD_CODES * 4 - 1;

/** Each of the 64 directions, exact where keys can point: the four straight ways and the four diagonals. */
const DIRECTIONS = Array.from({ length: PAD_TURNS }, (_, turn) => {
  const eighth = turn / (PAD_TURNS / 8);
  if (Number.isInteger(eighth)) {
    const straight = [1, Math.SQRT1_2, 0, -Math.SQRT1_2, -1, -Math.SQRT1_2, 0, Math.SQRT1_2];
    return { x: straight[eighth], y: straight[(eighth + 6) % 8] };
  }
  const angle = (turn * Math.PI) / (PAD_TURNS / 2);
  return { x: PortableMath.cos(angle), y: PortableMath.sin(angle) };
});

/** A step's input as one whole number, the pad rounded to what the rules will see. */
export function stepCode(input: RoundupInput) {
  const x = Number.isFinite(input.x) ? input.x : 0;
  const y = Number.isFinite(input.y) ? input.y : 0;
  const lean = Math.min(PAD_LEAN, Math.round(PortableMath.hypot(x, y) * PAD_LEAN));
  let pad = 0;
  if (lean > 0) {
    const turn = Math.round((PortableMath.atan2(y, x) / (2 * Math.PI)) * PAD_TURNS);
    pad = 1 + (lean - 1) * PAD_TURNS + (((turn % PAD_TURNS) + PAD_TURNS) % PAD_TURNS);
  }
  return pad * 4 + (input.bell ? 2 : 0) + (input.swap === true ? 1 : 0);
}

/** The input a step's number stands for: exactly what the rules saw when it was played. */
export function stepInput(code: number): RoundupInput {
  const pad = Math.floor(code / 4);
  const bell = (code & 2) !== 0;
  const swap = (code & 1) !== 0;
  if (pad === 0) return { x: 0, y: 0, bell, swap };
  const lean = Math.floor((pad - 1) / PAD_TURNS) + 1;
  const { x, y } = DIRECTIONS[(pad - 1) % PAD_TURNS];
  const scale = lean / PAD_LEAN;
  return { x: x * scale, y: y * scale, bell, swap };
}

/** An input rounded as the rules will see it, as it would be recorded. */
export function quantiseInput(input: RoundupInput) {
  return stepInput(stepCode(input));
}

/**
 * The inputs are written as runs of the same step, each run as a token. A run is mostly a small turn of the pad, a
 * stop, or a return to what was held two runs before (a thumb rocking back and forth), and each of those, if it is
 * short, is one character. Anything else is a character, the step's number in two, and a long count after that.
 *
 * - `0`-`V` (0-31): turn by -2, -1, +1 or +2 64ths, same lean, no buttons, for 1 to 8 steps.
 * - `W`-`l` (32-47): what was held two runs before, for 1 to 16 steps.
 * - `m`-`t` (48-55): let go of everything, for 1 to 8 steps.
 * - `u`-`_` (56-63): the step's number follows in two characters; 1 to 7 steps, or with `_`, a count of 8 or more
 *   follows, less 8, five bits to a character, lowest first, the last character below `W` and the others above.
 *
 * Each run has exactly one way to be written: the first of those that fits.
 */
const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
const VALUE = new Map([...ALPHABET].map((char, index) => [char, index]));
export const INPUTS_PATTERN = /^[0-9A-Za-z_-]*$/;

const TURNS = [-2, -1, 1, 2];
const TOKEN = { turn: 0, back: 32, stop: 48, full: 56, long: 63 } as const;

/** The turn from one step's pad to another's, if it is a small one at the same lean with no buttons pressed. */
function smallTurn(before: number, code: number) {
  const from = Math.floor(before / 4);
  const to = Math.floor(code / 4);
  if (from === 0 || to === 0 || code % 4 !== 0) return -1;
  const lean = Math.floor((from - 1) / PAD_TURNS);
  if (Math.floor((to - 1) / PAD_TURNS) !== lean) return -1;
  const turn = ((((to - from) % PAD_TURNS) + PAD_TURNS + PAD_TURNS / 2) % PAD_TURNS) - PAD_TURNS / 2;
  return TURNS.indexOf(turn);
}

/** The pad turned by one of `TURNS` from a step's, at the same lean, with no buttons. */
function turned(before: number, index: number) {
  const from = Math.floor(before / 4);
  const lean = Math.floor((from - 1) / PAD_TURNS);
  const way = (from - 1) % PAD_TURNS;
  return (1 + lean * PAD_TURNS + ((way + TURNS[index] + PAD_TURNS) % PAD_TURNS)) * 4;
}

/** A run as text, after the runs `before` (the last) and `earlier` (the one before it); -1 where there was none. */
function runText(code: number, count: number, before: number, earlier: number) {
  if (code === earlier && count <= 16) return ALPHABET[TOKEN.back + count - 1];
  const turn = before >= 0 && count <= 8 ? smallTurn(before, code) : -1;
  if (turn >= 0) return ALPHABET[TOKEN.turn + turn * 8 + count - 1];
  if (code === 0 && count <= 8) return ALPHABET[TOKEN.stop + count - 1];
  const step = ALPHABET[code >> 6] + ALPHABET[code & 63];
  if (count <= 7) return ALPHABET[TOKEN.full + count - 1] + step;
  let text = ALPHABET[TOKEN.long] + step;
  for (let rest = count - 8; ; rest = Math.floor(rest / 32)) {
    if (rest < 32) return text + ALPHABET[rest];
    text += ALPHABET[32 + (rest % 32)];
  }
}

/** Writes step numbers into the encoded string as they come, without keeping each one. */
export function createStepWriter() {
  const runs: string[] = [];
  let code = -1;
  let count = 0;
  let before = -1;
  let earlier = -1;
  let steps = 0;
  let length = 0;
  return {
    push(next: number) {
      steps++;
      if (next === code) {
        count++;
        return;
      }
      if (count > 0) {
        const text = runText(code, count, before, earlier);
        runs.push(text);
        length += text.length;
        earlier = before;
        before = code;
      }
      code = next;
      count = 1;
    },
    get steps() {
      return steps;
    },
    /** At least as long as the text will be: to give up on a record grown too long without writing it out. */
    get length() {
      return length + (count > 0 ? 1 : 0);
    },
    text() {
      return runs.join("") + (count > 0 ? runText(code, count, before, earlier) : "");
    },
  };
}

export function encodeSteps(codes: Iterable<number>) {
  const writer = createStepWriter();
  for (const code of codes) writer.push(code);
  return writer.text();
}

/**
 * Reads the encoded inputs run by run, calling `each` for every run. Returns the number of steps, or undefined if the
 * string is not exactly what `encodeSteps` would have written for some steps (an unknown step, two runs of the same
 * step in a row, a run written another way than its own), or if it holds more than `limit` steps.
 */
function readRuns(text: string, limit: number, each?: (code: number, count: number) => void) {
  let steps = 0;
  let before = -1;
  let earlier = -1;
  let at = 0;
  while (at < text.length) {
    const from = at;
    const token = VALUE.get(text[at++]);
    if (token == null) return undefined;
    let code: number;
    let count: number;
    if (token < TOKEN.back) {
      if (before < 0 || Math.floor(before / 4) === 0) return undefined;
      code = turned(before, Math.floor(token / 8));
      count = (token % 8) + 1;
    } else if (token < TOKEN.stop) {
      if (earlier < 0) return undefined;
      code = earlier;
      count = token - TOKEN.back + 1;
    } else if (token < TOKEN.full) {
      code = 0;
      count = token - TOKEN.stop + 1;
    } else {
      const high = VALUE.get(text[at++]);
      const low = VALUE.get(text[at++]);
      if (high == null || low == null) return undefined;
      code = high * 64 + low;
      if (token < TOKEN.long) count = token - TOKEN.full + 1;
      else {
        let rest = 0;
        for (let digit = 0, scale = 1; ; digit++, scale *= 32) {
          const value = VALUE.get(text[at++]);
          if (value == null || digit > 3) return undefined;
          rest += (value % 32) * scale;
          if (value < 32) break;
        }
        count = rest + 8;
      }
    }
    if (code > MAX_STEP_CODE || code === before) return undefined;
    // Only the one way of writing a run is accepted.
    if (runText(code, count, before, earlier) !== text.slice(from, at)) return undefined;
    steps += count;
    if (steps > limit) return undefined;
    each?.(code, count);
    earlier = before;
    before = code;
  }
  return steps;
}

/** How many steps the encoded inputs hold, or undefined if they are not well formed or are over `limit`. */
export function countSteps(text: string, limit = MAX_RUN_STEPS) {
  return readRuns(text, limit);
}

/** Every step's number, or undefined if the inputs are not well formed. */
export function decodeSteps(text: string, limit = MAX_RUN_STEPS) {
  const codes: number[] = [];
  const steps = readRuns(text, limit, (code, count) => {
    for (let index = 0; index < count; index++) codes.push(code);
  });
  return steps == null ? undefined : codes;
}

// Checking a record's shape: every field there, of the right kind and in range, and nothing else.

type Fields = Record<string, unknown>;

function isObject(value: unknown): value is Fields {
  return typeof value === "object" && value != null && !Array.isArray(value);
}

function hasExactly(value: Fields, keys: readonly string[]) {
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isWhole(value: unknown, low: number, high: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= low && value <= high;
}

function isInt32(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && (value | 0) === value;
}

const TOOLS = ["bell", "carrot", "lights"];
const MEDALS = ["gold", "silver", "bronze"];
/** Bounds loose enough for any tuning the game is likely to get, tight enough to keep nonsense out. */
const MOST = { level: 999, score: 99_999_999, hearts: 9, carrots: 9, lights: 9 } as const;
const DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const VERSION_PATTERN = /^[0-9A-Za-z.+-]{1,32}$/;
const ID_PATTERN = /^[0-9A-Za-z_-]{8,40}$/;

const RECORD_KEYS = ["format", "mission", "version", "seed", "daily", "start", "inputs", "steps", "result"] as const;
const START_KEYS = ["level", "score", "hearts", "carrots", "milk", "lights", "tool", "luck"] as const;
const END_KEYS = [
  "outcome",
  "reason",
  "score",
  "medal",
  "hearts",
  "carrots",
  "milk",
  "lights",
  "tool",
  "luck",
] as const;

function startProblem(start: unknown) {
  if (!isObject(start) || !hasExactly(start, START_KEYS)) return "start";
  if (!isWhole(start.level, 1, MOST.level)) return "start.level";
  if (!isWhole(start.score, 0, MOST.score)) return "start.score";
  if (!isWhole(start.hearts, 1, MOST.hearts)) return "start.hearts";
  if (!isWhole(start.carrots, 0, MOST.carrots)) return "start.carrots";
  if (typeof start.milk !== "boolean") return "start.milk";
  if (!isWhole(start.lights, 0, MOST.lights)) return "start.lights";
  if (!TOOLS.includes(start.tool as string)) return "start.tool";
  if (!isInt32(start.luck)) return "start.luck";
  return undefined;
}

function endProblem(end: unknown, start: Fields) {
  if (!isObject(end) || !hasExactly(end, END_KEYS)) return "result";
  if (end.outcome !== "cleared" && end.outcome !== "over") return "result.outcome";
  // A level lost has a reason and no medal; a level cleared, a medal and no reason.
  const over = end.outcome === "over";
  if (over ? end.reason !== "cookies" && end.reason !== "trampled" : end.reason !== null) return "result.reason";
  if (over ? end.medal !== null : !MEDALS.includes(end.medal as string)) return "result.medal";
  if (!isWhole(end.score, start.score as number, MOST.score)) return "result.score";
  if (!isWhole(end.hearts, over ? 0 : 1, over ? 0 : MOST.hearts)) return "result.hearts";
  if (!isWhole(end.carrots, 0, MOST.carrots)) return "result.carrots";
  if (typeof end.milk !== "boolean") return "result.milk";
  if (!isWhole(end.lights, 0, MOST.lights)) return "result.lights";
  if (!TOOLS.includes(end.tool as string)) return "result.tool";
  if (!isInt32(end.luck)) return "result.luck";
  return undefined;
}

/**
 * Checks that a value is a well-formed record, cheaply: its shape and ranges, and that its inputs decode to as many
 * steps as it says. Whether the inputs really give the result it claims takes a replay; see `replay.ts`.
 */
export function readRunRecord(value: unknown): { record: RunRecord } | { error: string } {
  if (!isObject(value) || !hasExactly(value, RECORD_KEYS)) return { error: "record" };
  if (value.format !== RUN_FORMAT) return { error: "format" };
  if (value.mission !== RUN_MISSION) return { error: "mission" };
  if (typeof value.version !== "string" || !VERSION_PATTERN.test(value.version)) return { error: "version" };
  if (!isInt32(value.seed)) return { error: "seed" };
  if (value.daily !== null && (typeof value.daily !== "string" || !DAY_PATTERN.test(value.daily))) {
    return { error: "daily" };
  }
  const startError = startProblem(value.start);
  if (startError != null) return { error: startError };
  const endError = endProblem(value.result, value.start as Fields);
  if (endError != null) return { error: endError };
  if (!isWhole(value.steps, 1, MAX_RUN_STEPS)) return { error: "steps" };
  if (typeof value.inputs !== "string" || value.inputs.length > MAX_INPUT_CHARS) return { error: "inputs" };
  if (!INPUTS_PATTERN.test(value.inputs) || countSteps(value.inputs) !== value.steps) return { error: "inputs" };
  return { record: value as RunRecord };
}

/** Checks a record as it was sent: its own id, the device's, and the record. */
export function readRunSubmission(value: unknown): { submission: RunSubmission } | { error: string } {
  if (!isObject(value) || !hasExactly(value, ["id", "device", "record"])) return { error: "submission" };
  if (typeof value.id !== "string" || !ID_PATTERN.test(value.id)) return { error: "id" };
  if (typeof value.device !== "string" || !ID_PATTERN.test(value.device)) return { error: "device" };
  const read = readRunRecord(value.record);
  if ("error" in read) return read;
  return { submission: { id: value.id, device: value.device, record: read.record } };
}
