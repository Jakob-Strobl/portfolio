import { createSignal, onCleanup, onMount } from "solid-js";
import type { Accessor } from "solid-js";

import { prefersReducedMotion } from "~/components/page-bar";

/**
 * The newest day arrives wrapped. A visitor unwraps it once; the browser remembers, so it stays open on later visits.
 * Earlier days are always open.
 */
export type GiftState = "wrapped" | "opening" | "open";

export type LatestGift = {
  state: Accessor<GiftState>;
  /** Whether this visit watched it unwrap, rather than finding it already open. */
  unwrapped: Accessor<boolean>;
  open: () => void;
};

const OPENED_DAY_KEY = "advent-of-building:opened-day";
/** How long the ribbon and paper take to come off before the day's content unfolds. */
export const GIFT_UNWRAP_MS = 750;

function readOpenedDay() {
  try {
    return Number(window.localStorage.getItem(OPENED_DAY_KEY)) || 0;
  } catch {
    return 0;
  }
}

function rememberOpenedDay(day: number) {
  try {
    if (day > readOpenedDay()) window.localStorage.setItem(OPENED_DAY_KEY, String(day));
  } catch (error) {
    console.error("Could not remember the opened Advent day", error);
  }
}

export function createLatestGift(day: number, onUnwrapped?: () => void): LatestGift {
  const [state, setState] = createSignal<GiftState>("wrapped");
  const [unwrapped, setUnwrapped] = createSignal(false);
  let timer: number | undefined;

  onMount(() => {
    if (readOpenedDay() >= day) setState("open");
  });
  onCleanup(() => clearTimeout(timer));

  return {
    state,
    unwrapped,
    open() {
      if (state() !== "wrapped") return;
      rememberOpenedDay(day);
      setUnwrapped(true);
      onUnwrapped?.();
      if (prefersReducedMotion()) return void setState("open");
      setState("opening");
      timer = window.setTimeout(() => setState("open"), GIFT_UNWRAP_MS);
    },
  };
}
