import ArrowUpRight from "lucide-solid/icons/arrow-up-right";
import { createEffect, createSignal, For, Match, on, onCleanup, onMount, Show, Switch } from "solid-js";
import type { Accessor, JSX } from "solid-js";

import {
  type AdventDay,
  type AdventVideoLink,
  getXPostId,
  getYouTubeVideoId,
  VIDEO_PLATFORM_LABELS,
} from "~/data/advent-of-building";

type EmbedStatus = "idle" | "loading" | "ready" | "unavailable";

/** Start loading an embed when its frame is within this distance of the viewport. */
const EMBED_ROOT_MARGIN = "600px 0px";
const YOUTUBE_ORIGIN = "https://www.youtube-nocookie.com";
const YOUTUBE_TIMEOUT_MS = 15_000;
const X_TIMEOUT_MS = 12_000;
const X_WIDGETS_SRC = "https://platform.twitter.com/widgets.js";

const SOURCE_LINK_CLASS =
  "inline-flex min-h-10 items-center gap-1.5 rounded-md text-sm font-medium text-night-200 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-night-300";

type XWidgets = {
  ready(callback: (twttr: XWidgets) => void): void;
  widgets: {
    createTweet(id: string, target: HTMLElement, options?: Record<string, unknown>): Promise<HTMLElement | undefined>;
  };
};

declare global {
  interface Window {
    twttr?: XWidgets;
  }
}

let xWidgetsPromise: Promise<XWidgets> | undefined;

function loadXWidgets(): Promise<XWidgets> {
  if (window.twttr?.widgets != null) return Promise.resolve(window.twttr);

  xWidgetsPromise ??= new Promise<XWidgets>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = X_WIDGETS_SRC;
    script.async = true;
    script.charset = "utf-8";
    script.onload = () => {
      if (window.twttr == null) return reject(new Error("X widgets did not initialize"));
      window.twttr.ready(resolve);
    };
    script.onerror = () => {
      // Allow a later embed to retry, for example after a flaky connection recovers.
      xWidgetsPromise = undefined;
      script.remove();
      reject(new Error("X widgets failed to load"));
    };
    document.head.append(script);
  });

  return xWidgetsPromise;
}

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

function XEmbed(props: { video: AdventVideoLink }) {
  let frame: HTMLDivElement | undefined;
  let target: HTMLDivElement | undefined;
  const postId = getXPostId(props.video.href);
  const isNear = createNearViewport(() => frame);
  const [status, setStatus] = createSignal<EmbedStatus>(postId == null ? "unavailable" : "idle");

  // Keyed on proximity only: the status changes below must not re-run (and cancel) the load.
  createEffect(
    on(isNear, (near) => {
      if (!near || postId == null || target == null) return;
      setStatus("loading");

      let disposed = false;
      const timeout = window.setTimeout(() => !disposed && setStatus("unavailable"), X_TIMEOUT_MS);
      onCleanup(() => {
        disposed = true;
        window.clearTimeout(timeout);
      });

      loadXWidgets()
        .then((twttr) =>
          twttr.widgets.createTweet(postId, target!, {
            theme: "dark",
            dnt: true,
            conversation: "none",
            align: "center",
          }),
        )
        .then((element) => {
          if (disposed) return;
          window.clearTimeout(timeout);
          setStatus(element == null ? "unavailable" : "ready");
        })
        .catch((error) => {
          console.error(error);
          if (!disposed) setStatus("unavailable");
        });
    }),
  );

  return (
    // The reserved height matches the YouTube frame beside it so the entry keeps its shape while the post loads.
    <div ref={frame} class="relative w-full" classList={{ "min-h-[min(40rem,_80vh)]": status() !== "ready" }}>
      <div
        ref={target}
        class="[&_.twitter-tweet]:my-0! [&_.twitter-tweet]:mx-auto!"
        classList={{ invisible: status() === "unavailable" }}
      />
      <Show when={status() !== "ready"}>
        <EmbedPlaceholder video={props.video} status={status()} />
      </Show>
    </div>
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

export default function AdventMedia(props: { entry: AdventDay }) {
  const [selected, setSelected] = createSignal(0);
  const videos = () => props.entry.videos;
  const hasSwitcher = () => videos().length > 1;

  const videoFrame = (video: AdventVideoLink): JSX.Element => (
    <Switch>
      <Match when={video.platform === "youtube"}>
        <YouTubeEmbed video={video} title={props.entry.title} />
      </Match>
      <Match when={video.platform === "x"}>
        <XEmbed video={video} />
      </Match>
    </Switch>
  );

  return (
    <Show
      when={videos().length > 0}
      fallback={<Show when={props.entry.still}>{(still) => <StillFrame still={still()} />}</Show>}
    >
      <div class="mt-5">
        {/* Below lg the column is too narrow for two vertical videos, so show one source at a time. */}
        <Show when={hasSwitcher()}>
          <div
            role="group"
            aria-label="Video source"
            class="mb-3 inline-flex rounded-md border border-white/12 bg-night-900/70 p-0.5 lg:hidden"
          >
            <For each={videos()}>
              {(video, index) => (
                <button
                  type="button"
                  aria-pressed={selected() === index()}
                  onClick={() => setSelected(index())}
                  class="min-h-9 cursor-pointer rounded px-3 text-sm font-medium text-white/65 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-xmas-gold aria-pressed:bg-xmas-pine-deep aria-pressed:text-white"
                >
                  {VIDEO_PLATFORM_LABELS[video.platform]}
                </button>
              )}
            </For>
          </div>
        </Show>

        <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,21rem)_minmax(0,26rem)] lg:gap-6">
          <For each={videos()}>
            {(video, index) => (
              <div
                class="w-full max-w-[21rem]"
                classList={{
                  hidden: hasSwitcher() && selected() !== index(),
                  "lg:block": hasSwitcher(),
                  // X posts are at least 250px wide: on phones, let them use the card's padding.
                  "max-w-[26rem]! -mx-3 w-[calc(100%+1.5rem)]! sm:mx-0 sm:w-full!": video.platform === "x",
                }}
              >
                {videoFrame(video)}
              </div>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}
