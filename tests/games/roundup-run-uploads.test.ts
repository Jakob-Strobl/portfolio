// @vitest-environment happy-dom
import type { RunRecord, RunSubmission } from "../../src/games/santa/reindeer-roundup/run-record";
import {
  DEVICE_KEY,
  QUEUE_KEY,
  QUEUE_MAX,
  queueRun,
  RUNS_URL,
  sendRuns,
} from "../../src/games/santa/reindeer-roundup/run-uploads";

function memory() {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
}

/** A stand-in for a record: the queue never looks inside one. */
function level(number: number) {
  return { start: { level: number } } as unknown as RunRecord;
}

function queued(storage: ReturnType<typeof memory>): RunSubmission[] {
  return JSON.parse(storage.kept.get(QUEUE_KEY) ?? "[]");
}

/** What was posted, in order. */
function sent(fetch: { mock: { calls: unknown[][] } }) {
  return fetch.mock.calls.map((call) => JSON.parse(String((call[1] as RequestInit).body)) as RunSubmission);
}

/** Lets the queue's sending run to its end. */
const settle = () => new Promise((done) => setTimeout(done, 0));

describe("Reindeer Roundup run uploads", () => {
  it("keeps a record under its own key, posts it with keepalive, and lets it go once it is taken", async () => {
    const storage = memory();
    const fetch = vi.fn(async () => new Response('{"ok":true}', { status: 201 }));
    queueRun(level(1), { storage, fetch });
    expect(queued(storage)).toHaveLength(1);
    await settle();
    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(RUNS_URL);
    expect(init).toMatchObject({ method: "POST", keepalive: true, headers: { "content-type": "application/json" } });
    const sent = JSON.parse(String(init.body)) as RunSubmission;
    expect(sent.record).toEqual(level(1));
    expect(sent.id).toMatch(/^[0-9a-f]{32}$/);
    expect(sent.device).toBe(storage.kept.get(DEVICE_KEY));
    expect(queued(storage)).toEqual([]);
    // Nothing else was touched: no cookies, and only the queue and the device's id in storage.
    expect(document.cookie).toBe("");
    expect([...storage.kept.keys()].sort()).toEqual([DEVICE_KEY, QUEUE_KEY].sort());
  });

  it("makes the device's id once and keeps it", async () => {
    const storage = memory();
    const fetch = vi.fn(async () => new Response(null, { status: 201 }));
    queueRun(level(1), { storage, fetch });
    await settle();
    queueRun(level(2), { storage, fetch });
    await settle();
    expect(new Set(sent(fetch).map((item) => item.device)).size).toBe(1);
  });

  it("keeps what the site could not take yet, and sends it first after the next level", async () => {
    const storage = memory();
    const full = vi.fn(async () => new Response(null, { status: 503 }));
    queueRun(level(1), { storage, fetch: full });
    await settle();
    const offline = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    queueRun(level(2), { storage, fetch: offline });
    await settle();
    expect(queued(storage).map((item) => item.record.start.level)).toEqual([1, 2]);

    const fine = vi.fn(async () => new Response(null, { status: 201 }));
    queueRun(level(3), { storage, fetch: fine });
    await settle();
    expect(sent(fine).map((item) => item.record.start.level)).toEqual([1, 2, 3]);
    expect(queued(storage)).toEqual([]);
  });

  it("drops a record the site will never take", async () => {
    const storage = memory();
    const stale = vi.fn(async () => new Response('{"ok":false,"error":"version"}', { status: 409 }));
    queueRun(level(1), { storage, fetch: stale });
    await settle();
    expect(queued(storage)).toEqual([]);
  });

  it("keeps no more than the last twenty", async () => {
    const storage = memory();
    const offline = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    for (let number = 1; number <= QUEUE_MAX + 5; number++) {
      queueRun(level(number), { storage, fetch: offline });
      await settle();
    }
    const left = queued(storage).map((item) => item.record.start.level);
    expect(left).toHaveLength(QUEUE_MAX);
    expect(left[0]).toBe(6);
    expect(left.at(-1)).toBe(QUEUE_MAX + 5);
  });

  it("never throws, whatever storage and the network do", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    const fetch = vi.fn(async () => new Response(null, { status: 201 }));
    expect(() => queueRun(level(1), { storage: broken, fetch })).not.toThrow();
    expect(() => queueRun(level(1), { storage: undefined, fetch })).not.toThrow();
    await expect(sendRuns({ storage: broken, fetch })).resolves.toBeUndefined();
    await settle();
    expect(fetch).not.toHaveBeenCalled();

    // A storage that will not let go of a record still only sends each one once.
    const stuck = memory();
    stuck.kept.set(QUEUE_KEY, JSON.stringify([{ id: "a".repeat(32), device: "b".repeat(32), record: level(1) }]));
    const sticky = { getItem: stuck.getItem, setItem: () => {} };
    const once = vi.fn(async () => new Response(null, { status: 201 }));
    await sendRuns({ storage: sticky, fetch: once });
    expect(once).toHaveBeenCalledOnce();
    errors.mockRestore();
  });
});
