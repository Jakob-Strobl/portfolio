import { onCleanup, onMount, Show } from "solid-js";

import { prefersReducedMotion } from "~/components/page-bar";

/** Plays a one-off animation again, even if it is still running from the last time. */
export function restartAnimation(element: HTMLElement, className: string) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

const STAR_PATH = "M5 0 L6.2 3.8 L10 5 L6.2 6.2 L5 10 L3.8 6.2 L0 5 L3.8 3.8 Z";

export type PresentLook = "fresh" | "next" | "later" | "finale" | "lid";

const PRESENT_STYLES: Record<PresentLook, { box: string; ribbon: string; knot: string; number: string }> = {
  fresh: {
    box: "border-xmas-gold/70 bg-[#4a1424] shadow-[0_0_0.7rem_rgb(243_210_126/0.45)]",
    ribbon: "bg-xmas-gold",
    knot: "bg-xmas-gold-soft shadow-[0_0_6px_var(--color-xmas-gold)]",
    number: "text-white",
  },
  next: {
    box: "border-xmas-gold/50 bg-night-900",
    ribbon: "bg-xmas-red/75",
    knot: "bg-xmas-gold shadow-[0_0_5px_var(--color-xmas-gold)]",
    number: "text-white/80",
  },
  // Days further out aren't live yet: wrapped in the site's own night violet, without the Christmas colors that
  // mark the days that are open, today's, tomorrow's and Christmas Day.
  later: {
    box: "border-night-300/12 bg-night-900/80",
    ribbon: "bg-night-300/22",
    knot: "bg-night-200/35",
    number: "text-white/40",
  },
  // The wrapping an opened day's door wore, lifted off as the page loads.
  lid: {
    box: "border-xmas-gold/60 bg-[#4a1424]",
    ribbon: "bg-xmas-gold",
    knot: "bg-xmas-gold-soft",
    number: "text-white",
  },
  finale: {
    box: "border-xmas-red/55 bg-[#3a0f1c]",
    ribbon: "bg-xmas-gold/70",
    knot: "bg-xmas-gold shadow-[0_0_6px_var(--color-xmas-gold)]",
    number: "text-xmas-gold-soft",
  },
};

/**
 * A small wrapped present. The ribbon crosses toward the lower right, leaving the top left for the day's number.
 * It jiggles on hover, like a present being given a shake.
 */
export default function AdventPresentTile(props: { day: number; look: PresentLook; large?: boolean }) {
  const style = () => PRESENT_STYLES[props.look];
  return (
    <span
      class={`advent-tile-present absolute inset-0 overflow-hidden rounded-[inherit] border ${style().box}`}
      classList={{ "advent-tile-fresh": props.look === "fresh" }}
    >
      <span
        aria-hidden="true"
        class={`absolute inset-y-0 left-[70%] -translate-x-1/2 ${props.large ? "w-1.5" : "w-[3px]"} ${style().ribbon}`}
      />
      <span
        aria-hidden="true"
        class={`absolute inset-x-0 top-[70%] -translate-y-1/2 ${props.large ? "h-1.5" : "h-[3px]"} ${style().ribbon}`}
      />
      <Show
        when={props.look === "finale"}
        fallback={
          <span
            aria-hidden="true"
            class={`absolute top-[70%] left-[70%] -translate-1/2 rounded-full ${props.large ? "size-3" : "size-[7px]"} ${style().knot}`}
          />
        }
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 10 10"
          class="absolute top-[70%] left-[70%] -translate-1/2 fill-xmas-gold drop-shadow-[0_0_3px_var(--color-xmas-gold)]"
          classList={{ "size-2.5": !props.large, "size-4": props.large }}
        >
          <path d={STAR_PATH} />
        </svg>
      </Show>
      <span
        class={`absolute leading-none font-semibold tabular-nums ${style().number}`}
        classList={{
          "top-[3px] left-[4px] text-[0.72rem]": !props.large,
          "top-2 left-2 text-lg sm:top-2.5 sm:left-2.5 sm:text-xl": props.large,
        }}
      >
        {props.day}
      </span>
    </span>
  );
}

/** The small gold star an opened day wears in its corner, like the one on top of a tree. */
export function AdventOpenedStar(props: { class: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 10 10"
      class={`advent-opened-star pointer-events-none absolute fill-xmas-gold drop-shadow-[0_0_3px_var(--color-xmas-gold)] ${props.class}`}
    >
      <path d={STAR_PATH} />
    </svg>
  );
}

/** How soon a door's wrapping lifts once it scrolls into view, and how far apart doors that arrive together go. */
const IN_VIEW_LID_DELAY_MS = 90;
const IN_VIEW_LID_STEP_MS = 60;
let lidsArriving = 0;

/**
 * The wrapping an opened day's door still wears when the page loads: it lifts off, a beat after the door appears,
 * to show the day is open. A door out of sight keeps its wrapping on until it scrolls into view, so days further down
 * the month unwrap as the visitor reaches them. Purely decorative, and not drawn when the visitor prefers reduced
 * motion.
 */
export function AdventOpenedLid(props: { day: number; delayMs: number; large?: boolean }) {
  let lid: HTMLSpanElement | undefined;

  onMount(() => {
    const door = lid?.parentElement;
    if (lid == null || door == null || typeof IntersectionObserver === "undefined" || prefersReducedMotion()) return;
    const element = lid;
    let firstLook = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const wasFirstLook = firstLook;
        firstLook = false;
        if (!entry.isIntersecting) {
          // Out of sight on load: hold the wrapping on until the door comes into view.
          if (wasFirstLook) element.dataset.lid = "waiting";
          return;
        }
        observer.disconnect();
        // In sight on load: the lift already runs on the page's own timing.
        if (wasFirstLook) return;
        // Doors that come into view in the same frame unwrap one after another.
        if (lidsArriving === 0) requestAnimationFrame(() => (lidsArriving = 0));
        element.style.setProperty("--lid-delay", `${IN_VIEW_LID_DELAY_MS + lidsArriving++ * IN_VIEW_LID_STEP_MS}ms`);
        delete element.dataset.lid;
      },
      { threshold: 0.6 },
    );
    // Watch the door, not the wrapping: the wrapping moves as it lifts.
    observer.observe(door);
    onCleanup(() => observer.disconnect());
  });

  return (
    <span
      ref={lid}
      aria-hidden="true"
      class="advent-lid pointer-events-none absolute inset-0 z-10 rounded-[inherit]"
      style={{ "--lid-delay": `${props.delayMs}ms` }}
    >
      <AdventPresentTile day={props.day} look="lid" large={props.large} />
    </span>
  );
}
