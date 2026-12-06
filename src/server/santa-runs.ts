/**
 * Takes in the records of finished levels that Santa's missions send (see `reindeer-roundup/run-uploads.ts`) and
 * keeps them in Cloudflare D1, unchecked. Checking a record means replaying it, which takes longer than a request on
 * the free plan may run, so that is done later, offline (`scripts/verify-santa-runs.ts`).
 *
 * This only does what is cheap: the method, the size, the record's shape and ranges, the site version, and how many
 * records today, from this device and from everyone. It keeps no address and sets no cookie.
 */

import { readRunSubmission, type RunSubmission } from "~/games/santa/reindeer-roundup/run-record";

/** The parts of Cloudflare's D1 client this uses. */
export type D1Statement = {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
};
export type D1Database = {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<{ results?: unknown[] }[]>;
};

export type SantaRunsEnv = { SANTA_RUNS?: D1Database };

/** The largest body taken. A ten-minute level's record is well under it. */
export const MAX_BODY_BYTES = 32 * 1024;
/** Records taken a day from one device, and from everyone together, so storage grows by a bounded amount. */
export const DEVICE_DAILY_CAP = 200;
export const GLOBAL_DAILY_CAP = 2000;
/** What a device is counted as in the quota table when it is everyone. */
const EVERYONE = "*";

function reply(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });
}

/** Reads a body, giving up as soon as it is longer than `limit` bytes. Undefined if it was. */
async function readCapped(request: Request, limit: number) {
  if (request.body == null) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** A day as YYYY-MM-DD, in UTC, as the game names a daily yard. */
function dayOf(time: number) {
  return new Date(time).toISOString().slice(0, 10);
}

export type SantaRunsOptions = {
  /** The site version this server was built as. Only records from the same version are taken. */
  version?: string;
  now?: () => number;
};

/**
 * Answers `POST /api/santa/runs`. A pure function of the request and the environment's bindings: without the
 * `SANTA_RUNS` database it answers 503 and does nothing.
 *
 * 201 taken; 200 already taken; 400 not a record; 405 not a POST; 409 another site version; 413 too large; 415 not
 * JSON; 429 this device has sent enough today; 503 no database, or everyone has sent enough today; 500 the database
 * failed.
 */
export async function handleRunPost(request: Request, env: SantaRunsEnv, options: SantaRunsOptions = {}) {
  if (request.method !== "POST") return reply(405, { ok: false, error: "method" }, { allow: "POST" });
  const db = env.SANTA_RUNS;
  if (db == null) return reply(503, { ok: false, error: "off" });
  const type = request.headers.get("content-type") ?? "";
  if (!/^application\/json\s*(;|$)/i.test(type)) return reply(415, { ok: false, error: "type" });
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return reply(413, { ok: false, error: "size" });
  const text = await readCapped(request, MAX_BODY_BYTES);
  if (text == null) return reply(413, { ok: false, error: "size" });

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { ok: false, error: "json" });
  }
  const read = readRunSubmission(body);
  if ("error" in read) return reply(400, { ok: false, error: read.error });
  const { submission } = read;
  const { record } = submission;
  const version = options.version ?? process.env.PROJECT_VERSION;
  if (record.version !== version) return reply(409, { ok: false, error: "version" });

  const now = (options.now ?? Date.now)();
  const today = dayOf(now);
  // A daily yard is today's, or yesterday's for a level finished after midnight and sent a little later.
  if (record.daily != null && record.daily !== today && record.daily !== dayOf(now - 86_400_000)) {
    return reply(400, { ok: false, error: "daily" });
  }

  try {
    const everyone = await db
      .prepare("SELECT used FROM santa_run_quota WHERE day = ?1 AND device = ?2")
      .bind(today, EVERYONE)
      .first<{ used: number }>();
    if (everyone != null && everyone.used >= GLOBAL_DAILY_CAP) return reply(503, { ok: false, error: "full" });
    // Counted for the device first; once it has sent its share, nothing more is written for it today.
    const device = await countOne(db, today, submission.device, DEVICE_DAILY_CAP).first<{ used: number }>();
    if (device == null) return reply(429, { ok: false, error: "enough" });
    const [inserted] = await db.batch([insertRun(db, submission, now), countOne(db, today, EVERYONE)]);
    const taken = (inserted.results ?? []).length > 0;
    return reply(taken ? 201 : 200, { ok: true });
  } catch (error) {
    console.error("Could not keep a game record", error);
    return reply(500, { ok: false, error: "store" });
  }
}

/** Adds one to a day's count, unless it is already at `cap`. Returns the new count, or no row if it was full. */
function countOne(db: D1Database, day: string, device: string, cap = Number.MAX_SAFE_INTEGER) {
  return db
    .prepare(
      "INSERT INTO santa_run_quota (day, device, used) VALUES (?1, ?2, 1) " +
        "ON CONFLICT (day, device) DO UPDATE SET used = used + 1 WHERE used < ?3 RETURNING used",
    )
    .bind(day, device, cap);
}

function insertRun(db: D1Database, submission: RunSubmission, now: number) {
  const { record } = submission;
  const { outcome, reason, score, medal, ...end } = record.result;
  return db
    .prepare(
      "INSERT INTO santa_runs (run_key, received_at, mission, version, seed, level, daily, device, start_state, " +
        "inputs, steps, outcome, reason, score, medal, end_state) " +
        "VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16) " +
        "ON CONFLICT (run_key) DO NOTHING RETURNING id",
    )
    .bind(
      submission.id,
      new Date(now).toISOString(),
      record.mission,
      record.version,
      record.seed,
      record.start.level,
      record.daily,
      submission.device,
      JSON.stringify(record.start),
      record.inputs,
      record.steps,
      outcome,
      reason,
      score,
      medal,
      JSON.stringify(end),
    );
}
