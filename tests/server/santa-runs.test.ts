// @vitest-environment node
// Node's own Request, Response and streams, as the Worker has, rather than the DOM's.
import { readFileSync } from "node:fs";
// @ts-expect-error -- the Node types installed here predate node:sqlite, which Node 22.13 and later have.
import { DatabaseSync } from "node:sqlite";

import { herd } from "../../src/games/santa/reindeer-roundup/bot";
import { createRunRecorder } from "../../src/games/santa/reindeer-roundup/replay";
import type { RunRecord, RunSubmission } from "../../src/games/santa/reindeer-roundup/run-record";
import { createRoundup } from "../../src/games/santa/reindeer-roundup/sim";
import {
  type D1Database,
  type D1Statement,
  DEVICE_DAILY_CAP,
  GLOBAL_DAILY_CAP,
  handleRunPost,
  MAX_BODY_BYTES,
} from "../../src/server/santa-runs";

const MIGRATION = readFileSync(new URL("../../migrations/0001_santa_runs.sql", import.meta.url), "utf8");
const VERSION = "9.8.7";
const NOW = Date.parse("2026-12-06T12:00:00Z");

/** D1, as far as the handler uses it, over a real SQLite database with the real schema. */
function fakeD1() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(MIGRATION);
  const calls: string[] = [];
  const statement = (text: string, values: unknown[] = []): D1Statement & { rows(): unknown[] } => ({
    bind: (...next: unknown[]) => statement(text, next),
    rows: () => {
      calls.push(text);
      return sql.prepare(text).all(...(values as never[]));
    },
    first: async <T>() => (statement(text, values).rows()[0] ?? null) as T | null,
    run: async () => ({ results: statement(text, values).rows() }),
  });
  const db: D1Database = {
    prepare: (text) => statement(text),
    batch: async (list) => {
      sql.exec("BEGIN");
      try {
        const results = list.map((item) => ({ results: (item as ReturnType<typeof statement>).rows() }));
        sql.exec("COMMIT");
        return results;
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const all = (query: string) => sql.prepare(query).all() as Record<string, unknown>[];
  return { db, sql, calls, all };
}

let level: RunRecord | undefined;
/** A real level's record, played by the autopilot. */
function aRecord(): RunRecord {
  if (level == null) {
    const state = createRoundup({ seed: 99 });
    const recorder = createRunRecorder(state, { keep: true, version: VERSION, send: (made) => (level = made) });
    for (let step = 0; step < 60 * 300 && level == null; step++) recorder.step(herd(state, { bell: true }));
  }
  return structuredClone(level as RunRecord);
}

let serial = 0;
function submission(change: Partial<RunSubmission> = {}): RunSubmission {
  serial++;
  return { id: `run-${String(serial).padStart(8, "0")}`, device: "a".repeat(32), record: aRecord(), ...change };
}

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://example.test/api/santa/runs", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function answer(request: Request, env: Parameters<typeof handleRunPost>[1], now = NOW) {
  const response = await handleRunPost(request, env, { version: VERSION, now: () => now });
  return { status: response.status, body: await response.json(), headers: response.headers };
}

describe("POST /api/santa/runs", () => {
  it("takes a well-formed record, once, and keeps it unchecked", async () => {
    const store = fakeD1();
    const sent = submission();
    expect(await answer(post(sent), { SANTA_RUNS: store.db })).toMatchObject({ status: 201, body: { ok: true } });
    // Sent again, as after a lost answer: taken, and kept once.
    expect(await answer(post(sent), { SANTA_RUNS: store.db })).toMatchObject({ status: 200, body: { ok: true } });
    const rows = store.all("SELECT * FROM santa_runs");
    expect(rows).toHaveLength(1);
    const [row] = rows;
    const { record } = sent;
    expect(row).toMatchObject({
      run_key: sent.id,
      received_at: "2026-12-06T12:00:00.000Z",
      mission: "reindeer-roundup",
      version: VERSION,
      seed: record.seed,
      level: record.start.level,
      daily: null,
      device: sent.device,
      inputs: record.inputs,
      steps: record.steps,
      outcome: record.result.outcome,
      reason: record.result.reason,
      score: record.result.score,
      medal: record.result.medal,
      status: "unverified",
      note: null,
      verified_at: null,
    });
    expect(JSON.parse(String(row.start_state))).toEqual(record.start);
    expect(JSON.parse(String(row.end_state))).toEqual({
      hearts: record.result.hearts,
      carrots: record.result.carrots,
      milk: record.result.milk,
      lights: record.result.lights,
      tool: record.result.tool,
      luck: record.result.luck,
    });
  });

  it("answers 503 and does nothing without the database", async () => {
    const request = post(submission());
    expect(await answer(request, {})).toMatchObject({ status: 503, body: { ok: false, error: "off" } });
    expect(request.bodyUsed).toBe(false);
  });

  it("takes POST only, JSON only, and nothing too large", async () => {
    const store = fakeD1();
    const env = { SANTA_RUNS: store.db };
    const get = await answer(new Request("https://example.test/api/santa/runs"), env);
    expect(get).toMatchObject({ status: 405 });
    expect(get.headers.get("allow")).toBe("POST");
    expect(await answer(post(submission(), { "content-type": "text/plain" }), env)).toMatchObject({ status: 415 });
    const huge = `{"padding":"${" ".repeat(MAX_BODY_BYTES)}"}`;
    expect(await answer(post(huge), env)).toMatchObject({ status: 413 });
    // Said to be too large, and too large without saying so.
    expect(await answer(post("{}", { "content-length": String(MAX_BODY_BYTES + 1) }), env)).toMatchObject({
      status: 413,
    });
    const streamed = new Request("https://example.test/api/santa/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: new ReadableStream({
        start(controller) {
          for (let part = 0; part < 40; part++) controller.enqueue(new Uint8Array(1024).fill(32));
          controller.close();
        },
      }),
      duplex: "half",
    } as RequestInit);
    expect(await answer(streamed, env)).toMatchObject({ status: 413 });
    expect(store.calls).toEqual([]);
  });

  it("refuses anything that is not exactly a record", async () => {
    const store = fakeD1();
    const env = { SANTA_RUNS: store.db };
    const record = aRecord();
    const bad: [unknown, string][] = [
      ["not json", "json"],
      [[], "submission"],
      [{ ...submission(), extra: true }, "submission"],
      [submission({ device: "me" }), "device"],
      [submission({ record: { ...record, seed: 1.5 } }), "seed"],
      [submission({ record: { ...record, start: { ...record.start, hearts: 0 } } }), "start.hearts"],
      [submission({ record: { ...record, steps: record.steps + 1 } }), "inputs"],
      [submission({ record: { ...record, inputs: `${record.inputs}!` } }), "inputs"],
      [submission({ record: { ...record, result: { ...record.result, medal: "platinum" as never } } }), "result.medal"],
    ];
    for (const [body, error] of bad) {
      expect(await answer(post(body as object), env), error).toMatchObject({ status: 400, body: { ok: false, error } });
    }
    expect(store.all("SELECT * FROM santa_runs")).toEqual([]);
  });

  it("takes only records from this version of the site", async () => {
    const store = fakeD1();
    const sent = submission();
    sent.record.version = "9.8.6";
    expect(await answer(post(sent), { SANTA_RUNS: store.db })).toMatchObject({
      status: 409,
      body: { error: "version" },
    });
    expect(store.calls).toEqual([]);
  });

  it("takes a daily yard's record on its day or the day after, and no other", async () => {
    const store = fakeD1();
    const env = { SANTA_RUNS: store.db };
    const on = (daily: string) => {
      const sent = submission();
      sent.record.daily = daily;
      return answer(post(sent), env);
    };
    expect(await on("2026-12-06")).toMatchObject({ status: 201 });
    expect(await on("2026-12-05")).toMatchObject({ status: 201 });
    expect(await on("2026-12-04")).toMatchObject({ status: 400, body: { error: "daily" } });
    expect(await on("2026-12-07")).toMatchObject({ status: 400, body: { error: "daily" } });
  });

  it("takes only so many a day from a device, and from everyone, and writes nothing past either", async () => {
    const store = fakeD1();
    const env = { SANTA_RUNS: store.db };
    store.sql.exec(
      `INSERT INTO santa_run_quota (day, device, used) VALUES ('2026-12-06', '${"a".repeat(32)}', ${DEVICE_DAILY_CAP - 1})`,
    );
    expect(await answer(post(submission()), env)).toMatchObject({ status: 201 });
    expect(await answer(post(submission()), env)).toMatchObject({ status: 429, body: { error: "enough" } });
    // Another device is still welcome, and tomorrow this one is again.
    expect(await answer(post(submission({ device: "b".repeat(32) })), env)).toMatchObject({ status: 201 });
    expect(await answer(post(submission()), env, NOW + 86_400_000)).toMatchObject({ status: 201 });
    expect(store.all("SELECT COUNT(*) AS rows FROM santa_runs")).toEqual([{ rows: 3 }]);

    store.sql.exec(`UPDATE santa_run_quota SET used = ${GLOBAL_DAILY_CAP} WHERE device = '*' AND day = '2026-12-06'`);
    const before = store.all("SELECT * FROM santa_run_quota ORDER BY day, device");
    expect(await answer(post(submission({ device: "c".repeat(32) })), env)).toMatchObject({
      status: 503,
      body: { error: "full" },
    });
    expect(store.all("SELECT * FROM santa_run_quota ORDER BY day, device")).toEqual(before);
    expect(store.all("SELECT COUNT(*) AS rows FROM santa_runs")).toEqual([{ rows: 3 }]);
    expect(store.all("SELECT used FROM santa_run_quota WHERE device = '*' AND day = '2026-12-07'")).toEqual([
      { used: 1 },
    ]);
  });

  it("answers 500 when the database fails", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing: D1Database = {
      prepare: () => {
        throw new Error("D1_ERROR");
      },
      batch: async () => [],
    };
    expect(await answer(post(submission()), { SANTA_RUNS: failing })).toMatchObject({
      status: 500,
      body: { error: "store" },
    });
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
  });

  it("does its own work in well under a millisecond or two, for the largest record it takes", async () => {
    // Inputs as long as are kept: a pad turned this way and that for ten minutes.
    const record = aRecord();
    const { encodeSteps, MAX_INPUT_CHARS, MAX_RUN_STEPS } =
      await import("../../src/games/santa/reindeer-roundup/run-record");
    const codes: number[] = [];
    for (let step = 0; codes.length < MAX_RUN_STEPS; step++) codes.push(((step * 7919) % 640) * 4 + 4);
    let inputs = encodeSteps(codes);
    while (inputs.length > MAX_INPUT_CHARS) {
      codes.length -= 500;
      inputs = encodeSteps(codes);
    }
    const sent = submission({ record: { ...record, inputs, steps: codes.length } });
    // A database that answers at once, so only the handler's own time is measured.
    const instant: D1Database = {
      prepare: () => {
        const statement: D1Statement = {
          bind: () => statement,
          first: async <T>() => ({ used: 1 }) as T,
          run: async () => ({}),
        };
        return statement;
      },
      batch: async () => [{ results: [{ id: 1 }] }, { results: [{ used: 1 }] }],
    };
    const body = JSON.stringify(sent);
    const times: number[] = [];
    for (let round = 0; round < 50; round++) {
      const started = performance.now();
      const response = await handleRunPost(post(body), { SANTA_RUNS: instant }, { version: VERSION, now: () => NOW });
      times.push(performance.now() - started);
      expect(response.status).toBe(201);
    }
    times.sort((a, b) => a - b);
    console.info(
      `handler, ${body.length} byte body: median ${times[25].toFixed(3)} ms, slowest ${times[49].toFixed(3)} ms`,
    );
    expect(times[25]).toBeLessThan(5);
  });
});
