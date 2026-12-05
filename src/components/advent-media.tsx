import ArrowUpRight from "lucide-solid/icons/arrow-up-right";
import { createEffect, createSignal, For, on, onCleanup, onMount, Show } from "solid-js";
import type { Accessor, JSX } from "solid-js";

import {
  type AdventDay,
  type AdventVideoLink,
  getYouTubeVideoId,
  VIDEO_PLATFORM_LABELS,
} from "~/data/advent-of-building";

import AdventBackgroundPrompt from "./advent-background-prompt";

type EmbedStatus = "idle" | "loading" | "ready" | "unavailable";

/** Start loading an embed when its frame is within this distance of the viewport. */
const EMBED_ROOT_MARGIN = "600px 0px";
const YOUTUBE_ORIGIN = "https://www.youtube-nocookie.com";
const YOUTUBE_TIMEOUT_MS = 15_000;

const SOURCE_LINK_CLASS =
  "inline-flex min-h-10 items-center gap-1.5 rounded-md text-sm font-medium text-night-200 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-night-300";

/** Becomes true once the element comes near the viewport, then stays true. */
function createNearViewport(element: Accessor<HTMLElement | undefined>) {
  const [isNear, setNear] = createSignal(false);

  onMount(() => {
    const target = element();
    // Without IntersectionObserver (old browsers, test DOMs) the source links remain the way in.
    if (target == null || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: EMBED_ROOT_MARGIN },
    );
    observer.observe(target);
    onCleanup(() => observer.disconnect());
  });

  return isNear;
}

const UNAVAILABLE_MESSAGES: Record<AdventVideoLink["platform"], string> = {
  youtube: "This Short can’t play here.",
  x: "This X post can’t be shown here.",
};

function sourceActionLabel(video: AdventVideoLink) {
  return video.platform === "youtube" ? "Watch on YouTube" : "View on X";
}

function EmbedPlaceholder(props: { video: AdventVideoLink; status: EmbedStatus }) {
  return (
    <div class="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-md border border-white/10 bg-night-900/85 p-4 text-center">
      <p class="text-sm text-white/70" classList={{ "motion-safe:animate-pulse": props.status === "loading" }}>
        {props.status === "unavailable"
          ? UNAVAILABLE_MESSAGES[props.video.platform]
          : `${VIDEO_PLATFORM_LABELS[props.video.platform]}`}
      </p>
      <a
        href={props.video.href}
        target="_blank"
        rel="noopener noreferrer"
        class={`${SOURCE_LINK_CLASS} border border-night-300/40 px-3 hover:border-night-200 hover:bg-white/8`}
      >
        {sourceActionLabel(props.video)}
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </div>
  );
}

function YouTubeEmbed(props: { video: AdventVideoLink; title: string }) {
  let frame: HTMLDivElement | undefined;
  const videoId = getYouTubeVideoId(props.video.href);
  const isNear = createNearViewport(() => frame);
  const [status, setStatus] = createSignal<EmbedStatus>(videoId == null ? "unavailable" : "idle");

  let player: HTMLIFrameElement | undefined;

  // Keyed on proximity only: the status changes below must not re-run (and cancel) the load.
  createEffect(
    on(isNear, (near) => {
      if (!near || videoId == null) return;
      setStatus("loading");

      // A blocked or removed video still fires the iframe's load event (on an error page), so readiness comes
      // from the player itself: it answers the IFrame API "listening" handshake, and reports onError.
      const onMessage = (event: MessageEvent) => {
        if (event.origin !== YOUTUBE_ORIGIN || event.source !== player?.contentWindow) return;
        let message: { event?: string } | undefined;
        try {
          message = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        } catch {
          return;
        }
        if (message?.event === "onError") setStatus("unavailable");
        else if (status() === "loading") setStatus("ready");
      };
      window.addEventListener("message", onMessage);

      const timeout = window.setTimeout(() => status() === "loading" && setStatus("unavailable"), YOUTUBE_TIMEOUT_MS);
      onCleanup(() => {
        window.removeEventListener("message", onMessage);
        window.clearTimeout(timeout);
      });
    }),
  );

  const startHandshake = () => {
    const post = (message: object) => player?.contentWindow?.postMessage(JSON.stringify(message), YOUTUBE_ORIGIN);
    post({ event: "listening", id: videoId, channel: "widget" });
    post({ event: "command", func: "addEventListener", args: ["onError"], id: videoId, channel: "widget" });
  };

  return (
    <div ref={frame} class="relative aspect-9/16 w-full overflow-hidden rounded-md bg-night-black/70">
      <Show when={videoId != null && status() !== "idle"}>
        <iframe
          class="absolute inset-0 h-full w-full"
          ref={player}
          src={`${YOUTUBE_ORIGIN}/embed/${videoId}?rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
          title={`${props.title} on YouTube Shorts`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerpolicy="strict-origin-when-cross-origin"
          allowfullscreen
          onLoad={startHandshake}
        />
      </Show>
      <Show when={status() !== "ready"}>
        <EmbedPlaceholder video={props.video} status={status()} />
      </Show>
    </div>
  );
}

const X_LOGO_PATH =
  "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z";

function getXHandle(href: string) {
  try {
    return new URL(href).pathname.split("/")[1] || undefined;
  } catch {
    return undefined;
  }
}

/**
 * An X post, drawn in the page's own style instead of X's embed: its words as real text on the page, so they read
 * without X's script and count for search, and a link to the post itself, where its video plays too. X's thread line
 * runs down from the avatar to the link; a post that opens a thread says so on the link.
 */
function XPostCard(props: { video: AdventVideoLink }) {
  const handle = getXHandle(props.video.href);
  return (
    // A darker panel than the card around it, with a gold ribbon of light along the top: it stands a little apart from
    // the summary without competing with the video beside it.
    <figure class="advent-post m-0 grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 rounded-lg border border-white/10 px-4 py-3.5 sm:px-5 sm:py-4">
      <figcaption class="col-span-2 grid grid-cols-subgrid items-center text-sm text-white/55">
        <span aria-hidden="true" class="flex size-6 items-center justify-center rounded-full bg-white/8">
          <svg viewBox="0 0 24 24" class="size-3 fill-white/85">
            <path d={X_LOGO_PATH} />
          </svg>
        </span>
        <span>
          <Show when={handle} fallback="Posted on X">
            {(name) => (
              <>
                <span class="font-medium text-white/75">@{name()}</span> on X
              </>
            )}
          </Show>
        </span>
      </figcaption>
      {/* A line from the avatar past the post's words to a dot beside the link on to X: the next post in a thread,
          or the post itself. */}
      <span aria-hidden="true" class="col-start-1 row-span-2 row-start-2 flex flex-col items-center pt-1.5 pb-3">
        <span class="advent-thread-line w-0.5 flex-1 rounded-t-full" />
        <span class="advent-thread-dot size-3 shrink-0 rounded-full border border-xmas-gold/75" />
      </span>
      <Show when={props.video.text}>
        {(text) => (
          <blockquote
            cite={props.video.href}
            class="col-start-2 m-0 mt-2.5 text-base leading-relaxed whitespace-pre-line text-white/85"
          >
            {text()}
          </blockquote>
        )}
      </Show>
      <a
        href={props.video.href}
        target="_blank"
        rel="noopener noreferrer"
        class="col-start-2 mt-3 inline-flex min-h-9 items-center gap-1.5 justify-self-start rounded-md border border-xmas-gold/35 px-3 text-sm font-medium text-xmas-gold-soft transition-colors hover:border-xmas-gold/70 hover:bg-xmas-gold/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xmas-gold"
      >
        {props.video.thread
          ? "Read the thread on X"
          : props.video.text
            ? "View the post on X"
            : sourceActionLabel(props.video)}
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </figure>
  );
}

/**
 * A day's older videos, such as clips from the owner's streams: a row of small players under its heading that scrolls
 * sideways, one clip at a time, when they don't all fit. Each player loads only as it comes near the viewport.
 */
function ClipCarousel(props: { clips: NonNullable<AdventDay["clips"]> }) {
  return (
    <section aria-label={props.clips.heading} class="max-w-prose">
      <h3 class="m-0 text-sm font-semibold text-white/70">{props.clips.heading}</h3>
      <ul class="m-0 mt-3 flex list-none snap-x snap-mandatory gap-3 overflow-x-auto p-0 pb-2">
        <For each={props.clips.videos}>
          {(clip) => (
            <li class="w-36 shrink-0 snap-start sm:w-40">
              <YouTubeEmbed video={{ platform: "youtube", href: clip.href }} title={clip.title} />
              <p class="m-0 mt-1.5 text-xs leading-snug text-white/60">{clip.title}</p>
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}

function StillFrame(props: { still: NonNullable<AdventDay["still"]> }) {
  return (
    <figure class="m-0 w-full">
      <img
        src={props.still.src}
        alt={props.still.alt}
        width="450"
        height="800"
        loading="lazy"
        decoding="async"
        class="aspect-9/16 w-full rounded-md border border-white/10 object-cover"
      />
      <figcaption class="mt-2 text-sm text-white/60">{props.still.caption}</figcaption>
    </figure>
  );
}

/**
 * A day's heading, words and media, laid out the same for every day. On wider screens the `header` (the day's door
 * and title) heads a column of words, the summary and the X post, while the video stands beside them from the top of
 * the card, so the text fills the video's height. On phones they stack as header, words, then a smaller video, so the
 * post's words come first.
 *
 * `showMedia` holds the video back for a present that hasn't been unwrapped yet; until it shows, the words' column
 * spans the card. `foldWords` wraps the words, so the newest day can fold them in where its present was.
 */
export default function AdventDayBody(props: {
  entry: AdventDay;
  header: () => JSX.Element;
  showMedia?: boolean;
  foldWords?: (words: JSX.Element) => JSX.Element;
}) {
  const youtube = () => props.entry.videos.find((video) => video.platform === "youtube");
  const posts = () => props.entry.videos.filter((video) => video.platform === "x");
  const hasMedia = () => youtube() != null || props.entry.still != null;
  const showsMedia = () => hasMedia() && props.showMedia !== false;

  // The space above the words, and between them, is their own, so it folds away with them.
  const words = (
    <div class="flex flex-col gap-5 pt-5 sm:gap-6 sm:pt-6">
      <div style={{ "--i": "2" }} class="advent-reveal">
        <p class="m-0 max-w-prose text-base leading-relaxed text-white/80">{props.entry.summary}</p>
        <AdventBackgroundPrompt day={props.entry.day} />
      </div>
      <Show when={posts().length > 0}>
        <div style={{ "--i": "4" }} class="advent-reveal flex max-w-prose flex-col gap-4 self-start">
          <For each={posts()}>{(video) => <XPostCard video={video} />}</For>
        </div>
      </Show>
      <Show when={props.entry.clips}>
        {(clips) => (
          <div style={{ "--i": "5" }} class="advent-reveal">
            <ClipCarousel clips={clips()} />
          </div>
        )}
      </Show>
    </div>
  );

  return (
    <div
      class="grid [grid-template-areas:'header'_'words'_'media']"
      classList={{
        // The video runs from the top of the card, beside the heading and the words under it.
        "md:grid-rows-[auto_1fr] md:gap-x-10 md:[grid-template-areas:'header_media'_'words_media']": showsMedia(),
        // With a post beside it, the video gets a full column; with only the summary, a narrower one.
        "md:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,17.5rem)]":
          showsMedia() && posts().length > 0,
        "md:grid-cols-[minmax(0,1fr)_minmax(0,13rem)]": showsMedia() && posts().length === 0,
      }}
    >
      {props.header()}
      <div class="min-w-0 [grid-area:words]">{props.foldWords ? props.foldWords(words) : words}</div>
      <Show when={showsMedia()}>
        <div
          style={{ "--i": "3" }}
          class="advent-reveal mx-auto mt-5 w-full max-w-[15rem] [grid-area:media] sm:mt-6 md:mx-0 md:mt-0 md:max-w-none"
        >
          <Show
            when={youtube()}
            fallback={<Show when={props.entry.still}>{(still) => <StillFrame still={still()} />}</Show>}
          >
            {(video) => <YouTubeEmbed video={video()} title={props.entry.title} />}
          </Show>
        </div>
      </Show>
    </div>
  );
}
