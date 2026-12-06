import type { Note } from "./audio";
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

export type MissionView = {
  /** The best score on this device, if there is one. */
  best?: number;
  /** What the action button does once the run is over, e.g. "BELL = AGAIN". */
  prompt?: string;
};

/** One go at a mission, from its first step to its win or loss. */
export type MissionRun = {
  /** Moves the mission on a sixtieth of a second, and returns the sounds that step made. */
  step(input: MissionInput): readonly (readonly Note[])[];
  draw(screen: Screen, view: MissionView): void;
  outcome(): "won" | "lost" | undefined;
  /** The run is over and has shown how it ended: the action button may start another. */
  canRestart(): boolean;
  /** The run's score in seconds; lower is better. */
  seconds(): number;
  /** A sentence for screen readers once the run is over. */
  summary(): string;
  /** Extra buttons for a development playtest, by key code, e.g. `KeyC`. */
  playtest?: Record<string, () => void>;
  /** The run's own state, for playtest tools to read. */
  inspect?(): unknown;
};

export type MissionGame = {
  /** What the action button is called in this mission, in capitals for the handheld's screen. */
  action: string;
  drawTitle(screen: Screen, tick: number): void;
  /** Starts a run. `playtest` carries the page's query string in development, and is empty otherwise. */
  start(options: { seed: number; playtest: URLSearchParams }): MissionRun;
};

/** Every playable mission's game. The handheld loads this file only once someone is about to play. */
export const MISSION_GAMES: Record<SantaMissionId, () => MissionGame> = {
  "reindeer-roundup": createReindeerRoundup,
};
