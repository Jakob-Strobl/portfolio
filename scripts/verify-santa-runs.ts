/**
 * Checks the game records the site has kept (see docs/deployment.md, "Keep game records"). Offline: it reads a JSON
 * export of the rows, replays each unchecked record with the rules at this checkout, checks that each level starts
 * where the one before it left off, prints a short report, and writes the SQL that marks each row verified or
 * rejected. It touches no network and needs no credentials; applying the SQL is left to the owner.
 *
 *   bun scripts/verify-santa-runs.ts runs.json [verdicts.sql]
 *
 * A record from another site version is not judged: its rules may differ. Check out that version's tag (`v0.16.0`)
 * and run this again there.
 */

import { readFileSync, writeFileSync } from "node:fs";

import Package from "../package.json" with { type: "json" };
import { dailySeed } from "../src/games/santa/reindeer-roundup/mission";
import { verifyRun } from "../src/games/santa/reindeer-roundup/replay";
import { readRunRecord, RUN_FORMAT, type RunRecord } from "../src/games/santa/reindeer-roundup/run-record";
import { TUNING } from "../src/games/santa/reindeer-roundup/sim";

/** A row of `santa_runs`, as `wrangler d1 execute --json` gives it. */
export type RunRow = {
  id: number;
  run_key?: string;
  received_at?: string;
  mission: string;
  version: string;
  seed: number;
  level: number;
  daily: string | null;
  device: string;
  start_state: string;
  inputs: string;
  steps: number;
  outcome: string;
  reason: string | null;
  score: number;
  medal: string | null;
  end_state: string;
  status: string;
  note?: string | null;
};

export type Verdict =
  | { id: number; status: "verified" | "rejected"; note: string | null }
  | { id: number; status: "waiting"; note: string }
  | { id: number; status: "other-version"; note: string; version: string };

/** The rows in an export: a plain list of rows, or what `wrangler d1 execute --json` prints. */
export function rowsOf(exported: unknown): RunRow[] {
  if (!Array.isArray(exported)) throw new Error("The export is not a JSON list");
  if (exported.every((item) => typeof item === "object" && item != null && Array.isArray(item.results))) {
    return exported.flatMap((item) => item.results as RunRow[]);
  }
  return exported as RunRow[];
}

/** The record a row holds, as the game made it, or why it cannot be read. */
function recordOf(row: RunRow): { record: RunRecord } | { error: string } {
  try {
    const end = JSON.parse(row.end_state) as Record<string, unknown>;
    return readRunRecord({
      format: RUN_FORMAT,
      mission: row.mission,
      version: row.version,
      seed: row.seed,
      daily: row.daily,
      start: JSON.parse(row.start_state),
      inputs: row.inputs,
      steps: row.steps,
      result: { outcome: row.outcome, reason: row.reason, score: row.score, medal: row.medal, ...end },
    });
  } catch {
    return { error: "not JSON" };
  }
}

/**
 * Whether a level starts as a run does from nothing: no score, empty pockets, the bell in hand, the luck at the seed,
 * and full hearts, or fewer: a heart lost in an attempt given up, which leaves no record, stays lost.
 */
function isFresh(record: RunRecord) {
  const { start } = record;
  return (
    start.score === 0 &&
    start.hearts <= TUNING.hearts &&
    start.carrots === 0 &&
    !start.milk &&
    start.lights === 0 &&
    start.tool === "bell" &&
    start.luck === record.seed
  );
}

/**
 * What is wrong with where a level starts, given the record before it from the same device and seed, or undefined.
 *
 * A daily yard starts from level 1 with nothing and full hearts, and each later level goes straight on from the one
 * before. An ordinary run starts on level 1 with nothing; after a level is lost, that level starts over with nothing;
 * after a level is cleared, the next starts with its score and pockets, with as many hearts or fewer (a heart lost in
 * an attempt given up is not got back, and one gained in it is not kept), and with its luck and tool in hand, or,
 * picked up on a later visit or started over, with the luck at the seed and the bell in hand.
 */
export function chainProblem(record: RunRecord, before: RunRecord | undefined): string | undefined {
  const { start } = record;
  if (record.daily != null) {
    if (record.seed !== dailySeed(record.daily)) return `daily: the seed is not ${record.daily}'s`;
    if (start.level === 1) {
      // Nothing of a daily yard is kept between attempts, a lost heart included.
      return isFresh(record) && start.hearts === TUNING.hearts ? undefined : "daily: level 1 must start with nothing";
    }
    if (before == null || before.daily !== record.daily) return `daily: nothing before level ${start.level}`;
    if (before.start.level !== start.level - 1 || before.result.outcome !== "cleared") {
      return `daily: level ${start.level} does not follow level ${before.start.level} ${before.result.outcome}`;
    }
    const keys = ["score", "hearts", "carrots", "milk", "lights", "tool", "luck"] as const;
    const off = keys.filter((key) => start[key] !== before.result[key]);
    return off.length === 0 ? undefined : `daily: starts with another ${off.join(", ")} than the last level left`;
  }
  if (start.level === 1 && isFresh(record)) return undefined;
  if (before == null) return `no record before level ${start.level}`;
  if (before.result.outcome === "over") {
    if (start.level === before.start.level && isFresh(record)) return undefined;
    return `after level ${before.start.level} was lost, level ${start.level} does not start it over with nothing`;
  }
  if (start.level !== before.start.level + 1) {
    return `level ${start.level} does not follow level ${before.start.level}, cleared`;
  }
  const end = before.result;
  const off: string[] = (["score", "carrots", "milk", "lights"] as const).filter((key) => start[key] !== end[key]);
  if (start.hearts > end.hearts) off.push("hearts");
  const straightOn = start.luck === end.luck && start.tool === end.tool;
  const pickedUp = start.luck === record.seed && start.tool === "bell";
  if (!straightOn && !pickedUp) off.push("luck");
  return off.length === 0 ? undefined : `starts with another ${off.join(", ")} than the last level left`;
}

/**
 * Judges every unverified row among `rows`, which should hold, for each device and seed with anything unverified,
 * all of its rows (the export query in the runbook does that), so a chain can be followed from its start.
 */
export function verifyRows(rows: RunRow[], version: string): Verdict[] {
  const groups = new Map<string, RunRow[]>();
  for (const row of [...rows].sort((a, b) => a.id - b.id)) {
    const key = `${row.mission}\n${row.device}\n${row.seed}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const verdicts: Verdict[] = [];
  for (const group of groups.values()) {
    let before: { row: RunRow; record?: RunRecord; standing: string } | undefined;
    for (const row of group) {
      const read = recordOf(row);
      const record = "record" in read ? read.record : undefined;
      let standing = row.status;
      if (row.status === "unverified") {
        const verdict = judge(row, read, before, version);
        verdicts.push(verdict);
        standing = verdict.status === "verified" || verdict.status === "rejected" ? verdict.status : "waiting";
      }
      before = { row, record, standing };
    }
  }
  return verdicts.sort((a, b) => a.id - b.id);
}

function judge(
  row: RunRow,
  read: { record: RunRecord } | { error: string },
  before: { row: RunRow; record?: RunRecord; standing: string } | undefined,
  version: string,
): Verdict {
  const { id } = row;
  if (row.version !== version) {
    return {
      id,
      status: "other-version",
      note: `played on ${row.version}: check out v${row.version} to verify`,
      version: row.version,
    };
  }
  if ("error" in read) return { id, status: "rejected", note: `malformed: ${read.error}` };
  const { record } = read;
  const replay = verifyRun(record);
  if (!replay.ok) return { id, status: "rejected", note: `replay: ${replay.differences.join("; ")}` };
  // A level that starts with nothing needs nothing before it.
  const fresh = record.start.level === 1 && isFresh(record);
  const anchored = before?.record;
  if (!fresh && before != null) {
    if (before.standing === "rejected")
      return { id, status: "rejected", note: `chain: follows rejected #${before.row.id}` };
    if (before.standing !== "verified") {
      return { id, status: "waiting", note: `chain: waits on #${before.row.id}, not yet verified` };
    }
  }
  const problem = chainProblem(record, anchored);
  if (problem != null) return { id, status: "rejected", note: `chain: ${problem}` };
  return { id, status: "verified", note: null };
}

function quote(text: string) {
  return `'${text.replaceAll("'", "''")}'`;
}

/** The SQL that records the verdicts, and clears out the daily counts no longer needed. */
export function verdictSql(verdicts: Verdict[], now: Date) {
  const at = quote(now.toISOString());
  const lines = ["-- Verdicts on Santa's mission records, from scripts/verify-santa-runs.ts."];
  for (const verdict of verdicts) {
    if (verdict.status !== "verified" && verdict.status !== "rejected") continue;
    const note = verdict.note == null ? "NULL" : quote(verdict.note.slice(0, 500));
    lines.push(
      `UPDATE santa_runs SET status = '${verdict.status}', note = ${note}, verified_at = ${at} ` +
        `WHERE id = ${verdict.id} AND status = 'unverified';`,
    );
  }
  const old = new Date(now.getTime() - 2 * 86_400_000).toISOString().slice(0, 10);
  lines.push(`DELETE FROM santa_run_quota WHERE day < ${quote(old)};`);
  return `${lines.join("\n")}\n`;
}

/** A few lines saying what was found. */
export function report(verdicts: Verdict[]) {
  const count = (status: Verdict["status"]) => verdicts.filter((verdict) => verdict.status === status).length;
  const lines = [
    `${verdicts.length} unverified: ${count("verified")} verified, ${count("rejected")} rejected, ` +
      `${count("waiting")} waiting on an earlier record, ${count("other-version")} from another version.`,
  ];
  const versions = new Map<string, number>();
  for (const verdict of verdicts) {
    if (verdict.status === "rejected" || verdict.status === "waiting")
      lines.push(`  #${verdict.id} ${verdict.status}: ${verdict.note}`);
    if (verdict.status === "other-version") {
      versions.set(verdict.version, (versions.get(verdict.version) ?? 0) + 1);
    }
  }
  for (const [played, total] of versions) {
    lines.push(`  ${total} from ${played}: check out the v${played} tag and run this again there to verify them.`);
  }
  return lines;
}

if (import.meta.main === true) {
  const [input, output = "santa-run-verdicts.sql"] = process.argv.slice(2);
  if (input == null) {
    console.error("Usage: bun scripts/verify-santa-runs.ts runs.json [verdicts.sql]");
    process.exit(1);
  }
  const verdicts = verifyRows(rowsOf(JSON.parse(readFileSync(input, "utf8"))), Package.version);
  for (const line of report(verdicts)) console.log(line);
  writeFileSync(output, verdictSql(verdicts, new Date()));
  console.log(`Wrote ${output}. Apply it with wrangler (see docs/deployment.md).`);
}
