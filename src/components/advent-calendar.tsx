import { A, useLocation } from "@solidjs/router";
import { createEffect, createSignal, For, on, onCleanup, onMount, Show } from "solid-js";
import type { JSX } from "solid-js";

import { GIFT_UNWRAP_MS, type GiftState, type LatestGift } from "~/components/advent-gift";
import AdventMedia from "~/components/advent-media";
import AdventPresentTile from "~/components/advent-present-tile";
import AdventProjectLabel from "~/components/advent-project-label";
import { ADVENT_CLOSED_DOOR_ATTRIBUTE, getAdventEntryId } from "~/components/advent-scroll";
import AdventSleigh from "~/components/advent-sleigh";
import { PAGE_ANCHOR_SCROLL_MARGIN, PAGE_SECTION_ATTRIBUTE, prefersReducedMotion } from "~/components/page-bar";
import Shadow from "~/components/shadow/shadow";
import {
  ADVENT_DAYS,
  ADVENT_FINALE_DAY,
  type AdventDay,
  getAdventDayPath,
  getAdventLongDate,
  LATEST_ADVENT_DAY,
  UPCOMING_ADVENT_DAYS,
} from "~/data/advent-of-building";

const BAUBLE_CLASS = "absolute -top-1 -right-1 rounded-full bg-xmas-red shadow-[0_0_8px_var(--color-xmas-red)]";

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
function EntryDoor(props: { entry: AdventDay; isLatest: boolean }) {
  const location = useLocation();
  return (
    <A
      href={`${getAdventDayPath(props.entry.day)}${location.search}`}
      noScroll
      aria-label={`Link to Day ${props.entry.day}`}
      class="relative flex size-14 shrink-0 flex-col items-center justify-center rounded-lg border leading-none tabular-nums transition-[border-color,box-shadow] duration-300 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-xmas-gold sm:size-16"
      classList={{
        "border-xmas-gold-soft/80 bg-xmas-gold text-night-900 shadow-[0_0_1.25rem_rgb(243_210_126/0.45)] hover:shadow-[0_0_1.75rem_rgb(243_210_126/0.7)]":
          props.isLatest,
        "border-xmas-pine/45 bg-xmas-pine-deep/75 text-white hover:border-xmas-pine hover:shadow-[0_0_0.9rem_rgb(116_214_164/0.35)]":
          !props.isLatest,
      }}
    >
      <Show when={props.isLatest}>
        <span aria-hidden="true" class={`${BAUBLE_CLASS} size-2.5`} />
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
        <span
          aria-hidden="true"
          class="advent-present-glow absolute inset-0 rounded-[inherit] bg-[radial-gradient(ellipse_at_center,rgb(248_230_184/0.85),rgb(243_210_126/0.35)_35%,rgb(232_89_111/0.12)_65%,transparent_80%)]"
        />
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

  return (
    <li id={entryId} {...{ [PAGE_SECTION_ATTRIBUTE]: props.entry.day }} class={PAGE_ANCHOR_SCROLL_MARGIN}>
      <Shadow
        warmupDelayMs={150 + props.index * 125}
        contentFadeInDelayMs={400}
        paddingOverride="p-4 sm:p-6"
        shadowOpacity={isLatest ? () => 0.72 : undefined}
      >
        <article
          aria-labelledby={isWrapped() ? teaserId : headingId}
          data-gift={state()}
          data-unwrapped={isLatest && props.gift.unwrapped() ? "" : undefined}
          class="advent-gift"
        >
          <div class="flex items-center gap-4 sm:gap-5">
            <EntryDoor entry={props.entry} isLatest={isLatest} />
            {/* The teaser and the real heading share one cell and cross-fade. */}
            <div class="grid min-w-0 flex-1 [grid-template-areas:'heading']">
              <Show when={isLatest}>
                <div inert={!isWrapped() || undefined} class="advent-gift-teaser self-center [grid-area:heading]">
                  <p class="text-sm font-medium tracking-wide text-xmas-gold">{getAdventLongDate(props.entry.day)}</p>
                  <p id={teaserId} class="mt-1 text-2xl leading-tight font-medium tracking-tight sm:text-4xl">
                    A new present is ready
                  </p>
                </div>
              </Show>
              <div inert={isWrapped() || undefined} class="advent-gift-heading self-center [grid-area:heading]">
                <p class="advent-reveal flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium tracking-wide text-xmas-pine">
                  <AdventProjectLabel project={props.entry.project} spoiler={props.entry.spoiler} />
                  <Show when={isLatest}>
                    <span class="rounded-full border border-xmas-gold/45 bg-xmas-gold/12 px-2 py-px text-xs text-xmas-gold-soft">
                      Latest
                    </span>
                  </Show>
                </p>
                <h2
                  id={headingId}
                  ref={heading}
                  tabIndex={-1}
                  style={{ "--i": "1" }}
                  class="advent-reveal mt-1 leading-tight font-medium tracking-tight text-white outline-none"
                  classList={{ "text-2xl sm:text-4xl": isLatest, "text-2xl sm:text-3xl": !isLatest }}
                >
                  <span class="sr-only">Day {props.entry.day}: </span>
                  {props.entry.title}
                </h2>
              </div>
            </div>
          </div>

          <Show
            when={isLatest}
            fallback={
              <>
                <p class="mt-4 max-w-prose text-base leading-relaxed text-white/80">{props.entry.summary}</p>
                <AdventMedia entry={props.entry} />
              </>
            }
          >
            <Fold open={state() !== "open"}>
              <Present day={props.entry.day} controls={contentId} onOpen={open} />
            </Fold>
            <Fold open={state() === "open"} id={contentId}>
              <p style={{ "--i": "2" }} class="advent-reveal mt-4 max-w-prose text-base leading-relaxed text-white/80">
                {props.entry.summary}
              </p>
              {/* Embeds wait until the paper starts coming off. */}
              <Show when={!isWrapped()}>
                <div style={{ "--i": "3" }} class="advent-reveal">
                  <AdventMedia entry={props.entry} />
                </div>
              </Show>
            </Fold>
          </Show>
        </article>
      </Shadow>
    </li>
  );
}

/**
 * How the cards for days to come recede: tomorrow's is full size, and each one after it is narrower and fainter,
 * easing off into the background like a stack of presents still to open.
 */
function recede(step: number) {
  const ease = 1 - Math.pow(1 - step / UPCOMING_ADVENT_DAYS.length, 2);
  return {
    width: `${100 - ease * 22}%`,
    content: 1 - ease * 0.85,
    shadow: 0.6 - ease * 0.48,
  };
}

/** A day still to come: wrapped, with the date it opens. Tomorrow's card leads; later ones recede behind it. */
function UpcomingCard(props: { day: number; step: number; index: number }) {
  const isNext = props.step === 0;
  const isFinale = props.day === ADVENT_FINALE_DAY;
  const look = recede(props.step);

  return (
    <li
      id={getAdventEntryId(props.day)}
      {...{ [PAGE_SECTION_ATTRIBUTE]: props.day, [ADVENT_CLOSED_DOOR_ATTRIBUTE]: "" }}
      style={{ width: look.width }}
      class={`advent-upcoming mx-auto rounded-lg ${PAGE_ANCHOR_SCROLL_MARGIN}`}
      classList={{ "-mt-3 sm:-mt-5": !isNext }}
    >
      <Shadow
        warmupDelayMs={150 + props.index * 125}
        contentFadeInDelayMs={400}
        paddingOverride={isNext ? "p-4 sm:p-5" : "px-4 py-2.5 sm:px-5 sm:py-3"}
        shadowOpacity={() => look.shadow}
      >
        <div class="flex items-center gap-4 sm:gap-5" style={{ opacity: String(look.content) }}>
          <div class="relative shrink-0" classList={{ "size-14 sm:size-16": isNext, "size-8 sm:size-9": !isNext }}>
            <AdventPresentTile day={props.day} look={isFinale ? "finale" : isNext ? "next" : "later"} large={isNext} />
          </div>
          <Show
            when={isNext}
            fallback={
              <p class="min-w-0 text-sm text-white/85 sm:text-base">
                {isFinale ? "Christmas Day" : getAdventLongDate(props.day)}
              </p>
            }
          >
            <div class="min-w-0">
              <p class="text-sm font-medium tracking-wide text-xmas-gold/90">Up next · Day {props.day}</p>
              <p class="mt-1 text-lg leading-snug text-white/85 sm:text-xl">
                {isFinale ? "The last door opens on Christmas Day" : `Opens ${getAdventLongDate(props.day)}`}
              </p>
            </div>
          </Show>
        </div>
      </Shadow>
    </li>
  );
}

/** Every day so far as a card, oldest first, then tomorrow's. Christmas Day ends with a sleigh ride. */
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
      <ol class="flex list-none flex-col gap-6 p-0 sm:gap-8" aria-label="Days so far">
        <For each={ADVENT_DAYS}>{(entry, index) => <DayCard entry={entry} index={index()} gift={props.gift} />}</For>
        <For each={UPCOMING_ADVENT_DAYS}>
          {(day, step) => <UpcomingCard day={day} step={step()} index={ADVENT_DAYS.length + step()} />}
        </For>
      </ol>
      <AdventSleigh flying={flying()} onLanded={() => setFlying(false)} />
    </>
  );
}
