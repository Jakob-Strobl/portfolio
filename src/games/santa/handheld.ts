import type { Note } from "./audio";
import { MISSION_GAMES, type MissionGame, type MissionInput, type MissionRun } from "./game";
import { SANTA_MISSION_COUNT, SANTA_MISSIONS, type SantaMissionId } from "./missions";
import { createScreen, DARK, ICE, INK, RED, type Screen, SCREEN_WIDTH, SNOW, WHITE } from "./screen";
import { drawSnowfall, HUD_TOP } from "./stage";

export type HandheldOptions = {
  /** The mission the handheld opens on. A day's page always passes its own, whatever else has shipped since. */
  mission: SantaMissionId;
  /** The page's query string in development, for playtest switches; leave out otherwise. */
  playtest?: URLSearchParams;
  /** Where best times are kept. Left out, nothing is remembered. */
  storage?: Pick<Storage, "getItem" | "setItem">;
  seed?: () => number;
  play?(cue: readonly Note[]): void;
  /** A run ended; `summary` says how, for screen readers. */
  onOutcome?(outcome: "won" | "lost", summary: string): void;
};

/**
 * The handheld itself, without a browser: a title card where a mission is picked, the run in play, pause, and an
 * instant restart. The page around it feeds it input sixty times a second and puts its screen on a canvas.
 */
export type Handheld = {
  screen: Screen;
  phase(): "title" | "run";
  /** The mission on screen, if that slot has shipped. */
  mission(): SantaMissionId | undefined;
  /** The slot on screen, from 1 to `SANTA_MISSION_COUNT`. */
  slot(): number;
  outcome(): "won" | "lost" | undefined;
  /** The player is in the middle of a run: the page shouldn't scroll under their thumb, and a lost focus pauses. */
  isLive(): boolean;
  /** The next action press starts a run, rather than doing something in one. */
  awaitsStart(): boolean;
  paused(): boolean;
  setPaused(paused: boolean): void;
  /** Moves on one sixtieth of a second. */
  step(input: MissionInput): void;
  draw(): void;
  /** Starts a fresh run of the mission on screen, at once, from wherever the handheld is. */
  restart(): void;
  /** The key codes the run in play offers a development playtest. */
  playtest(code: string): boolean;
  /** The state of the run in play, for playtest tools. */
  inspect(): unknown;
};

const BEST_KEY = "santas-mission:best:";

function randomSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
}

export function createHandheld(options: HandheldOptions): Handheld {
  const screen = createScreen();
  const games = new Map<SantaMissionId, MissionGame>();
  const gameFor = (id: SantaMissionId) => {
    let game = games.get(id);
    if (game == null) games.set(id, (game = MISSION_GAMES[id]()));
    return game;
  };

  let slot = Math.max(1, SANTA_MISSIONS.findIndex(({ id }) => id === options.mission) + 1);
  let phase: "title" | "run" = "title";
  let run: MissionRun | undefined;
  let paused = false;
  let reported = false;
  let tick = 0;
  /** Which way the pad was leaning on the last step, so one push moves the mission picker one slot. */
  let leaning = 0;

  const mission = () => SANTA_MISSIONS.find(({ number }) => number === slot);

  const readBest = (id: SantaMissionId) => {
    try {
      const best = Number(options.storage?.getItem(BEST_KEY + id));
      return Number.isFinite(best) && best > 0 ? best : undefined;
    } catch {
      return undefined;
    }
  };
  const saveBest = (id: SantaMissionId, seconds: number) => {
    try {
      const best = readBest(id);
      if (best == null || seconds < best) options.storage?.setItem(BEST_KEY + id, seconds.toFixed(2));
    } catch (error) {
      console.error("Could not save the best time", error);
    }
  };
  /** The best time as it stood when the run started, so a new best can be told from the old one. */
  let bestAtStart: number | undefined;

  const restart = () => {
    const current = mission();
    if (current == null) return;
    bestAtStart = readBest(current.id);
    run = gameFor(current.id).start({
      seed: options.seed?.() ?? randomSeed(),
      playtest: options.playtest ?? new URLSearchParams(),
    });
    phase = "run";
    paused = false;
    reported = false;
  };

  const drawTitle = () => {
    const current = mission();
    const middle = SCREEN_WIDTH / 2;
    const blink = Math.floor(tick / 24) % 2 === 0;
    if (current == null) {
      // A mission still to come: each opens with its own day of the calendar.
      screen.clear(SNOW);
      drawSnowfall(screen, tick);
      screen.text(`MISSION ${slot}`, middle, 44, RED, { scale: 2, align: "center" });
      screen.text("STILL BEING WRAPPED", middle, 64, DARK, { align: "center" });
      screen.text("OPENS ON A LATER DAY", middle, 72, DARK, { align: "center" });
    } else {
      const game = gameFor(current.id);
      game.drawTitle(screen, tick);
      if (blink) screen.text(`PRESS ${game.action} TO START`, middle, 118, INK, { align: "center" });
      const best = readBest(current.id);
      if (best != null)
        screen.text(
          `BEST ${Math.floor(best / 60)}:${String(Math.floor(best % 60)).padStart(2, "0")}`,
          middle,
          132,
          DARK,
          { align: "center" },
        );
    }
    screen.text("SANTA'S MISSION", middle, 6, DARK, { align: "center" });
    screen.text(`< MISSION ${slot} OF ${SANTA_MISSION_COUNT} >`, middle, 104, DARK, { align: "center" });
  };

  const drawPaused = () => {
    const middle = SCREEN_WIDTH / 2;
    screen.dither(0, 0, SCREEN_WIDTH, HUD_TOP, ICE);
    screen.rect(middle - 37, 55, 74, 30, INK);
    screen.rect(middle - 36, 56, 72, 28, WHITE);
    screen.text("PAUSED", middle, 61, RED, { scale: 2, align: "center" });
    screen.text("PRESS ANY BUTTON", middle, 75, DARK, { align: "center" });
  };

  return {
    screen,
    phase: () => phase,
    mission: () => mission()?.id,
    slot: () => slot,
    outcome: () => run?.outcome(),
    isLive: () => phase === "run" && run?.outcome() == null,
    awaitsStart: () => phase === "title" || run?.canRestart() === true,
    paused: () => paused,
    setPaused(next) {
      // Only a run in play has anything to hold still.
      paused = next && phase === "run" && run?.outcome() == null;
    },
    restart,
    inspect: () => run?.inspect?.(),
    playtest(code) {
      const button = phase === "run" && !paused ? run?.playtest?.[code] : undefined;
      button?.();
      return button != null;
    },
    step(input) {
      if (paused) return;
      tick++;
      if (phase === "title") {
        const lean = input.x > 0.5 ? 1 : input.x < -0.5 ? -1 : 0;
        if (lean !== 0 && lean !== leaning) slot = ((slot - 1 + lean + SANTA_MISSION_COUNT) % SANTA_MISSION_COUNT) + 1;
        leaning = lean;
        if (input.action) restart();
        return;
      }
      if (run == null) return;
      if (input.action && run.canRestart()) return restart();
      for (const cue of run.step(input)) options.play?.(cue);
      const outcome = run.outcome();
      if (outcome != null && !reported) {
        reported = true;
        const current = mission();
        if (outcome === "won" && current != null) saveBest(current.id, run.seconds());
        options.onOutcome?.(outcome, run.summary());
      }
    },
    draw() {
      if (phase === "title" || run == null) return drawTitle();
      const game = mission();
      run.draw(screen, {
        best: bestAtStart,
        prompt: game == null ? undefined : `${gameFor(game.id).action} = AGAIN`,
      });
      if (paused) drawPaused();
    },
  };
}
