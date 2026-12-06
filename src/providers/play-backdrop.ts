import { createSignal } from "solid-js";

/** Where the choice is kept on the device, once someone has made one. */
export const PLAY_BACKDROP_KEY = "santas-mission:backdrop";

const [shown, setShown] = createSignal(false);

/**
 * Whether a game-only page shows the site's moving background behind the game. Off until `loadPlayBackdrop` has run in
 * the browser, so the server and the first paint agree.
 */
export const playBackdrop = shown;

/**
 * Reads the visitor's choice. With none made, the background shows, unless they have asked their device for less
 * motion.
 */
export function loadPlayBackdrop() {
  let chosen: string | null = null;
  try {
    chosen = window.localStorage.getItem(PLAY_BACKDROP_KEY);
  } catch {
    // Storage is blocked: the default, and nothing remembered.
  }
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  setShown(chosen === "on" || (chosen !== "off" && !calm));
}

export function setPlayBackdrop(next: boolean) {
  setShown(next);
  try {
    window.localStorage.setItem(PLAY_BACKDROP_KEY, next ? "on" : "off");
  } catch (error) {
    console.error("Could not remember the background choice", error);
  }
}
