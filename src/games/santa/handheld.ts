import { DEFAULT_LEVELS, LEVEL_STEPS, type Levels, type Note, type Track } from "./audio";
import { MISSION_GAMES, type MissionGame, type MissionInput, type MissionMenuItem, type MissionRun } from "./game";
import { SANTA_MISSION_COUNT, SANTA_MISSION_DAYS, SANTA_MISSIONS, type SantaMissionId } from "./missions";
import { createScreen, DARK, ICE, INK, LIGHT, RED, type Screen, SCREEN_WIDTH, SNOW, textWidth, WHITE } from "./screen";
import { drawSnowfall, HUD_TOP } from "./stage";

export type HandheldOptions = {
  /** The mission the handheld opens on. A day's page always passes its own, whatever else has shipped since. */
  mission: SantaMissionId;
  /** The page's query string in development, for playtest switches; leave out otherwise. */
  playtest?: URLSearchParams;
  /** Where each mission's progress is kept. Left out, nothing is remembered. */
  storage?: Pick<Storage, "getItem" | "setItem">;
  seed?: () => number;
  /** Today's date in UTC, as `2026-12-05`. Left out, the clock is asked. */
  today?: () => string;
  play?(cue: readonly Note[]): void;
  /** The levels were changed: on the sound page, or by `cycleSound`. */
  onSound?(levels: Levels): void;
  /** News from the game for screen readers: a level cleared, a run over. */
  onAnnounce?(text: string): void;
};

/**
 * The handheld itself, without a browser: a title card where a mission and a way to start it are picked, the run in
 * play, a pause menu over it (carry on, start the level over, read a page of the menu, or go back to the title), and
 * an instant restart. The page around it feeds it input sixty times a second and puts its screen on a canvas.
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
  /**
   * The action button answers a card on screen (the title, a level cleared, the pause menu), so a tap anywhere counts
   * as a press.
   */
  awaitsStart(): boolean;
  /** What the action button would use right now, in a run of a mission that swaps it: see `SantaMission.hands`. */
  inHand(): string | undefined;
  /** The title's menu for the mission on screen, and which line of it is picked. */
  menu(): readonly MissionMenuItem[];
  picked(): number;
  /** The page of the menu that is open over the title or the pause menu, if one is: see `MissionMenuItem.page`. */
  page(): string | undefined;
  /** How loud the music and everything else are, as kept on the device. */
  sound(): Levels;
  /** The speaker button: everything, then everything but the music, then nothing, and round again. */
  cycleSound(): void;
  /** The tune that should be playing now, if any should. */
  music(): Track | undefined;
  /** A run is held still, with the pause menu over it. Its lines, and which is picked, are `pauseMenu` and `picked`. */
  paused(): boolean;
  setPaused(paused: boolean): void;
  pauseMenu(): readonly MissionMenuItem[];
  /** Moves on one sixtieth of a second. */
  step(input: MissionInput): void;
  draw(): void;
  /** Starts the mission on screen at once, from wherever the handheld is: mid-run, it starts that run's level over. */
  restart(): void;
  /** The key codes the run in play offers a development playtest. */
  playtest(code: string): boolean;
  /** The state of the run in play, for playtest tools. */
  inspect(): unknown;
};

const SAVE_KEY = "santas-mission:save:";
const SOUND_KEY = "santas-mission:sound";

/** The page of the menu that is the handheld's own, whatever the mission: how loud its music and the rest are. */
export const SOUND_PAGE = "sound";
const SOUND_LINE: MissionMenuItem = { id: SOUND_PAGE, label: "SOUND", page: true };
const SOUND_ROWS = ["music", "sfx", "back"] as const;
/** A push held on a level goes on stepping: after this many sixtieths of a second, and then every so many. */
const REPEAT_AFTER = 24;
const REPEAT_EVERY = 6;
/** What a change to the level of the effects sounds like at the new level: two notes on the glockenspiel. */
const SAMPLE: readonly Note[] = [
  { pitch: 784, at: 0, seconds: 0.06, voice: "bell", volume: 0.45 },
  { pitch: 1175, at: 0.06, seconds: 0.06, voice: "bell", volume: 0.45 },
];

/** Which of its three ways the sound is: all of it, everything but the music, or none. */
export function soundState(levels: Levels): "all" | "effects" | "off" {
  if (levels.muted || (levels.music <= 0 && levels.sfx <= 0)) return "off";
  return levels.music <= 0 ? "effects" : "all";
}

/** The levels as they were kept, or the ones the handheld comes with for anything that was not, or makes no sense. */
export function readLevels(text: string | null | undefined): Levels {
  try {
    const kept: unknown = JSON.parse(text ?? "");
    if (typeof kept !== "object" || kept == null) return DEFAULT_LEVELS;
    const { music, sfx, muted } = kept as Record<string, unknown>;
    const level = (value: unknown, otherwise: number) =>
      typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= LEVEL_STEPS ? value : otherwise;
    return { music: level(music, DEFAULT_LEVELS.music), sfx: level(sfx, DEFAULT_LEVELS.sfx), muted: muted === true };
  } catch {
    return DEFAULT_LEVELS;
  }
}

function randomSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
}

export function createHandheld(options: HandheldOptions): Handheld {
  const screen = createScreen();
  const games = new Map<SantaMissionId, MissionGame>();
  const gameFor = (id: SantaMissionId) => {
    let game = games.get(id);
    if (game == null) {
      const save = {
        read() {
          try {
            return options.storage?.getItem(SAVE_KEY + id) ?? undefined;
          } catch {
            return undefined;
          }
        },
        write(text: string) {
          try {
            options.storage?.setItem(SAVE_KEY + id, text);
          } catch (error) {
            console.error("Could not save the game's progress", error);
          }
        },
      };
      const today = options.today ?? (() => new Date().toISOString().slice(0, 10));
      games.set(id, (game = MISSION_GAMES[id]({ save, today })));
    }
    return game;
  };

  let levels = (() => {
    try {
      return readLevels(options.storage?.getItem(SOUND_KEY));
    } catch {
      return DEFAULT_LEVELS;
    }
  })();
  /** What each level was before it was last switched off, to switch it back on at. */
  const before = { music: levels.music || DEFAULT_LEVELS.music, sfx: levels.sfx || DEFAULT_LEVELS.sfx };
  const setLevels = (next: Levels) => {
    levels = next;
    try {
      options.storage?.setItem(SOUND_KEY, JSON.stringify(levels));
    } catch (error) {
      console.error("Could not keep the sound levels", error);
    }
    options.onSound?.(levels);
  };
  /** The line of the sound page that is picked, and how long the pad has been held one way on it. */
  let soundRow = 0;
  let heldFor = 0;

  let slot = Math.max(1, SANTA_MISSIONS.findIndex(({ id }) => id === options.mission) + 1);
  let phase: "title" | "run" = "title";
  let run: MissionRun | undefined;
  /** The menu line the run in play was started from, and the line picked on the title. */
  let mode: string | undefined;
  let picked = 0;
  /** A page of the menu open over the title, and how far down it has been scrolled. */
  let page: string | undefined;
  let scroll = 0;
  let furthest = 0;
  let paused = false;
  /** The pause menu's own picked line: the title's is kept for when the run ends. */
  let pausePicked = 0;
  let tick = 0;
  /** Which way the pad was leaning on the last step, so one push moves a picker one place. */
  let leaning = { x: 0, y: 0 };
  /** The pause menu takes the pad as it finds it: the way Santa was walking when it went up is not a push back. */
  let settled = true;
  const leanOf = (input: MissionInput) => ({
    x: input.x > 0.5 ? 1 : input.x < -0.5 ? -1 : 0,
    y: input.y > 0.5 ? 1 : input.y < -0.5 ? -1 : 0,
  });

  const mission = () => SANTA_MISSIONS.find(({ number }) => number === slot);
  /** The mission's own lines, and under them the handheld's: the sound. */
  const menu = () => {
    const current = mission();
    if (current == null) return [];
    const lines = gameFor(current.id).menu();
    // A first visit's title has one thing on it, to start, and stays that way: the sound is in the pause menu.
    return lines.length > 1 ? [...lines, SOUND_LINE] : lines;
  };
  const openPage = (id: string) => {
    page = id;
    scroll = 0;
    soundRow = 0;
    heldFor = 0;
  };

  const start = (from: string, again: boolean) => {
    const current = mission();
    if (current == null) return;
    mode = from;
    run = gameFor(current.id).start({
      mode: from,
      again,
      seed: options.seed?.() ?? randomSeed(),
      playtest: options.playtest ?? new URLSearchParams(),
    });
    phase = "run";
    paused = false;
  };

  const restart = () => {
    const again = phase === "run" && mode != null;
    const from = again ? mode : menu()[0]?.id;
    if (from != null) start(from, again);
  };

  const toTitle = () => {
    phase = "title";
    run = undefined;
    mode = undefined;
    picked = 0;
    page = undefined;
    paused = false;
  };

  const drawTitle = () => {
    const current = mission();
    const middle = SCREEN_WIDTH / 2;
    const blink = Math.floor(tick / 24) % 2 === 0;
    /** Where the line that names the mission goes: up a little, to make room, when the menu under it is a long one. */
    let slotLine = 104;
    if (current == null) {
      // A mission still to come: each opens with its own day of the calendar.
      screen.clear(SNOW);
      drawSnowfall(screen, tick);
      screen.text(`MISSION ${slot}`, middle, 44, RED, { scale: 2, align: "center" });
      screen.text("STILL BEING WRAPPED", middle, 64, DARK, { align: "center" });
      screen.text(`OPENS ON DAY ${SANTA_MISSION_DAYS[slot - 1]}`, middle, 72, DARK, { align: "center" });
    } else {
      const game = gameFor(current.id);
      const lines = menu();
      game.drawTitle(screen, tick);
      if (lines.length <= 1) {
        if (blink) screen.text(`PRESS ${game.action} TO START`, middle, 118, INK, { align: "center" });
      } else {
        // A menu: up and down pick a line, and the picked one has the pointer.
        const step = lines.length > 3 ? 7 : 8;
        const top = lines.length > 4 ? 109 : lines.length > 3 ? 112 : 114;
        if (lines.length > 4) slotLine = 100;
        lines.forEach((line, index) => {
          const y = top + index * step;
          const isPicked = index === picked;
          screen.text(line.label, middle, y, isPicked ? INK : DARK, { align: "center" });
          if (isPicked && blink) screen.text(">", middle - textWidth(line.label) / 2 - 7, y, RED);
        });
      }
    }
    screen.text("SANTA'S MISSION", middle, 6, DARK, { align: "center" });
    screen.text(`< MISSION ${slot} OF ${SANTA_MISSION_COUNT} >`, middle, slotLine, DARK, { align: "center" });
  };

  /** What a paused run offers: to carry on, to start the level over, the menu's pages to read, and the way out. */
  const pauseMenu = (): MissionMenuItem[] => [
    { id: "resume", label: "RESUME" },
    { id: "restart", label: "RESTART LEVEL" },
    ...menu().filter((line) => line.page === true && line.id !== SOUND_PAGE),
    SOUND_LINE,
    { id: "title", label: "MAIN MENU" },
  ];

  const drawPaused = () => {
    const middle = SCREEN_WIDTH / 2;
    const lines = pauseMenu();
    const blink = Math.floor(tick / 24) % 2 === 0;
    const height = 24 + lines.length * 9;
    const top = Math.round((HUD_TOP - height) / 2);
    screen.dither(0, 0, SCREEN_WIDTH, HUD_TOP, ICE);
    screen.rect(middle - 49, top - 1, 98, height + 2, INK);
    screen.rect(middle - 48, top, 96, height, WHITE);
    screen.text("PAUSED", middle, top + 5, RED, { scale: 2, align: "center" });
    lines.forEach((line, index) => {
      const y = top + 21 + index * 9;
      const isPicked = index === pausePicked;
      screen.text(line.label, middle, y, isPicked ? INK : DARK, { align: "center" });
      if (isPicked && blink) screen.text(">", middle - textWidth(line.label) / 2 - 7, y, RED);
    });
  };

  /** A page of the menu is read with the pad, and either button closes it, or a push to the left: back. */
  const readPage = (input: MissionInput) => {
    const lean = leanOf(input);
    if (input.action || input.second || (lean.x < 0 && leaning.x >= 0)) page = undefined;
    else scroll = Math.min(furthest, Math.max(0, scroll + input.y * 1.5));
    leaning = lean;
  };

  /**
   * The sound page: up and down pick the music, the effects or the way back; left and right set a level, and go on
   * setting it while held; the big button switches a level off and back on. With everything switched off, the first
   * touch of either level switches it all back on instead.
   */
  const setSound = (input: MissionInput) => {
    const lean = leanOf(input);
    if (lean.y !== 0 && lean.y !== leaning.y) soundRow = (soundRow + lean.y + SOUND_ROWS.length) % SOUND_ROWS.length;
    const fresh = lean.x !== 0 && lean.x !== leaning.x;
    heldFor = lean.x !== 0 && !fresh ? heldFor + 1 : 0;
    const again = heldFor >= REPEAT_AFTER && (heldFor - REPEAT_AFTER) % REPEAT_EVERY === 0;
    const push = fresh || again ? lean.x : 0;
    leaning = lean;
    const row = SOUND_ROWS[soundRow];
    if (input.second || (row === "back" && (input.action || (fresh && lean.x < 0)))) {
      page = undefined;
      return;
    }
    if (row === "back" || (push === 0 && !input.action)) return;
    const now = levels[row];
    let next = now;
    if (levels.muted) next = now > 0 ? now : before[row];
    else if (push !== 0) next = Math.min(LEVEL_STEPS, Math.max(0, now + push));
    else if (now > 0) {
      before[row] = now;
      next = 0;
    } else next = before[row];
    if (next === now && !levels.muted) return;
    setLevels({ ...levels, [row]: next, muted: false });
    if (row === "sfx") options.play?.(SAMPLE);
  };

  const drawSound = () => {
    const middle = SCREEN_WIDTH / 2;
    const blink = Math.floor(tick / 24) % 2 === 0;
    const current = mission();
    const action = current == null ? "BELL" : gameFor(current.id).action;
    screen.clear(SNOW);
    drawSnowfall(screen, tick);
    screen.text("SOUND", middle, 16, RED, { scale: 2, align: "center" });
    if (levels.muted) screen.text("ALL OF IT IS SWITCHED OFF", middle, 34, RED, { align: "center" });
    SOUND_ROWS.forEach((row, index) => {
      const y = 50 + index * 16;
      const isPicked = index === soundRow;
      const shade = isPicked ? INK : DARK;
      if (isPicked && blink) screen.text(">", 12, y + 1, RED);
      if (row === "back") return screen.text("BACK", 20, y + 1, shade);
      screen.text(row === "music" ? "MUSIC" : "SFX", 20, y + 1, shade);
      // Ten cells, filled as far as the level.
      for (let cell = 0; cell < LEVEL_STEPS; cell++) {
        const lit = cell < levels[row] && !levels.muted;
        screen.rect(52 + cell * 7, y, 6, 7, lit ? (isPicked ? RED : DARK) : LIGHT);
      }
      screen.text(levels[row] === 0 ? "OFF" : String(levels[row]), 126, y + 1, shade);
    });
    screen.text("LEFT AND RIGHT = LEVEL", middle, 112, DARK, { align: "center" });
    screen.text(`${action} = OFF AND ON`, middle, 120, DARK, { align: "center" });
  };

  return {
    screen,
    phase: () => phase,
    mission: () => mission()?.id,
    slot: () => slot,
    menu,
    page: () => page,
    inHand: () => (phase === "run" ? run?.inHand?.() : undefined),
    outcome: () => run?.outcome(),
    isLive: () => phase === "run" && !paused && run != null && run.outcome() == null && !run.awaitsAction(),
    awaitsStart: () => paused || phase === "title" || run?.canRestart() === true || run?.awaitsAction() === true,
    sound: () => levels,
    cycleSound() {
      const { music, sfx, muted } = levels;
      if (muted) setLevels({ ...levels, muted: false, music: music > 0 || sfx <= 0 ? music : before.music });
      else if (music > 0 && sfx > 0) {
        before.music = music;
        setLevels({ ...levels, music: 0 });
      } else setLevels({ ...levels, muted: true, music: music > 0 ? music : before.music });
    },
    music() {
      if (phase === "run" && run?.hush?.() === true) return undefined;
      // A mission still to come has no tune yet: the one the handheld opened on goes on under its card.
      return gameFor(mission()?.id ?? options.mission).music;
    },
    paused: () => paused,
    pauseMenu: () => (paused ? pauseMenu() : []),
    picked: () => (paused ? pausePicked : picked),
    setPaused(next) {
      // Only a run in play has anything to hold still.
      const held = next && phase === "run" && run != null && run.outcome() == null && !run.awaitsAction();
      if (held && !paused) {
        pausePicked = 0;
        settled = false;
      }
      if (!held) page = undefined;
      paused = held;
    },
    restart,
    inspect: () => run?.inspect?.(),
    playtest(code) {
      const button = phase === "run" && !paused ? run?.playtest?.[code] : undefined;
      button?.();
      return button != null;
    },
    step(input) {
      tick++;
      if (page === SOUND_PAGE) return setSound(input);
      if (page != null) return readPage(input);
      if (paused) {
        // The run holds still under its menu: the pad picks a line, the big button takes it, and the small one, or a
        // push to the left, carries on. Whatever way he was walking when it was paused is not a push.
        const lines = pauseMenu();
        const lean = leanOf(input);
        if (!settled) leaning = { x: lean.x, y: leaning.y };
        settled = true;
        if (lean.y !== 0 && lean.y !== leaning.y) pausePicked = (pausePicked + lean.y + lines.length) % lines.length;
        const back = lean.x < 0 && leaning.x >= 0;
        leaning = lean;
        const line = lines[pausePicked];
        if (input.second || back || (input.action && line.id === "resume")) paused = false;
        else if (!input.action) return;
        else if (line.id === "restart") restart();
        else if (line.id === "title") toTitle();
        else openPage(line.id);
        return;
      }
      if (phase === "title") {
        const lean = leanOf(input);
        if (lean.x !== 0 && lean.x !== leaning.x) {
          slot = ((slot - 1 + lean.x + SANTA_MISSION_COUNT) % SANTA_MISSION_COUNT) + 1;
          picked = 0;
        }
        const lines = menu();
        if (lean.y !== 0 && lean.y !== leaning.y && lines.length > 0) {
          picked = (picked + lean.y + lines.length) % lines.length;
        }
        leaning = lean;
        const line = lines[Math.min(picked, lines.length - 1)];
        if (input.action && line?.page === true) openPage(line.id);
        else if (input.action && line != null) start(line.id, false);
        return;
      }
      if (run == null) return;
      if (input.action && run.canRestart()) return restart();
      // With a card up, the second button goes back to the title: the game's progress is already kept.
      if (input.second && (run.canRestart() || run.awaitsAction())) return toTitle();
      const report = run.step(input);
      for (const cue of report.cues) options.play?.(cue);
      if (report.say != null) options.onAnnounce?.(report.say);
    },
    draw() {
      const current = mission();
      if (page === SOUND_PAGE) return drawSound();
      if (page != null && current != null) {
        furthest = gameFor(current.id).drawPage?.(screen, page, tick, scroll) ?? 0;
        scroll = Math.min(scroll, furthest);
        return;
      }
      if (phase === "title" || run == null) return drawTitle();
      run.draw(screen);
      if (paused) drawPaused();
    },
  };
}
