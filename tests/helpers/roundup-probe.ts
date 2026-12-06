/**
 * Plays Reindeer Roundup from inputs that come out of a seeded integer sequence, and hashes the whole state, float
 * bits and all, every so often. The cross-engine test runs this in its own process and in another JavaScript engine,
 * and the hashes have to agree. Run directly (`bun tests/helpers/roundup-probe.ts '{"seed":1}'`), it prints them.
 */

import { createRoundup, type RoundupInput, stepRoundup } from "../../src/games/santa/reindeer-roundup/sim";

export type ProbeOptions = {
  seed: number;
  /** Levels to play, each from a fresh start, and steps on each. */
  levels: number;
  steps: number;
  /** A hash every this many steps. */
  every: number;
};

/** A seeded run of whole numbers (xorshift32): the same in every engine, since it never leaves 32-bit integers. */
function integers(seed: number) {
  let state = seed | 0 || 0x9e3779b9;
  return (below: number) => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % below;
  };
}

/**
 * Inputs a player might give: a direction held for a while, keys or a gentle lean of the pad, now and then a bell or
 * a swap. Every value is exact (eighths, or the keyboard's diagonal), so nothing here depends on the engine.
 */
export function probeInputs(seed: number) {
  const next = integers(seed);
  let held: RoundupInput = { x: 0, y: 0, bell: false };
  let left = 0;
  return (): RoundupInput => {
    if (left <= 0) {
      left = 1 + next(90);
      const kind = next(3);
      if (kind === 0) held = { x: 0, y: 0, bell: false };
      else if (kind === 1) {
        const x = next(3) - 1;
        const y = next(3) - 1;
        const diagonal = x !== 0 && y !== 0 ? Math.SQRT1_2 : 1;
        held = { x: x * diagonal, y: y * diagonal, bell: false };
      } else held = { x: (next(17) - 8) / 8, y: (next(17) - 8) / 8, bell: false };
    }
    left--;
    return { x: held.x, y: held.y, bell: next(40) === 0, swap: next(150) === 0 };
  };
}

/** FNV-1a over everything in a value: numbers by their 64 bits, so 0.1 + 0.2 and 0.3 hash differently. */
export function hashValue(value: unknown) {
  const view = new DataView(new ArrayBuffer(8));
  let low = 0x811c9dc5;
  let high = 0x01000193;
  const byte = (b: number) => {
    low = Math.imul(low ^ b, 0x01000193);
    high = Math.imul(high ^ b ^ (low >>> 24), 0x01000193);
  };
  const word = (text: string) => {
    for (let index = 0; index < text.length; index++) {
      const code = text.charCodeAt(index);
      byte(code & 0xff);
      byte(code >>> 8);
    }
    byte(0);
  };
  const walk = (item: unknown): void => {
    if (typeof item === "number") {
      byte(1);
      view.setFloat64(0, item);
      for (let index = 0; index < 8; index++) byte(view.getUint8(index));
    } else if (typeof item === "string") {
      byte(2);
      word(item);
    } else if (typeof item === "boolean") byte(item ? 3 : 4);
    else if (item === undefined) byte(5);
    else if (item === null) byte(6);
    else if (Array.isArray(item)) {
      byte(7);
      word(String(item.length));
      item.forEach(walk);
    } else if (typeof item === "object") {
      byte(8);
      for (const key of Object.keys(item)) {
        word(key);
        walk((item as Record<string, unknown>)[key]);
      }
    } else throw new Error(`Cannot hash a ${typeof item}`);
  };
  walk(value);
  return (high >>> 0).toString(16).padStart(8, "0") + (low >>> 0).toString(16).padStart(8, "0");
}

/** Hashes of the state at intervals, level after level, and a few facts to show the run went somewhere. */
export function probeRun(options: ProbeOptions) {
  const hashes: string[] = [];
  const seen = { bells: 0, cookies: 0, penned: 0, overs: 0, windy: 0, leaps: 0 };
  for (let level = 1; level <= options.levels; level++) {
    const input = probeInputs(options.seed + level);
    const state = createRoundup({ seed: options.seed, level });
    if (state.level.wind !== 0) seen.windy++;
    for (let step = 1; step <= options.steps; step++) {
      stepRoundup(state, input());
      seen.bells += state.events.filter((event) => event === "bell").length;
      seen.cookies += state.events.filter((event) => event === "cookie").length;
      seen.penned += state.events.filter((event) => event === "penned").length;
      seen.overs += state.events.filter((event) => event === "over").length;
      seen.leaps += state.events.filter((event) => event === "leap").length;
      if (step % options.every === 0 || step === options.steps) hashes.push(`${level}:${step}:${hashValue(state)}`);
    }
  }
  return { hashes, seen };
}

declare global {
  interface ImportMeta {
    main?: boolean;
  }
}

if (import.meta.main === true) {
  const options = JSON.parse(process.argv[2] ?? "{}") as ProbeOptions;
  const engine = typeof process.versions.bun === "string" ? `bun ${process.versions.bun}` : `node ${process.version}`;
  console.log(JSON.stringify({ engine, ...probeRun(options) }));
}
