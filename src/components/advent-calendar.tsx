import { A, useLocation } from "@solidjs/router";
import { createEffect, createSignal, For, on, onCleanup, onMount, Show } from "solid-js";
import type { JSX } from "solid-js";

import { GIFT_UNWRAP_MS, type GiftState, type LatestGift } from "~/components/advent-gift";
import AdventDayBody from "~/components/advent-media";
import { AdventOpenedLid, AdventOpenedStar, lidDelayStyle } from "~/components/advent-present-tile";
import AdventProjectLabel from "~/components/advent-project-label";
import { getAdventEntryId } from "~/components/advent-scroll";
import AdventSleigh from "~/components/advent-sleigh";
import AdventUpcomingStack from "~/components/advent-upcoming-stack";
import { PAGE_ANCHOR_SCROLL_MARGIN, PAGE_SECTION_ATTRIBUTE, prefersReducedMotion } from "~/components/page-bar";
import { CARD_CONTENT_DELAY_MS, cardEntranceDelay } from "~/components/shadow/entrance";
import Shadow from "~/components/shadow/shadow";
import {
  ADVENT_DAYS,
  ADVENT_FINALE_DAY,
  type AdventDay,
  getAdventDayPath,
  getAdventLongDate,
  LATEST_ADVENT_DAY,
} from "~/data/advent-of-building";

const BAUBLE_CLASS = "absolute -top-1 -right-1 rounded-full bg-xmas-red shadow-light-lg shadow-xmas-red";

/** Bursts of light thrown out as the paper comes off, as offsets from the bow. */
const SPARKS = [
  { x: -7, y: -5 },
  { x: -4, y: -7.5 },
  { x: 0.5, y: -8 },
  { x: 4.5, y: -7 },
  { x: 7.5, y: -4.5 },
  { x: -8, y: 0.5 },
  { x: 8, y: 1 },
  { x: -5, y: 4.5 },
  { x: 5.5, y: 4 },
];

/** The numbered tile at the head of a day's card. Links to the day's permalink. */
function EntryDoor(props: { entry: AdventDay; isLatest: boolean; openingDelayMs: number }) {
  const location = useLocation();
  return (
    <A
      href={`${getAdventDayPath(props.entry.day)}${location.search}`}
      noScroll
      aria-label={`Link to Day ${props.entry.day}`}
      style={lidDelayStyle(props.openingDelayMs)}
      class="relative flex size-14 shrink-0 flex-col items-center justify-center rounded-lg border leading-none tabular-nums transition-[border-color,box-shadow] duration-300 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-xmas-gold sm:size-16"
      classList={{
        "advent-gold-paper border-xmas-gold-soft/80 text-night-900 shadow-gold-glow hover:shadow-gold-glow-lg":
          props.isLatest,
        "advent-opened-paper border-xmas-pine/45 text-white hover:border-xmas-pine hover:shadow-pine-glow":
          !props.isLatest,
      }}
    >
      <Show
        when={props.isLatest}
        fallback={
          <>
            <AdventOpenedStar class="-top-1.5 -right-1.5 size-3.5" />
            <AdventOpenedLid day={props.entry.day} large />
          </>
        }
      >
        <span aria-hidden="true" class={`${BAUBLE_CLASS} z-20 size-2.5`} />
        <AdventOpenedLid day={props.entry.day} large glitter />
      </Show>
      <span
        class="text-[0.55rem] font-semibold tracking-[0.12em] uppercase"
        classList={{ "text-night-800/80": props.isLatest, "text-xmas-pine/85": !props.isLatest }}
      >
        Dec
      </span>
      <span class="mt-1 text-xl font-semibold sm:text-2xl">{props.entry.day}</span>
    </A>
  );
}

/** Folds its content away to nothing, and unfolds it smoothly. */
function Fold(props: { open: boolean; id?: string; children: JSX.Element }) {
  // Clip only while folded or moving, so focus rings and the mobile X bleed show once it is open.
  const [settled, setSettled] = createSignal(props.open);
  createEffect(
    on(
      () => props.open,
      () => setSettled(false),
      { defer: true },
    ),
  );

  return (
    <div
      id={props.id}
      inert={!props.open || undefined}
      class="grid transition-[grid-template-rows] duration-[650ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]"
      classList={{ "grid-rows-[1fr]": props.open, "grid-rows-[0fr]": !props.open }}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && props.open) setSettled(true);
      }}
    >
      <div class="min-h-0" classList={{ "overflow-hidden": !(props.open && settled()) }}>
        {props.children}
      </div>
    </div>
  );
}

/** A loop of the bow, as drawn on the right; the left loop mirrors it. */
const BOW_LOOP = "M60 34 C78 4 112 6 106 28 C102 44 78 44 60 34 Z";
const BOW_LOOP_SHADE = "M60 34 C72 18 92 16 96 26 C92 34 76 36 60 34 Z";
const BOW_TAIL = "M62 38 L78 66 L70 62 L66 70 L58 40 Z";
const MIRROR = "matrix(-1 0 0 1 120 0)";

/** The wrapped present standing in for the newest day until the visitor opens it. */
function Present(props: { day: number; controls: string; onOpen: () => void }) {
  return (
    <div class="pt-5 pb-1">
      <button
        type="button"
        aria-expanded="false"
        aria-controls={props.controls}
        onClick={() => props.onOpen()}
        class="advent-present group relative block h-40 w-full cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-xmas-gold sm:h-48"
      >
        {/* The light inside, seen as the paper parts. */}
        <span aria-hidden="true" class="advent-present-glow absolute inset-0 rounded-[inherit]" />
        {/* Two halves of the wrapping paper, which slide apart. */}
        <span aria-hidden="true" class="advent-present-paper advent-present-paper-left" />
        <span aria-hidden="true" class="advent-present-paper advent-present-paper-right" />
        <span aria-hidden="true" class="advent-present-ribbon advent-present-ribbon-y" />
        <span aria-hidden="true" class="advent-present-ribbon advent-present-ribbon-x" />
        <svg aria-hidden="true" viewBox="0 0 120 72" class="advent-present-bow absolute top-1/2 left-1/2 w-28 sm:w-36">
          <g class="fill-xmas-gold stroke-[#a8822f]" stroke-width="1.5" stroke-linejoin="round">
            <path d={BOW_TAIL} />
            <path d={BOW_TAIL} transform={MIRROR} />
            <path d={BOW_LOOP} />
            <path d={BOW_LOOP} transform={MIRROR} />
            <path d={BOW_LOOP_SHADE} class="fill-[#d9b45c] stroke-none" />
            <path d={BOW_LOOP_SHADE} transform={MIRROR} class="fill-[#d9b45c] stroke-none" />
            <rect x="52" y="27" width="16" height="15" rx="5" />
          </g>
        </svg>
        <span aria-hidden="true" class="absolute top-1/2 left-1/2">
          <For each={SPARKS}>
            {(spark, index) => (
              <span
                class="advent-present-spark"
                style={{ "--x": `${spark.x}rem`, "--y": `${spark.y}rem`, "--i": String(index()) }}
              />
            )}
          </For>
        </span>
        <span class="advent-present-cta absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-xmas-gold/40 bg-night-black/75 px-3 py-1 text-sm font-medium whitespace-nowrap text-xmas-gold-soft backdrop-blur-sm sm:bottom-4">
          Open Day {props.day}
        </span>
      </button>
    </div>
  );
}

function DayCard(props: { entry: AdventDay; index: number; gift: LatestGift }) {
  const isLatest = props.entry.day === LATEST_ADVENT_DAY.day;
  const state = (): GiftState => (isLatest ? props.gift.state() : "open");
  const isWrapped = () => state() === "wrapped";
  const entryId = getAdventEntryId(props.entry.day);
  const headingId = `${entryId}-title`;
  const teaserId = `${entryId}-teaser`;
  const contentId = `${entryId}-content`;
  let heading: HTMLHeadingElement | undefined;
  let focusTimer: number | undefined;
  onCleanup(() => clearTimeout(focusTimer));

  const open = () => {
    props.gift.open();
    // The button goes away with the paper; move focus to what it revealed.
    focusTimer = window.setTimeout(() => heading?.focus({ preventScroll: true }), GIFT_UNWRAP_MS);
  };

  const header = () => (
    // The door and the title line up along their tops, so a title that wraps grows down rather than re-centering.
    <div class="flex items-start gap-4 [grid-area:header] sm:gap-5">
      {/* The door's wrapping lifts off once the card's content has faded in. */}
      <EntryDoor entry={props.entry} isLatest={isLatest} openingDelayMs={cardEntranceDelay(props.index) + 750} />
      {/* The teaser and the real heading share one cell and cross-fade. */}
      <div class="grid min-w-0 flex-1 [grid-template-areas:'heading']">
        <Show when={isLatest}>
          <div inert={!isWrapped() || undefined} class="advent-gift-teaser [grid-area:heading]">
            <p class="text-sm font-medium tracking-wide text-xmas-gold-soft">{getAdventLongDate(props.entry.day)}</p>
            <p id={teaserId} class="mt-1 text-2xl leading-tight font-medium tracking-tight sm:text-4xl">
              A new present is ready
            </p>
          </div>
        </Show>
        <div inert={isWrapped() || undefined} class="advent-gift-heading [grid-area:heading]">
          <p class="advent-reveal flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium tracking-wide text-xmas-pine">
            <AdventProjectLabel project={props.entry.project} spoiler={props.entry.spoiler} />
          </p>
          <h2
            id={headingId}
            ref={heading}
            tabIndex={-1}
            style={{ "--i": "1" }}
            class="advent-reveal mt-1 leading-tight font-medium tracking-tight text-white outline-none"
            classList={{ "text-2xl sm:text-4xl": isLatest, "text-[1.625rem] sm:text-[2rem]": !isLatest }}
          >
            <span class="sr-only">Day {props.entry.day}: </span>
            {props.entry.title}
          </h2>
        </div>
      </div>
    </div>
  );

  return (
    <li
      id={entryId}
      {...{ [PAGE_SECTION_ATTRIBUTE]: props.entry.day }}
      // Strung to the day above it: the wire drops in once the card has grown in, its lights just after.
      style={{ "--string-delay": `${cardEntranceDelay(props.index) + 450}ms` }}
      class={`advent-day relative rounded-lg ${PAGE_ANCHOR_SCROLL_MARGIN}`}
    >
      <Show when={props.index > 0}>
        <StringOfLights gap={props.index} />
      </Show>
      <Shadow
        warmupDelayMs={cardEntranceDelay(props.index)}
        contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}
        paddingOverride="p-4 sm:p-7"
        shadowOpacity={isLatest ? () => 0.72 : undefined}
      >
        <article
          aria-labelledby={isWrapped() ? teaserId : headingId}
          data-gift={state()}
          data-unwrapped={isLatest && props.gift.unwrapped() ? "" : undefined}
          class="advent-gift"
        >
          {/* Every day's title heads the column of words beside its video. The newest day's present sits where its
              words will be, and spans the card until the paper starts coming off and the video comes in beside it. */}
          <Show when={isLatest} fallback={<AdventDayBody entry={props.entry} header={header} />}>
            <AdventDayBody
              entry={props.entry}
              header={header}
              showMedia={!isWrapped()}
              foldWords={(words) => (
                <>
                  <Fold open={state() !== "open"}>
                    <Present day={props.entry.day} controls={contentId} onOpen={open} />
                  </Fold>
                  <Fold open={state() === "open"} id={contentId}>
                    {words}
                  </Fold>
                </>
              )}
            />
          </Show>
        </article>
      </Shadow>
    </li>
  );
}

/** The colors of the lights between days, from the site's palette, in the order they hang: warm and cool by turns. */
const LIGHT_COLORS = [
  "var(--color-xmas-red)",
  "var(--color-xmas-pine)",
  "var(--color-xmas-gold)",
  "var(--color-night-300)",
  "var(--color-xmas-gold-soft)",
];

/** A fixed, irregular sequence in [0, 1) (mulberry32): the same on the server and in the browser. */
function seededScatter(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIVIDER_LIGHT_COUNT = 37;

/**
 * The lights along the line before the days to come, across its middle where the line is bright, clipped on as a
 * strand would be by hand: unevenly spaced, most hanging down and some pointing up, each leaning its own way and
 * sitting a touch higher or lower. Never more than three down or two up in a row, and no two neighbours share a color.
 */
const DIVIDER_LIGHTS = (() => {
  const next = seededScatter(1225);
  const middle = (DIVIDER_LIGHT_COUNT - 1) / 2;
  const lights = [];
  let run = { up: false, length: 0 };
  let color = 0;
  for (let index = 0; index < DIVIDER_LIGHT_COUNT; index++) {
    const wantsUp = next() < 0.38;
    const up = run.length >= (run.up ? 2 : 3) ? !run.up : wantsUp;
    run = up === run.up ? { up, length: run.length + 1 } : { up, length: 1 };
    color = (color + 1 + Math.floor(next() * (LIGHT_COLORS.length - 1))) % LIGHT_COLORS.length;
    const lean = (next() < 0.5 ? -1 : 1) * (4 + next() * 28);
    lights.push({
      index,
      x: (6 + (index * 88) / (DIVIDER_LIGHT_COUNT - 1) + (next() - 0.5) * 1.6).toFixed(2),
      at: `${(0.24 + next() * 0.12).toFixed(3)}rem`,
      tilt: `${(up ? 180 : 0) + Math.round(lean)}deg`,
      color: LIGHT_COLORS[color],
      // In steps from the middle, scaled to a dozen however many lights there are, so the strand lights up and
      // twinkles at the same pace.
      fromMiddle: Math.round((Math.abs(index - middle) * 12) / middle),
    });
  }
  return lights;
})();

/** How many lights hang in each gap between days, in turn, so no two neighbouring gaps look alike. */
const LIGHTS_PER_GAP = [2, 3, 1, 3, 2, 1];

function lightsInGap(gap: number) {
  return LIGHTS_PER_GAP[(gap - 1) % LIGHTS_PER_GAP.length];
}

/** How soon a string of lights, or the line before the days to come, starts once it scrolls into view. */
const IN_VIEW_DELAY_MS = 90;
/** How long after the line before the days to come starts drawing out its lights come on. */
const DIVIDER_LIGHTS_AFTER_MS = 550;

/**
 * Holds a string of lights, or the line before the days to come, while it's out of sight on load, and plays it once it
 * scrolls into view, as the doors' wrapping does: `delays` restarts its timing from that moment. In sight on load, it
 * runs on the page's own timing.
 */
function holdUntilInView(element: HTMLElement, delays: Record<string, number>) {
  if (typeof IntersectionObserver === "undefined" || prefersReducedMotion()) return;
  let firstLook = true;
  const observer = new IntersectionObserver(
    ([entry]) => {
      const wasFirstLook = firstLook;
      firstLook = false;
      if (!entry.isIntersecting) {
        if (wasFirstLook) element.dataset.waiting = "";
        return;
      }
      observer.disconnect();
      if (wasFirstLook) return;
      for (const [name, ms] of Object.entries(delays)) element.style.setProperty(name, `${ms}ms`);
      delete element.dataset.waiting;
    },
    // Once it's a little way up from the bottom of the screen, so it's seen coming on.
    { rootMargin: "0px 0px -12% 0px" },
  );
  observer.observe(element);
  onCleanup(() => observer.disconnect());
}

/**
 * The string between a day and the one above it: a gold wire with one to three lights hanging off it, tilted one way
 * then the other. Colors carry on along the string rather than starting over in each gap.
 */
function StringOfLights(props: { gap: number }) {
  const count = lightsInGap(props.gap);
  let before = 0;
  for (let gap = 1; gap < props.gap; gap++) before += lightsInGap(gap);
  return (
    <span
      aria-hidden="true"
      class="advent-string"
      ref={(element) => onMount(() => holdUntilInView(element, { "--string-delay": IN_VIEW_DELAY_MS }))}
    >
      <For each={Array.from({ length: count }, (_, index) => before + index)}>
        {(light, index) => (
          <span
            class="advent-light"
            style={{
              "--at": `${((index() + 1) / (count + 1)) * 100}%`,
              "--tilt": light % 2 ? "28deg" : "-28deg",
              "--light": LIGHT_COLORS[light % LIGHT_COLORS.length],
              "--n": String(index()),
            }}
          />
        )}
      </For>
    </span>
  );
}

/**
 * Every day so far as a card, oldest first, then the stack of days to come. Christmas Day ends with a sleigh ride.
 */
export default function AdventCalendar(props: { gift: LatestGift }) {
  const [flying, setFlying] = createSignal(false);
  let sleighTimer: number | undefined;
  onCleanup(() => clearTimeout(sleighTimer));

  createEffect(
    on(props.gift.unwrapped, (unwrapped) => {
      if (!unwrapped || LATEST_ADVENT_DAY.day !== ADVENT_FINALE_DAY || prefersReducedMotion()) return;
      sleighTimer = window.setTimeout(() => setFlying(true), GIFT_UNWRAP_MS);
    }),
  );
  // Development preview of the Christmas flight: add ?sleigh to the URL.
  onMount(() => {
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("sleigh")) setFlying(true);
  });

  return (
    <>
      {/* The gap between days is the length of the string between their doors; --door-x is a door's centre. */}
      <ol
        class="flex list-none flex-col gap-(--advent-gap) p-0 [--advent-gap:2rem] [--door-x:2.75rem] sm:[--advent-gap:2.75rem] sm:[--door-x:3.75rem]"
        aria-label="Days so far"
      >
        <For each={ADVENT_DAYS}>{(entry, index) => <DayCard entry={entry} index={index()} gift={props.gift} />}</For>
        {/* A gold line between the days so far and the days to come, drawn out as tomorrow's card arrives, its
            lights coming on from the middle once it has. */}
        <li
          aria-hidden="true"
          style={{
            "--divider-delay": `${cardEntranceDelay(ADVENT_DAYS.length)}ms`,
            "--string-delay": `${cardEntranceDelay(ADVENT_DAYS.length) + DIVIDER_LIGHTS_AFTER_MS}ms`,
          }}
          ref={(element) =>
            onMount(() =>
              holdUntilInView(element, {
                "--divider-delay": IN_VIEW_DELAY_MS,
                "--string-delay": IN_VIEW_DELAY_MS + DIVIDER_LIGHTS_AFTER_MS,
              }),
            )
          }
          // Two gaps around one line would set the days to come too far apart.
          class="advent-divider relative -my-2.5 sm:-my-3.5"
        >
          <For each={DIVIDER_LIGHTS}>
            {(light) => (
              <span
                class="advent-light"
                // Phones keep every other light, so they don't crowd.
                classList={{ "max-sm:hidden": light.index % 2 === 1 }}
                style={{
                  left: `${light.x}%`,
                  "--at": light.at,
                  "--tilt": light.tilt,
                  "--light": light.color,
                  "--n": String(light.fromMiddle),
                }}
              />
            )}
          </For>
        </li>
        <AdventUpcomingStack warmupDelayMs={cardEntranceDelay(ADVENT_DAYS.length)} />
      </ol>
      <AdventSleigh flying={flying()} onLanded={() => setFlying(false)} />
    </>
  );
}
