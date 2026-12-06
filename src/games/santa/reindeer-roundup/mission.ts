import type { Note } from "../audio";
import type { MissionContext, MissionGame } from "../game";
import { formatSeconds } from "../stage";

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
  scatter: [
    ...[1047, 784, 659, 523, 392, 330].map((pitch, index): Note => ({ pitch, at: index * 0.05, seconds: 0.05 })),
    { pitch: "noise", at: 0.05, seconds: 0.35, volume: 0.35 },
  ],
};

function readPlaytest(playtest: URLSearchParams): Pick<RoundupOptions, "cookie" | "stage"> {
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
      if (save.level <= 1) return [{ id: "new", label: "START" }];
      return [
        { id: "continue", label: `CONTINUE LEVEL ${save.level}` },
        { id: "new", label: "NEW GAME" },
      ];
    },
    start({ mode, again, seed, playtest }) {
      const save = load();
      if ((mode === "new" && !again) || save.seed == null) {
        // A new run: a new seed, and so new yards. A run picked up again keeps the yards it had.
        save.seed = seed;
        save.level = 1;
        save.score = 0;
      }
      // A playtest may ask for a seed and a level of its own; nothing it does is kept.
      const rehearsal = playtest.has("seed") || playtest.has("level");
      const level = playtest.has("level") ? Number(playtest.get("level")) || 1 : save.level;
      const state = createRoundup({
        seed: playtest.has("seed") ? seed : save.seed,
        level,
        score: rehearsal ? 0 : save.score,
        ...readPlaytest(playtest),
      });
      const bestBefore = save.best;
      const remember = (change: (save: RoundupSave) => void) => {
        if (rehearsal) return;
        const current = load();
        change(current);
        keep(current);
      };
      remember((current) => Object.assign(current, { seed: save.seed, level: save.level, score: save.score }));

      return {
        step(input) {
          stepRoundup(state, { x: input.x, y: input.y, bell: input.action });
          let say: string | undefined;
          if (state.events.includes("cleared") && state.medal != null) {
            const { number } = state.level;
            const medal = state.medal;
            // The next visit picks up on the next yard, with this score.
            remember((current) => {
              current.level = number + 1;
              current.score = state.score;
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
        draw: (screen) => drawRoundup(screen, state, { best: bestBefore, action: "BELL" }),
        // The yards go on for as long as the player does.
        outcome: () => undefined,
        awaitsAction: () => state.mode === "cleared" && state.ended > CARD_SECONDS,
        canRestart: () => false,
        inspect: () => state,
        playtest: {
          // C for cookie: one lands at Santa's feet, wherever he is.
          KeyC: () => throwCookie(state, true),
        },
      };
    },
  };
}
