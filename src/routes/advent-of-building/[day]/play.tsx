import { useParams } from "@solidjs/router";
import { clientOnly, HttpStatusCode } from "@solidjs/start";
import Sparkles from "lucide-solid/icons/sparkles";
import { For, onMount, Show } from "solid-js";

import Seo from "~/components/seo";
import {
  ADVENT_PLAYER_SIZE,
  findAdventDay,
  getAdventCardPath,
  getAdventDayPath,
  getAdventPlayPath,
} from "~/data/advent-of-building";
import { SITE_URL } from "~/data/seo";
import { findSantaMission } from "~/games/santa/missions";
import { loadPlayBackdrop, playBackdrop, setPlayBackdrop } from "~/providers/play-backdrop";

const SantaGame = clientOnly(() => import("~/components/santa-game"));

/** The lights on the wire under the bar, in the calendar's colours: where along it each hangs, and which way it tilts. */
const GARLAND_COLORS = [
  "var(--color-xmas-red)",
  "var(--color-xmas-gold)",
  "var(--color-xmas-pine)",
  "var(--color-night-300)",
  "var(--color-xmas-gold-soft)",
];
const GARLAND = Array.from({ length: 11 }, (_, index) => ({
  at: `${4 + index * 9.2}%`,
  tilt: `${(index % 2 === 0 ? -1 : 1) * (14 + ((index * 7) % 12))}deg`,
  light: GARLAND_COLORS[index % GARLAND_COLORS.length],
}));

/**
 * A game day's game and little else, filling whatever frame it is opened in: a post's player card, or a tab of its
 * own. It always opens the day's own mission. Over the game is a bar in the calendar's own dress: the day's tile and
 * the way back to its page on one side, and on the other the way to the site and the switch for the site's moving
 * background, which shows behind the game. A string of lights hangs under it. In a window too short for all that, the
 * bar goes under the game and the lights are put away. Search engines are pointed at the day's page instead.
 */
export default function AdventPlay() {
  const params = useParams<{ day: string }>();
  const entry = () => {
    const day = findAdventDay(params.day);
    return day?.game == null ? undefined : { day, game: day.game };
  };
  onMount(loadPlayBackdrop);
  const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xmas-gold";

  return (
    // Over the rest of the page. With the background on, it shows through a dark veil; off, the page is plain night.
    <div
      class="fixed inset-0 z-40 flex flex-col text-white"
      classList={{ "bg-night-black": !playBackdrop(), "bg-night-black/45": playBackdrop() }}
      data-backdrop={playBackdrop() ? "on" : "off"}
    >
      <Show
        when={entry()}
        fallback={
          <div class="m-auto p-6 text-center">
            <HttpStatusCode code={404} />
            <Seo title="No game here | Advent of Building" path={`/advent-of-building/${params.day}/play`} noindex />
            <h1 data-accent="gold" class="page-header text-2xl font-medium tracking-tight">
              There’s no game behind this door
            </h1>
            <p class="mt-3 text-white/80">
              <a
                href="/advent-of-building"
                target="_top"
                class="font-medium text-xmas-gold-soft underline decoration-xmas-gold/50 underline-offset-4"
              >
                See the calendar
              </a>
            </p>
          </div>
        }
      >
        {(found) => {
          const mission = () => findSantaMission(found().game.mission);
          return (
            <>
              <Seo
                title={`Play ${mission()?.title ?? found().day.title} | Advent of Building`}
                description={found().day.summary}
                // The day's page is the one to index and to share; this is its game in a frame.
                path={getAdventDayPath(found().day.day)}
                image={`${SITE_URL}${getAdventCardPath(found().day.day)}`}
                imageAlt={`Day ${found().day.day} of Advent of Building: ${found().day.title}`}
                player={{ path: getAdventPlayPath(found().day.day), ...ADVENT_PLAYER_SIZE }}
              />
              <h1 class="sr-only">{mission()?.title ?? found().day.title}</h1>
              {/* In a window too short for a bar above the game, a phone held sideways, it goes underneath. */}
              <header class="flex shrink-0 flex-col [@media(max-height:480px)]:order-last">
                <div class="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-3 pt-2 pb-1 [@media(max-height:480px)]:py-0.5">
                  {/* Out of the frame it is embedded in: to the day's page, and to the site. */}
                  <a
                    href={getAdventDayPath(found().day.day)}
                    target="_top"
                    aria-label={`Day ${found().day.day} of Advent of Building`}
                    class={`group flex min-w-0 items-center gap-2 rounded-md ${focus}`}
                  >
                    {/* The day's tile, as the calendar's bar has it for the day that is open. */}
                    <span
                      class={`flex size-6 shrink-0 items-center justify-center rounded-md bg-linear-to-b from-xmas-gold-highlight to-xmas-gold-shade text-xs leading-none font-bold text-night-900 shadow-light-sm transition-shadow duration-200 group-hover:shadow-light-lg [@media(max-height:480px)]:size-5`}
                    >
                      {found().day.day}
                    </span>
                    <span class="truncate text-sm font-medium text-white/80 transition-colors duration-200 group-hover:text-white">
                      Advent of Building
                    </span>
                  </a>
                  <div class="flex shrink-0 items-center gap-2.5">
                    <button
                      type="button"
                      aria-label={`Background ${playBackdrop() ? "on" : "off"}`}
                      aria-pressed={playBackdrop()}
                      title={playBackdrop() ? "Moving background: on" : "Moving background: off"}
                      class={`flex size-6 cursor-pointer items-center justify-center rounded-md transition-colors duration-200 hover:bg-white/8 ${focus}`}
                      classList={{
                        "text-xmas-gold drop-shadow-light": playBackdrop(),
                        "text-white/40 hover:text-white/80": !playBackdrop(),
                      }}
                      onClick={() => setPlayBackdrop(!playBackdrop())}
                    >
                      <Sparkles size={15} aria-hidden="true" />
                    </button>
                    <a
                      href="/"
                      target="_top"
                      class={`rounded-sm text-sm font-semibold tracking-wide text-xmas-gold-soft/90 transition-[color,text-shadow] duration-200 hover:text-xmas-gold-soft hover:text-shadow-gold ${focus}`}
                    >
                      jstrobl.dev
                    </a>
                  </div>
                </div>
                <div
                  aria-hidden="true"
                  class="advent-garland mx-auto w-[calc(100%-1.5rem)] max-w-3xl [@media(max-height:480px)]:hidden"
                >
                  <For each={GARLAND}>
                    {(bulb, index) => (
                      <span
                        class="advent-light"
                        style={{ "--at": bulb.at, "--tilt": bulb.tilt, "--light": bulb.light, "--n": String(index()) }}
                      />
                    )}
                  </For>
                </div>
              </header>
              <div class="min-h-0 flex-1">
                <SantaGame mission={found().game.mission} compact />
              </div>
            </>
          );
        }}
      </Show>
    </div>
  );
}
