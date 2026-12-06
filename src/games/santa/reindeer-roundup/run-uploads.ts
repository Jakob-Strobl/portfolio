/**
 * Sends each finished level's record to the site, for checking later. Off unless the site was built with
 * `VITE_PUBLIC_ROUNDUP_RUNS=1`, so it stays dark until there is somewhere to keep them.
 *
 * A record waits in this device's storage, under a key of its own, until the site has taken it: the last
 * `QUEUE_MAX` of them, sent oldest first. Whatever goes wrong (no storage, no network, a full day) it gives up quietly
 * and tries again when the next level ends. Nothing here may ever slow or break the game.
 *
 * The only thing that says who sent a record is a random id this browser makes once and keeps. No name, no cookie.
 */

import type { RunRecord, RunSubmission } from "./run-record";

export const RUN_UPLOADS = import.meta.env.VITE_PUBLIC_ROUNDUP_RUNS === "1";
export const RUNS_URL = "/api/santa/runs";
export const QUEUE_KEY = "santa-roundup-runs";
export const DEVICE_KEY = "santa-roundup-device";
export const QUEUE_MAX = 20;

/** Answers that will be the same however often the record is sent: it is dropped rather than tried again. */
const REFUSED = new Set([400, 405, 409, 413, 415, 422]);

export type UploadContext = {
  storage?: Pick<Storage, "getItem" | "setItem">;
  fetch?: typeof fetch;
};

function browser(): UploadContext {
  let storage: Storage | undefined;
  try {
    storage = globalThis.localStorage;
  } catch {
    // Storage switched off: nothing can wait to be sent.
  }
  return { storage, fetch: typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : undefined };
}

/** A random id: 32 hex digits. */
export function randomId() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const ID_PATTERN = /^[0-9a-f]{32}$/;

/** This browser's id, made the first time it is asked for. */
export function deviceId(storage: Pick<Storage, "getItem" | "setItem">) {
  const kept = storage.getItem(DEVICE_KEY);
  if (kept != null && ID_PATTERN.test(kept)) return kept;
  const made = randomId();
  storage.setItem(DEVICE_KEY, made);
  return made;
}

function readQueue(storage: Pick<Storage, "getItem">): RunSubmission[] {
  try {
    const kept: unknown = JSON.parse(storage.getItem(QUEUE_KEY) ?? "[]");
    if (!Array.isArray(kept)) return [];
    return kept.filter(
      (item): item is RunSubmission =>
        typeof item === "object" && item != null && typeof item.id === "string" && typeof item.record === "object",
    );
  } catch {
    return [];
  }
}

function writeQueue(storage: Pick<Storage, "setItem">, queue: RunSubmission[]) {
  storage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-QUEUE_MAX)));
}

let sending = false;

/** Sends what is waiting, oldest first, until it is all gone or something says to try again later. Never throws. */
export async function sendRuns(context: UploadContext = browser()) {
  const { storage, fetch } = context;
  if (sending || storage == null || fetch == null) return;
  sending = true;
  try {
    // At most what was waiting when it began, so a storage that will not let go cannot keep it sending.
    for (const { id } of readQueue(storage)) {
      const next = readQueue(storage).find((item) => item.id === id);
      if (next == null) continue;
      let response: Response;
      try {
        response = await fetch(RUNS_URL, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(next),
          keepalive: true,
        });
      } catch {
        // Offline, or the page is going: it waits for the next level's end.
        return;
      }
      if (!response.ok && !REFUSED.has(response.status)) return;
      writeQueue(
        storage,
        readQueue(storage).filter((item) => item.id !== id),
      );
    }
  } catch (error) {
    console.error("Could not send the game's records", error);
  } finally {
    sending = false;
  }
}

/** Keeps a finished level's record to be sent, and sends whatever is waiting. Never throws, and does not wait. */
export function queueRun(record: RunRecord, context: UploadContext = browser()) {
  try {
    const { storage } = context;
    if (storage == null) return;
    const queue = readQueue(storage);
    queue.push({ id: randomId(), device: deviceId(storage), record });
    writeQueue(storage, queue);
  } catch (error) {
    console.error("Could not keep the level's record", error);
    return;
  }
  void sendRuns(context);
}
