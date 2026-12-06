import type { MissionContext, MissionGame } from "../game";
import { formatSeconds } from "../stage";

import { seedFromText } from "./level";
import { ROUNDUP_MUSIC } from "./music";
import { drawRecords } from "./records";
import { drawRoundup, drawRoundupTitle } from "./render";
import { createRunRecorder } from "./replay";
import { queueRun, RUN_UPLOADS } from "./run-uploads";
import { betterMedal, DAYS_KEPT, readSave, type RoundupSave } from "./save";
import { SOUNDS } from "./sounds";
import {
  CARD_SECONDS,
  type CookiePlan,
  createRoundup,
  earn,
  type RoundupOptions,
  throwCookie,
  knockSnowman,
  throwPickup,
  TUNING,
} from "./sim";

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

/**
 * The hat trick of hat tricks: played on three different days, the first three yards cleared, and three deer penned
 * under one hat in each of those three.
 */
export function hasHolidayHatTrick(save: RoundupSave) {
  const firstThree = [1, 2, 3];
  return (
    save.days.length >= 3 &&
    firstThree.every((level) => save.medals[level] != null) &&
    firstThree.every((level) => save.hatTricks.includes(level))
  );
}

export function createReindeerRoundup(context: MissionContext): MissionGame {
  const load = () => readSave(context.save.read());
  const keep = (save: RoundupSave) => context.save.write(JSON.stringify(save));

  return {
    action: "BELL",
    music: ROUNDUP_MUSIC,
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
      // A first visit has one thing to do: start. Once a run has been started there are the records to read, with
      // the herd book and the achievements under them, and they can be read from a paused run too.
      const played = save.best > 0 || save.furthest > 1 || save.herd.length > 0 || save.feats.length > 0;
      if (save.seed == null && !played) return lines;
      // And once something has come of one, the daily yard: the same run of yards for everyone, a new one each day.
      if (played) lines.push({ id: "daily", label: "DAILY YARD" });
      return [...lines, { id: "records", label: "RECORDS", page: true }];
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
        save.lights = 0;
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
        lights: fresh ? 0 : save.lights,
        feats: rehearsal ? [] : save.feats,
        book: rehearsal ? [] : save.herd,
        ...readPlaytest(playtest),
      });
      if (daily) state.toasts = [{ text: "DAILY YARD: THE SAME FOR ALL", age: 0, feat: false }];
      // Each level's inputs, kept to check its score later, in a build that asks for them. Never a playtest's. The
      // recorder rounds the pad on its way to the rules either way, so the game plays the same kept or not.
      const recorder = createRunRecorder(state, {
        keep: RUN_UPLOADS && !rehearsal && playtest.toString() === "",
        daily: daily ? today : null,
        send: queueRun,
      });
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
          const { best, furthest, herd, feats, daily: kept, days, hatTricks } = current;
          Object.assign(current, save, { best, furthest, herd, feats, daily: kept, days, hatTricks });
        });
      }
      // Today counts as a day played, the daily yard included.
      remember((current) => {
        if (!current.days.includes(today)) current.days = [...current.days, today].slice(-DAYS_KEPT);
      });
      /** The three threes may come together on any of them: a new day, a yard cleared, a hat trick. */
      const checkHoliday = () => {
        if (!rehearsal && !state.feats.includes("holiday") && hasHolidayHatTrick(load())) earn(state, "holiday");
      };
      /** How much of the herd book and the achievements has been written down. */
      let booked = state.book.length + state.feats.length;
      checkHoliday();
      let hatTrick = false;
      const pocketed = (current: RoundupSave) => {
        current.hearts = state.hearts;
        current.carrots = state.pocket.carrots;
        current.milk = state.pocket.milk;
        current.lights = state.pocket.lights;
      };

      return {
        step(input) {
          recorder.step({ x: input.x, y: input.y, bell: input.action, swap: input.second });
          let say: string | undefined;
          if (state.hatTrick !== hatTrick) {
            // Three under one hat, in this yard: written down the moment it happens, whatever comes after.
            hatTrick = state.hatTrick;
            const { number } = state.level;
            if (hatTrick) {
              remember((current) => {
                if (!current.hatTricks.includes(number)) current.hatTricks.push(number);
              });
              checkHoliday();
            }
          }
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
              current.lights = 0;
            });
            say =
              `Santa is out of hearts on level ${number}, ` +
              `${state.reason === "trampled" ? "run down by a startled reindeer" : "one cookie too many"}. ` +
              `Score ${state.score}. Press the bell to try ${daily ? "the daily yard" : "the level"} again.`;
          } else if (state.events.includes("hurt")) {
            // A heart lost stays lost, even if the level is started over. One gained is his to keep once the yard is
            // cleared, and not before: starting over gives back the milk it came from.
            if (!daily) remember((current) => void (current.hearts = Math.min(current.hearts, state.hearts)));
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
            checkHoliday();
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
        // A full stable has its own jingle, and the end of a run its own few notes.
        hush: () => state.mode !== "play",
        inspect: () => state,
        playtest: {
          // C for cookie, then carrot and milk: each lands at Santa's feet, wherever he is.
          KeyC: () => throwCookie(state, true),
          Digit1: () => throwPickup(state, "carrot", true),
          Digit2: () => throwPickup(state, "milk", true),
          // 3 knocks the snowman over, as a dashing deer would.
          Digit3: () => knockSnowman(state),
          // And 0 walks the whole herd in, to see the next yard: each deer to a gate with room behind it.
          Digit0: () => {
            const { pens } = state.level;
            const taken = pens.map(
              (_, index) => state.deer.filter((deer) => deer.mode === "penned" && deer.pen === index).length,
            );
            for (const deer of state.deer) {
              const index = taken.findIndex((count, at) => count < pens[at].room);
              if (deer.mode !== "free" || index < 0) continue;
              taken[index]++;
              Object.assign(deer, { x: pens[index].x, y: 33, hurry: 0 });
            }
          },
        },
      };
    },
  };
}
