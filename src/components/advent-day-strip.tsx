import { A, useLocation } from "@solidjs/router";
import { For, Match, Show, Switch } from "solid-js";

import type { LatestGift } from "~/components/advent-gift";
import AdventPresentTile, {
  AdventOpenedLid,
  AdventOpenedStar,
  restartAnimation,
} from "~/components/advent-present-tile";
import { scrollToAdventDay } from "~/components/advent-scroll";
import { createActiveCentering, createScrollSpy, PAGE_BAR_STRIP_CLASS, pageBarItemStyle } from "~/components/page-bar";
import {
  ADVENT_DAY_COUNT,
  ADVENT_DAYS,
  ADVENT_FINALE_DAY,
  getAdventDayPath,
  getAdventLongDate,
  getAdventWeekday,
  LATEST_ADVENT_DAY,
  UPCOMING_ADVENT_DAYS,
} from "~/data/advent-of-building";

const CALENDAR_DAYS = Array.from({ length: ADVENT_DAY_COUNT }, (_, index) => index + 1);
const NEXT_DAY = LATEST_ADVENT_DAY.day + 1;

/** Opened days lift their wrapping in order once the bar has come in, a quick cascade along the month. */
const OPENING_START_MS = 380;
const OPENING_STEP_MS = 45;

const TILE_CLASS =
  "page-bar-item relative block size-8 shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-xmas-gold";

/**
 * All 25 days of December for the page bar. Opened days are unwrapped and link to their permalink; the newest is
 * still wrapped until the visitor opens it; days to come are presents waiting under the tree.
 */
export default function AdventDayStrip(props: { gift: LatestGift }) {
  const location = useLocation();
  const active = createScrollSpy();
  const tiles = new Map<string, HTMLElement>();
  let strip: HTMLDivElement | undefined;
  createActiveCentering(() => strip, tiles, active);

  return (
    <nav aria-label="December days" class="min-w-0 flex-1">
      <div ref={strip} class={`${PAGE_BAR_STRIP_CLASS} gap-[3px]`}>
        <For each={CALENDAR_DAYS}>
          {(day) => {
            const key = String(day);
            const entry = ADVENT_DAYS.find((published) => published.day === day);
            const isActive = () => (active() === key ? "" : undefined);
            // Weeks start on Sunday; a little extra room marks each new week.
            const startsWeek = day > 1 && getAdventWeekday(day) === "Sun";
            const tileClass = `${TILE_CLASS} ${startsWeek ? "ml-2" : ""}`;

            return (
              <Switch
                fallback={
                  <span
                    ref={(element) => tiles.set(key, element)}
                    role="img"
                    aria-label={`Day ${day}, opens ${getAdventLongDate(day)}`}
                    title={`Opens ${getAdventLongDate(day)}`}
                    style={pageBarItemStyle(day + 1)}
                    // A bigger shake than on hover: it can't be opened yet.
                    onClick={(event) =>
                      restartAnimation(event.currentTarget.firstElementChild as HTMLElement, "advent-tile-rattle")
                    }
                    class={`${tileClass} advent-tile-shake`}
                  >
                    <AdventPresentTile day={day} look={day === ADVENT_FINALE_DAY ? "finale" : "later"} />
                  </span>
                }
              >
                <Match when={entry}>
                  {(published) => {
                    const isFresh = () => day === LATEST_ADVENT_DAY.day && props.gift.state() === "wrapped";
                    return (
                      <A
                        href={`${getAdventDayPath(day)}${location.search}`}
                        noScroll
                        ref={(element) => tiles.set(key, element)}
                        style={pageBarItemStyle(day + 1)}
                        data-active={isActive()}
                        aria-label={
                          isFresh() ? `Day ${day}: a new present, ready to open` : `Day ${day}: ${published().title}`
                        }
                        class={`${tileClass} group`}
                        classList={{ "advent-tile-shake": isFresh() }}
                      >
                        <Show
                          when={!isFresh()}
                          fallback={
                            <AdventPresentTile day={day} look={day === ADVENT_FINALE_DAY ? "finale" : "fresh"} />
                          }
                        >
                          {/* Unwrapped: pine paper, gold while its card is in view. Its wrapping lifts off on load. */}
                          <span class="advent-opened-paper absolute inset-0 flex items-center justify-center rounded-[inherit] border border-xmas-pine/45 text-[0.8rem] leading-none font-semibold text-white/90 tabular-nums transition-colors duration-200 group-hover:border-xmas-pine group-data-active:border-xmas-gold group-data-active:bg-xmas-gold group-data-active:bg-none group-data-active:text-night-900">
                            {day}
                          </span>
                          <Show when={day !== LATEST_ADVENT_DAY.day}>
                            <AdventOpenedStar class="-top-1 -right-1 size-2.5" />
                          </Show>
                          <AdventOpenedLid day={day} delayMs={OPENING_START_MS + day * OPENING_STEP_MS} />
                        </Show>
                        <Show when={day === LATEST_ADVENT_DAY.day}>
                          <span
                            aria-hidden="true"
                            class="absolute -top-1 -right-1 size-2 rounded-full bg-xmas-red shadow-[0_0_6px_var(--color-xmas-red)]"
                          />
                        </Show>
                      </A>
                    );
                  }}
                </Match>
                <Match when={UPCOMING_ADVENT_DAYS.includes(day)}>
                  <button
                    type="button"
                    ref={(element) => tiles.set(key, element)}
                    style={pageBarItemStyle(day + 1)}
                    data-active={isActive()}
                    aria-label={`Day ${day}, opens ${getAdventLongDate(day)}`}
                    onClick={() => scrollToAdventDay(day)}
                    class={`${tileClass} advent-tile-shake cursor-pointer data-active:shadow-[0_0_0.6rem_rgb(243_210_126/0.55)]`}
                  >
                    <AdventPresentTile
                      day={day}
                      look={day === ADVENT_FINALE_DAY ? "finale" : day === NEXT_DAY ? "next" : "later"}
                    />
                  </button>
                </Match>
              </Switch>
            );
          }}
        </For>
      </div>
    </nav>
  );
}
