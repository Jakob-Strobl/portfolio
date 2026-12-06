// @vitest-environment node
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { hashValue, type ProbeOptions, probeRun } from "../helpers/roundup-probe";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const GAME = resolve(ROOT, "src/games/santa/reindeer-roundup");

/**
 * The files whose arithmetic decides a run: the rules, the yards, the rounding of the pad and the replay, and everything
 * they import. Anything added to them later is picked up by following the imports.
 */
const ENTRIES = ["sim.ts", "level.ts", "run-record.ts", "replay.ts"];

/** The `Math` members that IEEE 754 pins down exactly, or that are only constants. Everything else may differ. */
const EXACT_MATH = new Set([
  "abs",
  "ceil",
  "floor",
  "round",
  "trunc",
  "sign",
  "min",
  "max",
  "sqrt",
  "imul",
  "fround",
  "clz32",
  "PI",
  "E",
  "LN2",
  "LN10",
  "LOG2E",
  "LOG10E",
  "SQRT1_2",
  "SQRT2",
]);

function withoutComments(source: string) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

/** What in a file's code could give different answers in different engines, or on different runs. */
function unportable(source: string) {
  const code = withoutComments(source);
  const found: string[] = [];
  for (const match of code.matchAll(/(?<![\w.$])Math\.(\w+)/g)) {
    if (!EXACT_MATH.has(match[1])) found.push(match[0]);
  }
  for (const match of code.matchAll(/\bDate\b|performance\.now|crypto\.|\*\*/g)) found.push(match[0]);
  return found;
}

/** The game files a set of entry files import, followed all the way, type-only imports left out. */
function importClosure(entries: string[]) {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/^import\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)";/gm)) {
      visit(resolve(dirname(file), match[1].endsWith(".ts") ? match[1] : `${match[1]}.ts`));
    }
  };
  entries.forEach((entry) => visit(resolve(GAME, entry)));
  return [...seen];
}

describe("Reindeer Roundup determinism", () => {
  it("finds the kinds of call it is looking for", () => {
    expect(unportable("const a = Math.sin(1) + Math.abs(-1); // Math.cos in a comment")).toEqual(["Math.sin"]);
    expect(unportable("const b = Math.random() * 2 ** 3; /* Math.exp */ const c = Date.now();")).toEqual([
      "Math.random",
      "**",
      "Date",
    ]);
    expect(unportable("const d = PortableMath.atan2(1, 2) + Math.floor(Math.PI);")).toEqual([]);
  });

  it("keeps every engine-dependent Math call, clock and random number out of the rules and the yards", () => {
    const files = importClosure(ENTRIES);
    // The rules import the yards, the kinds of deer, the achievements and the portable math, at least.
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const file of files) {
      expect(unportable(readFileSync(file, "utf8")), file.slice(ROOT.length + 1)).toEqual([]);
    }
  });

  it("hashes floats by their bits", () => {
    expect(hashValue({ a: 0.1 + 0.2 })).not.toBe(hashValue({ a: 0.3 }));
    expect(hashValue({ a: 0 })).not.toBe(hashValue({ a: -0 }));
    expect(hashValue({ a: [1, "x"] })).toBe(hashValue({ a: [1, "x"] }));
  });

  // Several yards, a minute each, from inputs that never touch an engine's own maths: wind, ice, ledges and deer
  // leaping off them, streams, bells, cookies and belches all come up.
  const PROBE: ProbeOptions = { seed: 20261205, levels: 8, steps: 3600, every: 300 };
  const here = typeof process.versions.bun === "string" ? "bun" : "node";
  // Bun runs JavaScriptCore; Node runs V8. Node cannot load the sources without a build step, so only a test run
  // under Node has another engine to ask.
  const other = here === "node" ? spawnSync("bun", ["--version"], { encoding: "utf8" }) : undefined;
  const otherReady = other != null && other.status === 0;
  if (!otherReady) {
    console.warn(
      here === "bun"
        ? "Skipping the cross-engine replay test: it runs under Node, and asks Bun."
        : "Skipping the cross-engine replay test: Bun is not installed.",
    );
  }

  it.skipIf(!otherReady)(
    "plays the same inputs to the same bits in V8 (Node) and JavaScriptCore (Bun)",
    () => {
      const mine = probeRun(PROBE);
      const child = spawnSync("bun", [resolve(ROOT, "tests/helpers/roundup-probe.ts"), JSON.stringify(PROBE)], {
        cwd: ROOT,
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
      });
      expect(child.status, child.stderr).toBe(0);
      const theirs = JSON.parse(child.stdout.trim().split("\n").at(-1) ?? "{}") as ReturnType<typeof probeRun> & {
        engine: string;
      };
      expect(theirs.engine).toMatch(/^bun /);
      // The run has to have done something worth comparing.
      expect(mine.seen.bells).toBeGreaterThan(50);
      expect(mine.seen.cookies).toBeGreaterThan(5);
      expect(mine.seen.windy).toBeGreaterThan(0);
      expect(mine.seen.leaps).toBeGreaterThan(0);
      expect(mine.hashes).toHaveLength(PROBE.levels * (PROBE.steps / PROBE.every));
      expect(theirs.seen).toEqual(mine.seen);
      // Compared one at a time, so a failure says where the two engines first parted.
      const first = mine.hashes.findIndex((hash, index) => theirs.hashes[index] !== hash);
      expect(first, `first differs at ${mine.hashes[first]} vs ${theirs.hashes[first]}`).toBe(-1);
    },
    60_000,
  );
});
