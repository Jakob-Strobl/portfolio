import type { Note } from "../audio";
import type { MissionContext, MissionGame } from "../game";
import { formatSeconds } from "../stage";

import { seedFromText } from "./level";
import { drawRecords } from "./records";
import { drawRoundup, drawRoundupTitle } from "./render";
import { betterMedal, readSave, type RoundupSave } from "./save";
import {
  CARD_SECONDS,
  type CookiePlan,
  createRoundup,
  type RoundupEvent,
  type RoundupOptions,
  stepRoundup,
  throwCookie,
  knockSnowman,
  throwPickup,
  TUNING,
} from "./sim";

const EIGHTH = 0.13;
/** The first line of Jingle Bells, for a full stable. */
const JINGLE = [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659].flatMap((pitch, index): Note[] =>
  pitch === 0 ? [] : [{ pitch, at: index * EIGHTH, seconds: EIGHTH * (index % 4 === 2 || index === 12 ? 1.9 : 0.9) }],
);

/**
 * From the boots up: a low sawtooth that flutters between two notes as it sinks, with its octave on top so a phone's
 * small speaker has something to say, a wet hiss through the middle, and a last low note to finish.
 */
const BELCH: readonly Note[] = [
  ...Array.from({ length: 10 }, (_, index): Note => {
    const pitch = (index % 2 === 0 ? 86 : 64) - index * 2.4;
    return { pitch, slideTo: pitch - 6, at: index * 0.045, seconds: 0.055, wave: "sawtooth" };
  }),
  { pitch: 168, slideTo: 104, at: 0, seconds: 0.45, wave: "square", volume: 0.3 },
  { pitch: "noise", at: 0.03, seconds: 0.34, volume: 0.28 },
  { pitch: 49, slideTo: 37, at: 0.45, seconds: 0.2, wave: "sawtooth", volume: 0.9 },
];

const SOUNDS: Record<RoundupEvent, readonly Note[]> = {
  bell: [
    { pitch: 1568, at: 0, seconds: 0.06 },
    { pitch: 2093, at: 0.06, seconds: 0.09 },
    { pitch: 1568, at: 0.17, seconds: 0.06 },
    { pitch: 2093, at: 0.23, seconds: 0.14 },
  ],
  "bell-wait": [{ pitch: 196, at: 0, seconds: 0.05, volume: 0.5 }],
  penned: [
    { pitch: 523, at: 0, seconds: 0.06 },
    { pitch: 659, at: 0.06, seconds: 0.06 },
    { pitch: 784, at: 0.12, seconds: 0.12 },
  ],
  spooked: [{ pitch: 880, slideTo: 392, at: 0, seconds: 0.2 }],
  dash: [{ pitch: 587, slideTo: 880, at: 0, seconds: 0.1, volume: 0.7 }],
  cleared: JINGLE,
  next: [
    { pitch: 523, at: 0, seconds: 0.07 },
    { pitch: 784, at: 0.07, seconds: 0.12 },
  ],
  cookie: [{ pitch: 1245, slideTo: 466, at: 0, seconds: 0.55, volume: 0.6, wave: "triangle" }],
  land: [{ pitch: 196, slideTo: 147, at: 0, seconds: 0.06, volume: 0.6, wave: "triangle" }],
  spot: [
    { pitch: 988, at: 0, seconds: 0.05 },
    { pitch: 1319, at: 0.06, seconds: 0.12 },
  ],
  catch: [
    { pitch: 659, at: 0, seconds: 0.05 },
    { pitch: 880, at: 0.05, seconds: 0.08 },
  ],
  munch: [{ pitch: "noise", at: 0, seconds: 0.07, volume: 0.8 }],
  belch: BELCH,
  over: [262, 247, 233, 220, 196, 165].map((pitch, index): Note => ({
    pitch,
    at: index * 0.16,
    seconds: index === 5 ? 0.5 : 0.15,
    wave: "triangle",
  })),
  feat: [
    { pitch: 784, at: 0.1, seconds: 0.09, wave: "triangle" },
    { pitch: 988, at: 0.2, seconds: 0.09, wave: "triangle" },
    { pitch: 1175, at: 0.3, seconds: 0.09, wave: "triangle" },
    { pitch: 1568, at: 0.4, seconds: 0.3, wave: "triangle" },
  ],
  crash: [
    { pitch: "noise", at: 0, seconds: 0.22, volume: 0.5 },
    { pitch: 196, slideTo: 82, at: 0, seconds: 0.25, volume: 0.5, wave: "triangle" },
    { pitch: 523, at: 0.26, seconds: 0.07, volume: 0.3 },
    { pitch: 659, at: 0.36, seconds: 0.07, volume: 0.3 },
  ],
  hat: [
    { pitch: 392, at: 0, seconds: 0.08 },
    { pitch: 523, at: 0.09, seconds: 0.08 },
    { pitch: 659, at: 0.18, seconds: 0.08 },
    { pitch: 784, at: 0.27, seconds: 0.2 },
  ],
  "hat-off": [{ pitch: 392, slideTo: 262, at: 0, seconds: 0.2, volume: 0.35 }],
  gust: [
    { pitch: "noise", at: 0, seconds: 0.9, volume: 0.25 },
    { pitch: 233, slideTo: 311, at: 0, seconds: 0.9, volume: 0.3, wave: "sine" },
  ],
  swap: [{ pitch: 880, at: 0, seconds: 0.04, volume: 0.5 }],
  toss: [{ pitch: 932, slideTo: 440, at: 0, seconds: 0.5, volume: 0.5, wave: "triangle" }],
  pickup: [
    { pitch: 784, at: 0, seconds: 0.05 },
    { pitch: 1175, at: 0.05, seconds: 0.09 },
  ],
  drop: [{ pitch: 330, slideTo: 220, at: 0, seconds: 0.08, wave: "triangle" }],
  nibble: [{ pitch: "noise", at: 0, seconds: 0.04, volume: 0.45 }],
  sip: [0, 0.2, 0.4, 0.6].map((at): Note => ({
    pitch: 392,
    slideTo: 330,
    at,
    seconds: 0.11,
    wave: "sine",
    volume: 0.8,
  })),
  ahh: [
    { pitch: 659, at: 0, seconds: 0.1, wave: "triangle" },
    { pitch: 784, at: 0.1, seconds: 0.1, wave: "triangle" },
    { pitch: 1047, at: 0.2, seconds: 0.25, wave: "triangle" },
  ],
  heart: [
    { pitch: 1047, at: 0.45, seconds: 0.07 },
    { pitch: 1319, at: 0.52, seconds: 0.14 },
  ],
  hurt: [{ pitch: 311, slideTo: 196, at: 0.05, seconds: 0.22, wave: "triangle" }],
  trample: [
    { pitch: "noise", at: 0, seconds: 0.12, volume: 0.9 },
    { pitch: 110, slideTo: 55, at: 0, seconds: 0.18, wave: "triangle" },
  ],
  scatter: [
    ...[1047, 784, 659, 523, 392, 330].map((pitch, index): Note => ({ pitch, at: index * 0.05, seconds: 0.05 })),
    { pitch: "noise", at: 0.05, seconds: 0.35, volume: 0.35 },
  ],
};

/** The seed of a day's daily yard: the same wherever it is worked out. */
export function dailySeed(day: string) {
  return seedFromText(`reindeer roundup ${day}`);
}

function readPlaytest(playtest: URLSearchParams): Pick<RoundupOptions, "cookie" | "stage"> {
  // `?shot=cookie` and the rest only ever arrive in development: the page passes an empty query otherwise.
  // `?shot=cookie` is the whole gag in one link: two deer in, the third at the gate, and a cookie at Santa's feet.
  if (playtest.get("shot") === "cookie") return { cookie: "always", stage: "gate" };
  const cookie = playtest.get("cookie");
  const plan: CookiePlan | undefined =
    cookie === "never" || cookie === "luck" ? cookie : cookie != null ? "always" : undefined;
  return { cookie: plan, stage: playtest.get("stage") === "gate" ? "gate" : "start" };
}

export function createReindeerRoundup(context: MissionContext): MissionGame {
  const load = () => readSave(context.save.read());
  const keep = (save: RoundupSave) => context.save.write(JSON.stringify(save));

  return {
    action: "BELL",
    drawTitle: drawRoundupTitle,
    menu() {
      const save = load();
      // Someone part way through a run picks it up where they left it, or starts over from the first yard.
      const lines =
        save.level <= 1
          ? [{ id: "new", label: "START" }]
          : [
              { id: "continue", label: `CONTINUE LEVEL ${save.level}` },
              { id: "new", label: "NEW GAME" },
            ];
      // Records, once there is anything to show in them.
      const played = save.best > 0 || save.furthest > 1 || save.herd.length > 0 || save.feats.length > 0;
      if (!played) return lines;
      // And the daily yard: the same run of yards for everyone, a new one each day.
      return [...lines, { id: "daily", label: "DAILY YARD" }, { id: "records", label: "RECORDS", page: true }];
    },
    drawPage: (screen, _id, _tick, scroll) => drawRecords(screen, load(), scroll, context.today()),
    start({ mode, again, seed, playtest }) {
      const save = load();
      if ((mode === "new" && !again) || save.seed == null) {
        // A new run: a new seed, and so new yards. A run picked up again keeps the yards it had.
        save.seed = seed;
        save.level = 1;
        save.score = 0;
        save.hearts = TUNING.hearts;
        save.carrots = 0;
        save.milk = false;
      }
      // A playtest may ask for a seed and a level of its own; nothing it does is kept.
      const rehearsal = playtest.has("seed") || playtest.has("level");
      // The daily yard is the same for everyone who plays it today: its seed is the date. It always starts from the
      // first yard with nothing, and leaves the game in progress alone.
      const daily = mode === "daily" && !rehearsal;
      const today = context.today();
      const fresh = rehearsal || daily;
      const level = playtest.has("level") ? Number(playtest.get("level")) || 1 : daily ? 1 : save.level;
      const state = createRoundup({
        seed: daily ? dailySeed(today) : playtest.has("seed") ? seed : save.seed,
        level,
        score: fresh ? 0 : save.score,
        hearts: playtest.has("hearts") ? Number(playtest.get("hearts")) || 1 : fresh ? undefined : save.hearts,
        carrots: fresh ? 0 : save.carrots,
        milk: !fresh && save.milk,
        feats: rehearsal ? [] : save.feats,
        book: rehearsal ? [] : save.herd,
        ...readPlaytest(playtest),
      });
      if (daily) state.toasts = [{ text: "DAILY YARD: THE SAME FOR ALL", age: 0, feat: false }];
      const dailyBest = (current: RoundupSave) => (current.daily?.day === today ? current.daily.best : 0);
      const bestBefore = daily ? dailyBest(save) : save.best;
      const remember = (change: (save: RoundupSave) => void) => {
        if (rehearsal) return;
        const current = load();
        change(current);
        keep(current);
      };
      /** Where the game picks up next time. The daily yard has no such place, only a best score for the day. */
      const checkpoint = (change: (save: RoundupSave) => void) => {
        if (daily)
          remember((current) => void (current.daily = { day: today, best: Math.max(dailyBest(current), state.score) }));
        else remember(change);
      };
      if (!daily) {
        remember((current) => {
          const { best, furthest, herd, feats, daily: kept } = current;
          Object.assign(current, save, { best, furthest, herd, feats, daily: kept });
        });
      }
      /** How much of the herd book and the achievements has been written down. */
      let booked = state.book.length + state.feats.length;
      const pocketed = (current: RoundupSave) => {
        current.hearts = state.hearts;
        current.carrots = state.pocket.carrots;
        current.milk = state.pocket.milk;
      };

      return {
        step(input) {
          stepRoundup(state, { x: input.x, y: input.y, bell: input.action, swap: input.second });
          let say: string | undefined;
          if (state.book.length + state.feats.length !== booked) {
            // The herd book and the achievements: every kind ever walked in, everything ever done.
            booked = state.book.length + state.feats.length;
            const add = (kept: string[], seen: readonly string[]) => {
              kept.push(...seen.filter((id) => !kept.includes(id)));
            };
            remember((current) => {
              add(current.herd, state.book);
              add(current.feats, state.feats);
            });
          }
          if (state.events.includes("over")) {
            const { number } = state.level;
            // The next go starts this level over, fresh: full hearts, empty pockets, and the score from nothing.
            checkpoint((current) => {
              current.best = Math.max(current.best, state.score);
              current.score = 0;
              current.hearts = TUNING.hearts;
              current.carrots = 0;
              current.milk = false;
            });
            say =
              `Santa is out of hearts on level ${number}, ` +
              `${state.reason === "trampled" ? "run down by a startled reindeer" : "one cookie too many"}. ` +
              `Score ${state.score}. Press the bell to try ${daily ? "the daily yard" : "the level"} again.`;
          } else if (state.events.includes("hurt") || state.events.includes("heart")) {
            // A heart lost stays lost, even if the level is started over.
            if (!daily) remember((current) => void (current.hearts = state.hearts));
          }
          if (state.events.includes("cleared") && state.medal != null) {
            const { number } = state.level;
            const medal = state.medal;
            // The next visit picks up on the next yard, with this score.
            checkpoint((current) => {
              current.level = number + 1;
              current.score = state.score;
              pocketed(current);
              current.furthest = Math.max(current.furthest, number + 1);
              current.best = Math.max(current.best, state.score);
              current.medals[number] = betterMedal(current.medals[number], medal);
            });
            say =
              `Level ${number} cleared in ${formatSeconds(state.time)}: a ${medal} medal. ` +
              `Score ${state.score}. Press the bell for the next yard.`;
          }
          return { cues: state.events.map((event) => SOUNDS[event]), say };
        },
        draw: (screen) =>
          drawRoundup(screen, state, { best: bestBefore, action: "BELL", retry: daily ? "THE DAILY YARD" : undefined }),
        // The yards go on for as long as Santa's hearts do.
        outcome: () => (state.mode === "over" ? "lost" : undefined),
        awaitsAction: () => state.mode === "cleared" && state.ended > CARD_SECONDS,
        canRestart: () => state.mode === "over" && state.ended > CARD_SECONDS,
        inHand: () => (state.mode === "play" ? state.tool : undefined),
        inspect: () => state,
        playtest: {
          // C for cookie, then carrot and milk: each lands at Santa's feet, wherever he is.
          KeyC: () => throwCookie(state, true),
          Digit1: () => throwPickup(state, "carrot", true),
          Digit2: () => throwPickup(state, "milk", true),
          // 3 knocks the snowman over, as a dashing deer would.
          Digit3: () => knockSnowman(state),
          // And 0 walks the whole herd in, to see the next yard.
          Digit0: () => {
            for (const deer of state.deer) if (deer.mode === "free") Object.assign(deer, { x: 80, y: 33, hurry: 0 });
          },
        },
      };
    },
  };
}
