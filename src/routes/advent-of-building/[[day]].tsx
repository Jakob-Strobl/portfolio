import { A, useParams } from "@solidjs/router";
import { HttpStatusCode } from "@solidjs/start";
import { Show } from "solid-js";
import type { JSX } from "solid-js";

import AdventCalendar from "~/components/advent-calendar";
import AdventDayStrip from "~/components/advent-day-strip";
import { createLatestGift, type LatestGift } from "~/components/advent-gift";
import { createAdventLanding } from "~/components/advent-scroll";
import Seo from "~/components/seo";
import {
  ADVENT_DAY_COUNT,
  ADVENT_PATH,
  ADVENT_SERIES_CARD_PATH,
  ADVENT_YEAR,
  type AdventDay,
  findAdventDay,
  getAdventCardPath,
  getAdventDayPath,
  getAdventIsoDate,
  getYouTubeVideoId,
  LATEST_ADVENT_DAY,
} from "~/data/advent-of-building";
import { getCanonicalUrl, type JsonLdNode, PERSON_ID, SITE_URL } from "~/data/seo";
import CenteredLayout from "~/layouts/centered-layout";
import TimelineLayout from "~/layouts/timeline-layout";

const SERIES_DESCRIPTION = "A December series by Jakob Strobl on making games, tools, and this portfolio in public.";

/**
 * Describes a day's YouTube Short to search engines, so its permalink can show up in video results. Days without a
 * video yet have none.
 */
function getDayVideoStructuredData(day: AdventDay): JsonLdNode[] {
  const page = getCanonicalUrl(getAdventDayPath(day.day));
  return day.videos.flatMap((video) => {
    const videoId = video.platform === "youtube" ? getYouTubeVideoId(video.href) : undefined;
    if (videoId == null) return [];
    return [
      {
        "@type": "VideoObject",
        "@id": `${page}#video`,
        name: `Day ${day.day}: ${day.title}`,
        description: day.summary,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        uploadDate: getAdventIsoDate(day.day),
        embedUrl: `https://www.youtube.com/embed/${videoId}`,
        url: video.href,
        author: { "@id": PERSON_ID },
        isPartOf: { "@id": `${page}#webpage` },
      },
    ];
  });
}

function AdventPage(props: { gift: LatestGift; children: JSX.Element }) {
  return (
    <TimelineLayout
      header={{
        eyebrow: `December ${ADVENT_YEAR} · Day ${LATEST_ADVENT_DAY.day} of ${ADVENT_DAY_COUNT}`,
        title: "Advent of Building",
        subtitle: "In public",
        accent: "gold",
      }}
      contentGap="gap-0"
      nav={<AdventDayStrip gift={props.gift} />}
      content={<div class="text-white">{props.children}</div>}
    />
  );
}

/**
 * One route serves the calendar and every day permalink, so moving between days keeps the page (and any loaded
 * embeds) mounted and only scrolls to the requested entry.
 */
export default function AdventOfBuilding() {
  const params = useParams<{ day?: string }>();
  const daySegment = () => (params.day == null || params.day === "" ? undefined : params.day);
  const entry = () => findAdventDay(daySegment());
  const isUnavailable = () => daySegment() != null && entry() == null;

  const gift = createLatestGift(LATEST_ADVENT_DAY.day);
  // Following a link to the newest day opens its present once the page lands on it.
  createAdventLanding(
    () => entry()?.day,
    (day) => {
      if (day === LATEST_ADVENT_DAY.day) gift.open();
    },
  );

  return (
    <Show
      when={!isUnavailable()}
      fallback={
        <CenteredLayout>
          <div class="text-white">
            <HttpStatusCode code={404} />
            <Seo
              title="Day unavailable | Advent of Building"
              path={`${ADVENT_PATH}/${encodeURIComponent(daySegment() ?? "")}`}
              noindex
            />
            {/* In Advent's gold, as the calendar's own title is. */}
            <h1 data-accent="gold" class="page-header text-4xl leading-tight font-medium tracking-tight">
              This door isn’t open yet
            </h1>
            <p class="mt-3 text-lg text-white/80">
              <A
                href={ADVENT_PATH}
                class="font-medium text-xmas-gold-soft underline decoration-xmas-gold/50 underline-offset-4 transition-[text-decoration-color,text-shadow] duration-300 text-shadow-gold hover:decoration-xmas-gold hover:text-shadow-gold-bright"
              >
                See the calendar
              </A>
            </p>
          </div>
        </CenteredLayout>
      }
    >
      <Show
        when={entry()}
        fallback={
          <Seo
            title="Advent of Building | Jakob Strobl"
            description={SERIES_DESCRIPTION}
            path={ADVENT_PATH}
            pageType="CollectionPage"
            image={`${SITE_URL}${ADVENT_SERIES_CARD_PATH}`}
            imageAlt={`Advent of Building: the Shorts thumbnails of Days 1 to ${LATEST_ADVENT_DAY.day}`}
          />
        }
      >
        {(day) => (
          <Seo
            title={`Day ${day().day}: ${day().title} | Advent of Building`}
            description={day().summary}
            path={getAdventDayPath(day().day)}
            image={`${SITE_URL}${getAdventCardPath(day().day)}`}
            imageAlt={`Day ${day().day} of Advent of Building: ${day().title}`}
            structuredData={getDayVideoStructuredData(day())}
          />
        )}
      </Show>
      <AdventPage gift={gift}>
        <AdventCalendar gift={gift} />
      </AdventPage>
    </Show>
  );
}
