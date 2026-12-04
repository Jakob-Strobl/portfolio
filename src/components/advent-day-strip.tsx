import { A, useLocation } from "@solidjs/router";
import { For, Match, Show, Switch } from "solid-js";

import type { LatestGift } from "~/components/advent-gift";
import AdventPresentTile, {
  AdventOpenedLid,
  AdventOpenedStar,
  lidDelayStyle,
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

/** The week of December a day falls in, counting weeks from Sunday. */
function weekOf(day: number) {
  return (
    1 + CALENDAR_DAYS.filter((earlier) => earlier > 1 && earlier <= day && getAdventWeekday(earlier) === "Sun").length
  );
}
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
      {/* Where the bar has room for the whole month, the days spread out to fill it. */}
      <div ref={strip} class={`${PAGE_BAR_STRIP_CLASS} gap-[3px] xl:justify-between`}>
        <For each={CALENDAR_DAYS}>
          {(day) => {
            const key = String(day);
            const entry = ADVENT_DAYS.find((published) => published.day === day);
            const isActive = () => (active() === key ? "" : undefined);
            // Weeks start on Sunday; each new week is marked by its number, or on phones by a little extra room.
            const startsWeek = day > 1 && getAdventWeekday(day) === "Sun";
            const tileClass = `${TILE_CLASS} ${startsWeek ? "ml-2 sm:ml-0" : ""}`;

            return (
              <>
                <Show when={startsWeek}>
                  <span
                    aria-hidden="true"
                    style={pageBarItemStyle(day + 1)}
                    // "Wk" stacked over the number: a week's mark in barely more room than the gap it fills.
                    class="page-bar-item mx-1 hidden shrink-0 flex-col items-center leading-none font-semibold text-white/35 sm:flex"
                  >
                    <span class="text-[0.45rem] tracking-[0.12em] uppercase">Wk</span>
                    <span class="mt-0.5 text-[0.65rem] tabular-nums">{weekOf(day)}</span>
                  </span>
                </Show>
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
                      const isLatest = day === LATEST_ADVENT_DAY.day;
                      const isFresh = () => isLatest && props.gift.state() === "wrapped";
                      return (
                        <A
                          href={`${getAdventDayPath(day)}${location.search}`}
                          noScroll
                          // The URL already names this day, so the page won't move on its own: go back to its card.
                          onClick={() => {
                            if (location.pathname === getAdventDayPath(day)) scrollToAdventDay(day, "smooth", true);
                          }}
                          ref={(element) => tiles.set(key, element)}
                          style={{
                            ...pageBarItemStyle(day + 1),
                            ...lidDelayStyle(OPENING_START_MS + day * OPENING_STEP_MS),
                          }}
                          data-active={isActive()}
                          aria-label={
                            isFresh() ? `Day ${day}: a new present, ready to open` : `Day ${day}: ${published().title}`
                          }
                          class={`${tileClass} group`}
                          classList={{ "advent-tile-shake": isFresh() }}
                        >
                          {/* Today is gold foil with a bauble, like its door on the page; earlier days are pine paper
                            with a star. A ring of gold shows the day whose card is in view. */}
                          <span
                            class="absolute inset-0 flex items-center justify-center rounded-[inherit] border text-[0.8rem] leading-none font-semibold tabular-nums transition-[border-color,box-shadow] duration-200"
                            classList={{
                              // Until today's present is opened, its tile glows on and off.
                              "advent-tile-fresh": isFresh(),
                              "advent-gold-paper advent-tile-present border-xmas-gold-soft/80 text-night-900 group-data-active:shadow-gold-ring":
                                isLatest,
                              "advent-opened-paper border-xmas-pine/45 text-white/90 group-hover:border-xmas-pine group-data-active:border-xmas-gold group-data-active:shadow-gold-glow-sm":
                                !isLatest,
                            }}
                          >
                            {day}
                          </span>
                          <Show
                            when={isLatest}
                            fallback={
                              <>
                                <AdventOpenedStar class="-top-1 -right-1 size-2.5" />
                                <AdventOpenedLid day={day} />
                              </>
                            }
                          >
                            <span
                              aria-hidden="true"
                              class="absolute -top-1 -right-1 z-20 size-2 rounded-full bg-xmas-red shadow-light shadow-xmas-red"
                            />
                            <AdventOpenedLid day={day} glitter />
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
                      class={`${tileClass} advent-tile-shake cursor-pointer data-active:shadow-gold-glow-sm`}
                    >
                      <AdventPresentTile
                        day={day}
                        look={day === ADVENT_FINALE_DAY ? "finale" : day === NEXT_DAY ? "next" : "later"}
                      />
                    </button>
                  </Match>
                </Switch>
              </>
            );
          }}
        </For>
      </div>
    </nav>
  );
}
