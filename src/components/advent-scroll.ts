import { createEffect, on, onCleanup } from "solid-js";

import { restartAnimation } from "~/components/advent-present-tile";
import { PAGE_ROOT_ATTRIBUTE, PAGE_SECTION_ATTRIBUTE, scrollToAnchor } from "~/components/page-bar";

const HOLD_ENTRY_MS = 6_000;
const RELEASE_EVENTS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

export function getAdventEntryId(day: number) {
  return `day-${day}`;
}

/** Marks the card for a day still to come. */
export const ADVENT_CLOSED_DOOR_ATTRIBUTE = "data-advent-door";

/** Sent from a day's card to the stack of days to come, to fan it out so that day can be seen. */
export const ADVENT_STACK_EXPAND_EVENT = "advent-stack-expand";

/**
 * Scrolls to a day's card. The card for a day still to come flashes gold, to show which one is meant, and so does an
 * opened day's when `flash` is set; a day tucked behind tomorrow's fans the stack out first, and the page scrolls to
 * the stack's top, which stays put as it opens.
 */
export function scrollToAdventDay(day: number, behavior: ScrollBehavior = "smooth", flash = false) {
  const card = document.getElementById(getAdventEntryId(day));
  if (card == null) return;
  const stack = card.hasAttribute(PAGE_SECTION_ATTRIBUTE) ? null : card.closest<HTMLElement>("[id].advent-stack");
  stack?.dispatchEvent(new CustomEvent(ADVENT_STACK_EXPAND_EVENT));
  const target = scrollToAnchor(stack?.id ?? card.id, behavior);
  if (flash || card.hasAttribute(ADVENT_CLOSED_DOOR_ATTRIBUTE)) restartAnimation(card, "advent-flash");
  return target;
}

/**
 * Embeds above the entry can finish loading after the jump and push it down. Keep the entry in place while the
 * page settles, and let go as soon as the visitor scrolls or interacts.
 */
function holdEntryInView(target: HTMLElement, behavior: ScrollBehavior) {
  // Observe the page container: the body stays viewport-sized while the content overflows it.
  const page = target.closest(`[${PAGE_ROOT_ATTRIBUTE}]`);
  if (page == null || typeof ResizeObserver === "undefined") return () => {};

  let isFirstObservation = true;
  const observer = new ResizeObserver(() => {
    // ResizeObserver reports once on observe; only later size changes move the entry.
    if (isFirstObservation) return void (isFirstObservation = false);
    target.scrollIntoView({ block: "start", behavior });
  });
  const release = () => {
    observer.disconnect();
    window.clearTimeout(timeout);
    for (const type of RELEASE_EVENTS) window.removeEventListener(type, release);
  };
  const timeout = window.setTimeout(release, HOLD_ENTRY_MS);
  for (const type of RELEASE_EVENTS) window.addEventListener(type, release, { passive: true });
  observer.observe(page);
  return release;
}

/** After landing on a day, wait this long before acting on it, so the visitor sees what happens next. */
const AFTER_LANDING_MS = 450;

/**
 * A day permalink lands on its entry. The first landing is instant; later in-page jumps glide, and the card they
 * land on flashes gold. `onLanded` runs once the entry is in view.
 */
export function createAdventLanding(focusDay: () => number | undefined, onLanded?: (day: number) => void) {
  let hasScrolled = false;
  let isFirstRun = true;
  let releaseHold = () => {};
  let landedTimer: number | undefined;
  onCleanup(() => {
    releaseHold();
    clearTimeout(landedTimer); // Runs on the server too, where there is no window.
  });

  createEffect(
    on(focusDay, (day) => {
      // Any day after the one the page opened on was picked on the page, from the day bar or a door.
      const isJump = !isFirstRun;
      isFirstRun = false;
      releaseHold();
      window.clearTimeout(landedTimer);
      if (day == null) return;

      const behavior: ScrollBehavior = hasScrolled ? "smooth" : "auto";
      hasScrolled = true;
      requestAnimationFrame(() => {
        const target = scrollToAdventDay(day, behavior, isJump);
        if (target != null) releaseHold = holdEntryInView(target, behavior);
        if (onLanded != null) landedTimer = window.setTimeout(() => onLanded(day), AFTER_LANDING_MS);
      });
    }),
  );
}
