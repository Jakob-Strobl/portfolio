import type { Note, Track } from "./audio";
import type { SantaMissionId } from "./missions";
import { createReindeerRoundup } from "./reindeer-roundup/mission";
import type { Screen } from "./screen";

/** What the handheld's buttons are doing on one step of a mission. */
export type MissionInput = {
  /** The pad, each axis from -1 to 1. */
  x: number;
  y: number;
  /** The action button was pressed on this step. */
  action: boolean;
  /** The second button was pressed on this step. A mission with no use for it leaves it alone. */
  second: boolean;
};

/** What one step of a mission made. */
export type MissionReport = {
  /** The sounds of the step. */
  cues: readonly (readonly Note[])[];
  /** News worth saying aloud to someone who can't see the screen: a level cleared, a run over. */
  say?: string;
};

/** One go at a mission, from its first step until the player leaves it or loses. */
export type MissionRun = {
  /** Moves the mission on a sixtieth of a second. */
  step(input: MissionInput): MissionReport;
  draw(screen: Screen): void;
  /** Set once the run is over for good. A mission that goes on level after level stays undecided. */
  outcome(): "won" | "lost" | undefined;
  /** A card is up that the action button answers, so a tap anywhere on the screen should count as a press. */
  awaitsAction(): boolean;
  /** The run is over and has shown how it ended: the action button may start another. */
  canRestart(): boolean;
  /** What the action button would use right now, if the mission has more than one thing for it: e.g. `carrot`. */
  inHand?(): string | undefined;
  /** The music should hold its peace: the run is playing a tune of its own, for a level cleared or a run lost. */
  hush?(): boolean;
  /** Extra buttons for a development playtest, by key code, e.g. `KeyC`. */
  playtest?: Record<string, () => void>;
  /** The run's own state, for playtest tools to read. */
  inspect?(): unknown;
};

/** A line of a mission's menu on the title card: a way to start it, or with `page`, something to read. */
export type MissionMenuItem = { id: string; label: string; page?: boolean };

/** What a mission is given to remember things with: one piece of text, kept on the device. */
export type MissionContext = {
  save: { read(): string | undefined; write(text: string): void };
  /** Today's date as the whole world counts it, e.g. `2026-12-05`: for anything that is the same for everyone today. */
  today(): string;
};

export type MissionGame = {
  /** What the action button is called in this mission, in capitals for the handheld's screen. */
  action: string;
  /** The mission's tune, which goes round under its title and its runs. */
  music?: Track;
  drawTitle(screen: Screen, tick: number): void;
  /** The ways to start, top to bottom, as things stand now. The first is what a plain press starts. */
  menu(): readonly MissionMenuItem[];
  /**
   * Draws a page of the menu, for a line marked `page`. `scroll` is how far down it the player has gone, in pixels;
   * returns how far down there is to go.
   */
  drawPage?(screen: Screen, id: string, tick: number, scroll: number): number;
  /**
   * Starts a run from a line of the menu. `again` restarts the run in play rather than choosing afresh. `playtest`
   * carries the page's query string in development, and is empty otherwise.
   */
  start(options: { mode: string; again: boolean; seed: number; playtest: URLSearchParams }): MissionRun;
};

/** Every playable mission's game. The handheld loads this file only once someone is about to play. */
export const MISSION_GAMES: Record<SantaMissionId, (context: MissionContext) => MissionGame> = {
  "reindeer-roundup": createReindeerRoundup,
};
