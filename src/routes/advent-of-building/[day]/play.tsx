import { useParams } from "@solidjs/router";
import { clientOnly, HttpStatusCode } from "@solidjs/start";
import { Show } from "solid-js";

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

const SantaGame = clientOnly(() => import("~/components/santa-game"));

/**
 * A game day's game and nothing else, filling whatever frame it is opened in: a post's player card, or a tab of its
 * own. It always opens the day's own mission. Search engines are pointed at the day's page instead.
 */
export default function AdventPlay() {
  const params = useParams<{ day: string }>();
  const entry = () => {
    const day = findAdventDay(params.day);
    return day?.game == null ? undefined : { day, game: day.game };
  };

  return (
    // Over the page's own background and shadows: the game is all there is here.
    <div class="fixed inset-0 z-40 flex flex-col bg-night-black text-white">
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
              <div class="min-h-0 flex-1">
                <SantaGame mission={found().game.mission} compact />
              </div>
              <p class="shrink-0 pb-1.5 text-center text-[0.7rem] text-white/45">
                {/* Out of the frame it is embedded in, to the day's page. */}
                <a
                  href={getAdventDayPath(found().day.day)}
                  target="_top"
                  class="rounded-sm underline decoration-white/25 underline-offset-2 hover:text-white/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xmas-gold"
                >
                  Day {found().day.day} of Advent of Building
                </a>
              </p>
            </>
          );
        }}
      </Show>
    </div>
  );
}
