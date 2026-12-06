import type { Medal } from "./sim";

/**
 * What Reindeer Roundup remembers on the device between visits: where the game picks up, and the records so far. It is
 * kept as one line of JSON; anything missing or odd in it reads as a fresh start.
 */
export type RoundupSave = {
  /** The level the game picks up on, the seed of the run it belongs to, and the score that run had on reaching it. */
  level: number;
  seed?: number;
  score: number;
  /** The hearts Santa has left in that run, and what he was carrying. */
  hearts: number;
  carrots: number;
  milk: boolean;
  lights: number;
  /** The best score of any run. */
  best: number;
  /** The furthest level any run has reached. */
  furthest: number;
  /** The best medal earned on each level, by its number. */
  medals: Record<string, Medal>;
  /** Every kind of reindeer ever walked into the stable, by its id. */
  herd: string[];
  /** Every achievement earned, by its id. */
  feats: string[];
  /** The daily yard: the day it was last played, as a date, and the best score made in it that day. */
  daily?: { day: string; best: number };
  /** The last few days the game was played on, as dates, and the levels a hat trick has been pulled off in. */
  days: string[];
  hatTricks: number[];
};

/** How many days of play are remembered: enough to tell three apart. */
export const DAYS_KEPT = 7;

const MEDAL_RANK: Record<Medal, number> = { bronze: 1, silver: 2, gold: 3 };

export function betterMedal(a: Medal | undefined, b: Medal): Medal {
  return a != null && MEDAL_RANK[a] >= MEDAL_RANK[b] ? a : b;
}

export function emptySave(): RoundupSave {
  return {
    level: 1,
    score: 0,
    hearts: 3,
    carrots: 0,
    milk: false,
    lights: 0,
    best: 0,
    furthest: 1,
    medals: {},
    herd: [],
    feats: [],
    days: [],
    hatTricks: [],
  };
}

function wholeNumber(value: unknown, fallback: number, least = 0) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(least, Math.floor(value)) : fallback;
}

export function readSave(text: string | null | undefined): RoundupSave {
  const save = emptySave();
  if (text == null) return save;
  try {
    const kept: unknown = JSON.parse(text);
    if (typeof kept !== "object" || kept == null) return save;
    const fields = kept as Record<string, unknown>;
    save.level = wholeNumber(fields.level, 1, 1);
    save.score = wholeNumber(fields.score, 0);
    save.hearts = Math.min(3, wholeNumber(fields.hearts, 3, 1));
    save.carrots = wholeNumber(fields.carrots, 0);
    save.milk = fields.milk === true;
    save.lights = wholeNumber(fields.lights, 0);
    save.best = wholeNumber(fields.best, 0);
    save.furthest = Math.max(save.level, wholeNumber(fields.furthest, 1, 1));
    if (typeof fields.seed === "number" && Number.isFinite(fields.seed)) save.seed = fields.seed | 0;
    if (typeof fields.medals === "object" && fields.medals != null) {
      for (const [level, medal] of Object.entries(fields.medals)) {
        if (medal === "gold" || medal === "silver" || medal === "bronze") save.medals[level] = medal;
      }
    }
    const strings = (value: unknown) =>
      Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
    save.herd = strings(fields.herd);
    save.feats = strings(fields.feats);
    save.days = strings(fields.days).slice(-DAYS_KEPT);
    if (Array.isArray(fields.hatTricks)) {
      save.hatTricks = fields.hatTricks.filter((level): level is number => Number.isInteger(level) && level > 0);
    }
    if (typeof fields.daily === "object" && fields.daily != null) {
      const daily = fields.daily as Record<string, unknown>;
      if (typeof daily.day === "string") save.daily = { day: daily.day, best: wholeNumber(daily.best, 0) };
    }
  } catch {
    // Not JSON: a fresh start.
  }
  return save;
}
