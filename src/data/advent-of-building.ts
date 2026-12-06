import type { SantaMissionId } from "~/games/santa/missions";

export const ADVENT_PATH = "/advent-of-building";
export const ADVENT_YEAR = 2026;
export const ADVENT_DAY_COUNT = 25;
export const TESSELLATION_DAY_PATH = `${ADVENT_PATH}/day-3`;

export type AdventVideoLink = {
  platform: "youtube" | "x";
  href: string;
  /**
   * An X post's own words, copied exactly. The page shows them as text, so they read without X's script and count
   * as the page's content for search. Never paste a post that names an unrevealed project.
   */
  text?: string;
  /** The post opens a thread: at least one more post follows it on X. */
  thread?: boolean;
};

/** An older video that gives a day context, such as a clip from the owner's streams. */
export type AdventClip = {
  /** A YouTube Short, written `https://youtube.com/shorts/<11-char id>` with no query string. */
  href: string;
  /** The video's own title, without its hashtags. */
  title: string;
  /** A few words for the clip's tab, short enough to share the video's width with the day's own tab. */
  label: string;
};

export type AdventStill = {
  src: string;
  alt: string;
  caption: string;
};

/** A day that is a game to play rather than a video to watch. */
export type AdventGame = {
  /**
   * The Santa mission this day opens, for good: its page, its game-only page and any post that links to them keep
   * opening this one, whichever missions ship later.
   */
  mission: SantaMissionId;
};

export type AdventDay = {
  day: number;
  title: string;
  /**
   * Leave unset until the project is revealed. Names stay out of the code (and so out of the public repo and the
   * shipped bundle) until then; add the name to each of its days on reveal and the calendar shows it retroactively.
   */
  project?: string;
  /**
   * Stand-in text shown blurred, like a spoiler, until the project is revealed. Give every day of the same project
   * the same text so visitors can tell projects apart without learning their names. Never use the real name.
   */
  spoiler: string;
  summary: string;
  /** Published video posts. Add them here as soon as they are live; the timeline embeds them inline. */
  videos: readonly AdventVideoLink[];
  /** Shown in the media slot while a published day has no video yet. */
  still?: AdventStill;
  /** A game played on the page, in the media slot. Its day can go up before its posts: the game is the day. */
  game?: AdventGame;
  /** Older videos for context, stacked behind the day's Short as tabs; `heading` names the set. */
  clips?: { heading: string; videos: readonly AdventClip[] };
};

export const ADVENT_DAYS: readonly AdventDay[] = [
  {
    day: 1,
    title: "Voxel terrain study: blocky to natural",
    spoiler: "Nice try",
    summary: "A look at how I shape voxel terrain so it feels like a landscape you could walk through.",
    videos: [
      { platform: "youtube", href: "https://youtube.com/shorts/XRalmRAS1DM" },
      {
        platform: "x",
        href: "https://x.com/jstroblll/status/2127973156782493938",
        text: "Day 1/25: a terrain/voxel study\n\nI got curious: can voxel terrain look natural, mesh deterministically, and still run fast enough for an open world?\n\nHere's where I've landed after a lot of iteration, in my own engine. Happy with the progress so far. Does it read as natural?",
        thread: true,
      },
    ],
  },
  {
    day: 2,
    title: "Can AI command through the fog of war?",
    spoiler: "Wait for it",
    summary: "A replay from one agent’s point of view, with only the information it had when it made its decision.",
    videos: [
      { platform: "youtube", href: "https://youtube.com/shorts/Pz0mMMAXMWs" },
      {
        platform: "x",
        href: "https://x.com/jstroblll/status/2128365741925933514",
        text: "Day 2/25: an AI in command of a battlefield, with incomplete info.\n\nI wanted an interesting eval: a war room where models make their own strategic decisions. Intel goes stale, so they have to scout enemy positions and movement before they attack or defend.\n\nEvals coming soon.",
        thread: true,
      },
    ],
  },
  {
    day: 3,
    title: "Living glass: a procedural background",
    project: "Portfolio site",
    spoiler: "No peeking",
    summary:
      "The moving stained-glass background on this page is Tessellation. As points drift and new edges form, neighboring triangles can share a corner and still catch different colors.",
    videos: [
      { platform: "youtube", href: "https://youtube.com/shorts/VEjjNIru1KQ" },
      {
        platform: "x",
        href: "https://x.com/jstroblll/status/2128718991367835697",
        text: "Day 3/25: Living Glass.\n\nI like custom-rendered visuals, so my portfolio's backgrounds are where random ideas end up.\n\nThis one is procedural: every anchor has its own hue, glow and relief, and every visit grows a new pattern. Reminds me of stained glass.\n\nLink below.",
        thread: true,
      },
    ],
  },
  {
    day: 4,
    title: "The Egg: my webcam face on a 3D egg",
    project: "3D Webcam Sandbox",
    spoiler: "Don't crack it",
    summary:
      "My webcam face rides a 3D egg in Godot, following my head in real time, and the Egg bluescreens when I leave the frame.",
    videos: [
      { platform: "youtube", href: "https://youtube.com/shorts/Xot8SasvPHU" },
      {
        platform: "x",
        href: "https://x.com/jstroblll/status/2129297994067661005",
        text: "Day 4/25: The Egg.\n\nIn 2023, a Rocket League announcement put Rizzo and Sizz's real faces on eggs in the stands. I wanted to see if I could build a real-time working version of it.\n\nMy 3D modeling / blender skills suck, so my face is rigged in a 3D egg for now. \nLink below.",
        thread: true,
      },
    ],
    clips: {
      heading: "Back in the day: Halo clips from my streams",
      videos: [
        { href: "https://youtube.com/shorts/F2o_b8H9_JQ", title: "Grunt Spin Roulette", label: "Grunt spin" },
        {
          href: "https://youtube.com/shorts/g_cuNoy8P7Y",
          title: "A Classic Halo CE Coop Experience",
          label: "Halo co-op",
        },
      ],
    },
  },
  {
    day: 5,
    title: "Reindeer Roundup: a tiny Santa game",
    project: "Santa's Mission",
    spoiler: "Ho ho hold on",
    summary:
      "A tiny handheld-style game you can play right here: Santa herds reindeer through the stable gate, yard after yard, with a bell that hurries them along and scatters them a little, carrots to tempt them, and cookies he should really leave alone.",
    videos: [],
    game: { mission: "reindeer-roundup" },
  },
];

export const LATEST_ADVENT_DAY = ADVENT_DAYS.reduce((latest, day) => (day.day > latest.day ? day : latest));

/** Tomorrow and the days that can fan out behind it in the stack of days to come. */
const UPCOMING_PREVIEW_COUNT = 7;

/** Tomorrow and the few days after it, stacked at the end of the page. */
export const UPCOMING_ADVENT_DAYS = Array.from(
  { length: Math.max(0, Math.min(UPCOMING_PREVIEW_COUNT, ADVENT_DAY_COUNT - LATEST_ADVENT_DAY.day)) },
  (_, index) => LATEST_ADVENT_DAY.day + 1 + index,
);

export const VIDEO_PLATFORM_LABELS: Record<AdventVideoLink["platform"], string> = {
  youtube: "YouTube Shorts",
  x: "X",
};

/**
 * Days that open a day after their number, while the series runs a day behind. The owner slept in with a cold on
 * Day 4 (posted December 5) and moved Day 5 to Sunday, December 6; the series catches up in week 2, when `until`
 * opens on its own date, the same day as the one before it. Move `until` to wherever the catching up happens.
 */
export const ADVENT_LATE_DAYS = { from: 5, until: 12 } as const;

/** When a day opens, at midnight UTC. */
function getAdventDate(day: number) {
  const late = day >= ADVENT_LATE_DAYS.from && day < ADVENT_LATE_DAYS.until ? 1 : 0;
  return new Date(Date.UTC(ADVENT_YEAR, 11, day + late));
}

const WEEKDAY_FORMAT = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });

/**
 * Short weekday of December `day`, e.g. "Fri", for the day bar, which stays in calendar order even while days open
 * late. Computed in UTC so server and client agree.
 */
export function getAdventWeekday(day: number) {
  return WEEKDAY_FORMAT.format(new Date(Date.UTC(ADVENT_YEAR, 11, day)));
}

const LONG_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

/** The date a day opens, written out, e.g. "Friday, December 4". */
export function getAdventLongDate(day: number) {
  return LONG_DATE_FORMAT.format(getAdventDate(day));
}

/** The date a day opens as YYYY-MM-DD, for structured data. */
export function getAdventIsoDate(day: number) {
  return getAdventDate(day).toISOString().slice(0, 10);
}

/** Christmas Day, the last door. */
export const ADVENT_FINALE_DAY = ADVENT_DAY_COUNT;

export function getAdventDayPath(day: number) {
  return `${ADVENT_PATH}/day-${day}`;
}

/** A game day's game on a page of its own, with nothing around it: what a post's player card frames. */
export function getAdventPlayPath(day: number) {
  return `${getAdventDayPath(day)}/play`;
}

export function isAdventPlayPath(pathname: string) {
  return /^\/advent-of-building\/day-\d{1,2}\/play\/?$/.test(pathname);
}

/**
 * The frame a player card gives the game-only page, in CSS pixels: room for the screen at three times its size
 * (480 by 432) with its buttons and the link back to the day underneath.
 */
export const ADVENT_PLAYER_SIZE = { width: 480, height: 540 } as const;

/**
 * The link preview card (1200x630) of a day's page: its Shorts thumbnail beside its title. Every published day has
 * one; make it with the devlog-video skill's `site_card.py` (see the `advent-day` skill).
 */
export function getAdventCardPath(day: number) {
  return `/images/advent/cards/day-${day}.png`;
}

/** The series page's card: every published day's Shorts thumbnail under the series name. Remade with each new day. */
export const ADVENT_SERIES_CARD_PATH = "/images/advent/cards/series.png";

/** Matches a `day-N` route segment to a published day. */
export function findAdventDay(segment: string | undefined) {
  if (segment == null) return;
  const match = /^day-(\d{1,2})$/.exec(segment);
  if (match == null) return;
  return ADVENT_DAYS.find(({ day }) => day === Number(match[1]));
}

export function getYouTubeVideoId(href: string) {
  try {
    const url = new URL(href);
    if (url.hostname === "youtu.be") return url.pathname.slice(1) || undefined;
    const match = /^\/(?:shorts|embed)\/([\w-]{11})/.exec(url.pathname);
    return match?.[1] ?? url.searchParams.get("v") ?? undefined;
  } catch {
    return;
  }
}

export function getXPostId(href: string) {
  try {
    return /\/status\/(\d+)/.exec(new URL(href).pathname)?.[1];
  } catch {
    return;
  }
}

export function isTessellationDayPath(pathname: string) {
  return pathname.replace(/\/$/, "") === TESSELLATION_DAY_PATH;
}

export function getAdventCaptureMode(pathname: string, search: string) {
  if (!import.meta.env.DEV || import.meta.env.VITE_PORTFOLIO_CAPTURE !== "1") return;

  const capture = new URLSearchParams(search).get("capture");
  if (capture === "day-3" && (pathname === "/" || isTessellationDayPath(pathname))) return "day-3";
  if (capture === "effect" && isTessellationDayPath(pathname)) return "effect";
}
