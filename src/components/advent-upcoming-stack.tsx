import ChevronDown from "lucide-solid/icons/chevron-down";
import { createSignal, For, onCleanup, onMount, Show } from "solid-js";

import AdventPresentTile, { restartAnimation } from "~/components/advent-present-tile";
import { ADVENT_CLOSED_DOOR_ATTRIBUTE, ADVENT_STACK_EXPAND_EVENT, getAdventEntryId } from "~/components/advent-scroll";
import { PAGE_ANCHOR_SCROLL_MARGIN, PAGE_SECTION_ATTRIBUTE } from "~/components/page-bar";
import { synchronizeShadowClientRects } from "~/components/shadow/actions";
import { CARD_CONTENT_DELAY_MS } from "~/components/shadow/entrance";
import Shadow from "~/components/shadow/shadow";
import { ADVENT_FINALE_DAY, getAdventLongDate, UPCOMING_ADVENT_DAYS } from "~/data/advent-of-building";

export const ADVENT_STACK_ID = "days-to-come";

/** How many of the days behind tomorrow's peek out while the stack is closed. */
const PEEKING_LAYERS = 4;

/** How long a "not yet" line stays after a visitor tries to open a present early. */
const NOT_YET_MS = 2_600;

/** Lines for a present tried too early, taken in turn so trying again gets a new one. */
const NOT_YET_LINES = [
  (when: string) => `Hold your reindeer! It opens on ${when}.`,
  (when: string) => `Yule have to wait until ${when}.`,
  () => "No peeking! It's still being wrapped.",
  (when: string) => `Still under wraps until ${when}.`,
];
let notYetTurn = 0;

function openingDate(day: number) {
  return day === ADVENT_FINALE_DAY ? "Christmas Day" : getAdventLongDate(day);
}

function notYetLine(day: number) {
  const when = day === ADVENT_FINALE_DAY ? "Christmas Day" : getAdventLongDate(day).split(",")[0];
  return NOT_YET_LINES[notYetTurn++ % NOT_YET_LINES.length](when);
}

/**
 * A present that can't be opened yet: trying gives it a hop and a wobble, it stays shut, and a playful line says
 * when to come back.
 */
function createNotYet(day: number) {
  const [line, setLine] = createSignal<string>();
  let timer: number | undefined;
  onCleanup(() => clearTimeout(timer));
  const tryOpen = (card: HTMLElement) => {
    const present = card.querySelector<HTMLElement>(".advent-tile-present");
    if (present != null) restartAnimation(present, "advent-nudge");
    setLine(notYetLine(day));
    window.clearTimeout(timer);
    timer = window.setTimeout(() => setLine(undefined), NOT_YET_MS);
  };
  return { line, tryOpen };
}

/** The date a present opens, swapped for a "not yet" line for a moment after someone tries to open it early. */
function OpeningLine(props: { date: string; line: string | undefined; class: string }) {
  return (
    <p aria-live="polite" class={`grid ${props.class}`}>
      <span
        aria-hidden={props.line ? "true" : undefined}
        class="col-start-1 row-start-1 transition-opacity duration-300"
        classList={{ "opacity-0": !!props.line }}
      >
        {props.date}
      </span>
      <span
        class="col-start-1 row-start-1 text-xmas-gold-soft transition-opacity duration-300"
        classList={{ "opacity-0": !props.line }}
      >
        {props.line}
      </span>
    </p>
  );
}

/**
 * How a day sits behind tomorrow's card: the further back, the less it peeks out and the narrower it is, like
 * notifications stacked under the newest. Fanned out, the rows trail off when more days are left than are shown.
 */
function layer(depth: number, trailsOff: boolean) {
  const peeks = depth <= PEEKING_LAYERS;
  const shown = UPCOMING_ADVENT_DAYS.length - 1;
  return {
    "--peek": peeks ? `${13 - depth * 2}px` : "0px",
    "--edge": peeks ? "1px" : "0px",
    "--layer-width": `${100 - Math.min(depth, PEEKING_LAYERS) * 4 - Math.min(depth, PEEKING_LAYERS) ** 2 * 0.5}%`,
    "--tint": String(0.56 - Math.min(depth, PEEKING_LAYERS) * 0.09),
    "--fade": String(trailsOff ? 1 - Math.pow(depth / (shown + 1), 1.6) : 1),
    "--depth": String(depth),
  };
}

/** A day further out, layered behind tomorrow's card. Fanned out, it shows the date it opens. */
function LayeredCard(props: {
  day: number;
  depth: number;
  trailsOff: boolean;
  expanded: () => boolean;
  onPick: () => void;
}) {
  const notYet = createNotYet(props.day);
  return (
    <li
      id={getAdventEntryId(props.day)}
      {...{ [ADVENT_CLOSED_DOOR_ATTRIBUTE]: "" }}
      style={layer(props.depth, props.trailsOff)}
      class={`advent-layer mx-auto ${PAGE_ANCHOR_SCROLL_MARGIN}`}
      onClick={(event) => (props.expanded() ? notYet.tryOpen(event.currentTarget) : props.onPick())}
    >
      <div class="advent-layer-content flex h-full items-center gap-3 px-4 sm:px-5">
        <div class="relative size-8 shrink-0 rounded-md">
          <AdventPresentTile day={props.day} look={props.day === ADVENT_FINALE_DAY ? "finale" : "later"} />
        </div>
        <span class="sr-only">{`Day ${props.day}, opens `}</span>
        <OpeningLine
          date={openingDate(props.day)}
          line={notYet.line()}
          class="min-w-0 truncate text-sm text-white/75"
        />
      </div>
    </li>
  );
}

/**
 * The days still to come, stacked like phone notifications under the newest day: tomorrow's card in front, the next
 * few layered behind it and peeking out below. The stack fans out to show their dates. None of them open yet.
 */
export default function AdventUpcomingStack(props: { warmupDelayMs: number }) {
  const [front, ...behind] = UPCOMING_ADVENT_DAYS;
  // Every day left after tomorrow, not just the ones the stack has room for.
  const daysAfterFront = front == null ? 0 : ADVENT_FINALE_DAY - front;
  const trailsOff = daysAfterFront > behind.length;
  const [expanded, setExpanded] = createSignal(false);
  const notYet = createNotYet(front ?? 0);
  let root: HTMLLIElement | undefined;
  let frontCard: HTMLLIElement | undefined;

  onMount(() => {
    // The day bar asks the stack to fan out when it points at one of the days tucked behind.
    const expand = () => setExpanded(true);
    root?.addEventListener(ADVENT_STACK_EXPAND_EVENT, expand);
    onCleanup(() => root?.removeEventListener(ADVENT_STACK_EXPAND_EVENT, expand));

    // The layers have no shadows of their own, so the page's shadows don't see the stack grow. Keep the shadows of
    // anything below in step with it, frame by frame, as it fans out and folds back.
    if (root == null || typeof ResizeObserver === "undefined") return;
    let frame: number | undefined;
    const observer = new ResizeObserver(() => {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        synchronizeShadowClientRects("snap");
      });
    });
    observer.observe(root);
    onCleanup(() => {
      observer.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
    });
  });

  const tryOpen = () => frontCard != null && notYet.tryOpen(frontCard);

  return (
    <Show when={front}>
      {(day) => (
        <li
          ref={root}
          id={ADVENT_STACK_ID}
          data-expanded={expanded() ? "" : undefined}
          // The layers settle in once tomorrow's card has grown into place.
          style={{ "--stack-delay": `${props.warmupDelayMs + 450}ms` }}
          class={`advent-stack ${PAGE_ANCHOR_SCROLL_MARGIN}`}
        >
          <ol aria-label="Days to come" class="flex list-none flex-col p-0">
            <li
              ref={frontCard}
              id={getAdventEntryId(day())}
              {...{ [PAGE_SECTION_ATTRIBUTE]: day(), [ADVENT_CLOSED_DOOR_ATTRIBUTE]: "" }}
              class={`advent-upcoming relative z-10 rounded-lg ${PAGE_ANCHOR_SCROLL_MARGIN}`}
            >
              <Shadow
                warmupDelayMs={props.warmupDelayMs}
                contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}
                paddingOverride="p-4 sm:p-5"
              >
                <div class="flex items-center gap-4 sm:gap-5">
                  <button
                    type="button"
                    aria-label={`Day ${day()} isn't ready yet. It opens ${openingDate(day())}.`}
                    onClick={tryOpen}
                    class="relative size-14 shrink-0 cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xmas-gold sm:size-16"
                  >
                    <AdventPresentTile day={day()} look={day() === ADVENT_FINALE_DAY ? "finale" : "next"} large />
                  </button>
                  <div class="min-w-0 flex-1 cursor-pointer" onClick={tryOpen}>
                    <p class="text-sm font-medium tracking-wide text-xmas-gold-soft">Up next · Day {day()}</p>
                    <OpeningLine
                      date={
                        day() === ADVENT_FINALE_DAY
                          ? "The last door opens on Christmas Day"
                          : `Opens ${getAdventLongDate(day())}`
                      }
                      line={notYet.line()}
                      class="mt-1 text-lg leading-snug text-white/85 sm:text-xl"
                    />
                  </div>
                  <Show when={daysAfterFront > 0}>
                    <button
                      type="button"
                      aria-expanded={expanded()}
                      aria-controls={ADVENT_STACK_ID}
                      aria-label={
                        expanded()
                          ? "Show fewer days to come"
                          : `Show ${daysAfterFront} more ${daysAfterFront === 1 ? "day" : "days"} to come`
                      }
                      onClick={() => setExpanded((open) => !open)}
                      class="flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-white/12 px-2.5 text-sm text-white/70 tabular-nums transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-xmas-gold"
                    >
                      <span aria-hidden="true">{expanded() ? "Fewer" : `+${daysAfterFront}`}</span>
                      <ChevronDown
                        size={16}
                        aria-hidden="true"
                        class="transition-transform duration-300"
                        classList={{ "rotate-180": expanded() }}
                      />
                    </button>
                  </Show>
                </div>
              </Shadow>
            </li>
            <For each={behind}>
              {(later, index) => (
                <LayeredCard
                  day={later}
                  depth={index() + 1}
                  trailsOff={trailsOff}
                  expanded={expanded}
                  onPick={() => setExpanded(true)}
                />
              )}
            </For>
          </ol>
        </li>
      )}
    </Show>
  );
}
