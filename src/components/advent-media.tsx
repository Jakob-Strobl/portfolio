import ArrowUpRight from "lucide-solid/icons/arrow-up-right";
import { createEffect, createSignal, For, on, onCleanup, onMount, Show } from "solid-js";
import type { Accessor } from "solid-js";

import {
  type AdventDay,
  type AdventVideoLink,
  getYouTubeVideoId,
  VIDEO_PLATFORM_LABELS,
} from "~/data/advent-of-building";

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
 * without X's script and count for search, and a link to the post itself, where its video plays too.
 */
function XPostCard(props: { video: AdventVideoLink }) {
  const handle = getXHandle(props.video.href);
  return (
    <figure class="m-0 w-full rounded-lg border border-white/10 bg-night-900/70 p-4 sm:p-5">
      <figcaption class="flex items-center gap-2 text-sm text-white/60">
        <svg aria-hidden="true" viewBox="0 0 24 24" class="size-4 fill-white/80">
          <path d={X_LOGO_PATH} />
        </svg>
        <span>
          <Show when={handle} fallback="Posted on X">
            {(name) => (
              <>
                <span class="font-medium text-white/80">@{name()}</span> on X
              </>
            )}
          </Show>
        </span>
      </figcaption>
      <Show when={props.video.text}>
        {(text) => (
          <blockquote
            cite={props.video.href}
            class="m-0 mt-3 text-base leading-relaxed whitespace-pre-line text-white/85"
          >
            {text()}
          </blockquote>
        )}
      </Show>
      <a
        href={props.video.href}
        target="_blank"
        rel="noopener noreferrer"
        class={`${SOURCE_LINK_CLASS} mt-3 border border-night-300/40 px-3 hover:border-night-200 hover:bg-white/8`}
      >
        {props.video.text ? "View the post on X" : sourceActionLabel(props.video)}
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </figure>
  );
}

function StillFrame(props: { still: NonNullable<AdventDay["still"]> }) {
  return (
    <figure class="m-0 mt-5 w-full max-w-[21rem]">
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
 * A day's videos: the YouTube Short plays inline, and its X post sits beside it (below it on narrow screens) as text
 * with a link, so both show at once without a second tall player.
 */
export default function AdventMedia(props: { entry: AdventDay }) {
  const youtube = () => props.entry.videos.filter((video) => video.platform === "youtube");
  const posts = () => props.entry.videos.filter((video) => video.platform === "x");

  return (
    <Show
      when={props.entry.videos.length > 0}
      fallback={<Show when={props.entry.still}>{(still) => <StillFrame still={still()} />}</Show>}
    >
      <div class="mt-5 grid items-start gap-4 md:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] md:gap-6">
        <For each={youtube()}>
          {(video) => (
            <div class="w-full max-w-[21rem]">
              <YouTubeEmbed video={video} title={props.entry.title} />
            </div>
          )}
        </For>
        <Show when={posts().length > 0}>
          <div class="flex max-w-[26rem] flex-col gap-4">
            <For each={posts()}>{(video) => <XPostCard video={video} />}</For>
          </div>
        </Show>
      </div>
    </Show>
  );
}
