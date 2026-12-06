import { MetaProvider, Title } from "@solidjs/meta";
import { type RouteSectionProps, useLocation } from "@solidjs/router";
import { createEffect, createMemo, createSignal, on, onCleanup, Show, Suspense } from "solid-js";

import type { BackgroundConfig } from "~/backgrounds/types";
import { getAdventCaptureMode, isAdventPlayPath, isTessellationDayPath } from "~/data/advent-of-building";
import { BackgroundProvider, useBackground } from "~/providers/background";
import { playBackdrop } from "~/providers/play-backdrop";
import { PostHogProvider } from "~/providers/posthog";

import IsomorphicBackground, { BACKGROUND_CROSSFADE_MS, type BackgroundLayer } from "../components/background";
import { prefersReducedMotion } from "../components/page-bar";
import Umbra from "../components/shadow/umbra";

const TESSELLATION_PREVIEW = { kind: "tessellation", seed: 62 } as const;
const TESSELLATION_CAPTURE: BackgroundConfig = { ...TESSELLATION_PREVIEW, speed: 1, intensity: 1 };

/** A moment for the new background to draw its first frames before it starts fading in. */
const PREVIEW_SETTLE_MS = 100;

let nextLayerId = 0;

function createLayer(config: Partial<BackgroundConfig> | undefined, visible: boolean) {
  const [isVisible, setVisible] = createSignal(visible);
  return { id: nextLayerId++, config, visible: isVisible, show: () => setVisible(true) };
}

/**
 * The page's background. Day 3 of Advent of Building is about Tessellation, so its permalink shows it; a visitor
 * already on Tessellation keeps their own, rather than seeing it redrawn on the way in and again on the way out.
 * Moving into or out of the preview fades the new background in over the old one, instead of cutting.
 */
function PageBackground(props: { capture: boolean; pathname: string }) {
  const background = useBackground();
  // Decided as the visitor arrives, from what is showing then: a page opened straight on Day 3 shows its preview
  // even once the visitor's own background has loaded.
  const showsPreview = createMemo(
    on(
      () => props.pathname,
      (pathname) => isTessellationDayPath(pathname) && background.kind() !== "tessellation",
    ),
  );
  const target = createMemo(() => {
    if (props.capture) return TESSELLATION_CAPTURE;
    if (showsPreview()) return TESSELLATION_PREVIEW;
  });
  const [layers, setLayers] = createSignal<BackgroundLayer[]>([createLayer(target(), true)]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));

  createEffect(
    on(
      target,
      (next) => {
        clearTimeout(timer);
        if (prefersReducedMotion()) {
          setLayers([createLayer(next, true)]);
          return;
        }
        // The new background starts hidden on top, fades in once drawing, and then the ones under it go.
        const layer = createLayer(next, false);
        setLayers((current) => [...current, layer]);
        timer = setTimeout(() => {
          layer.show();
          timer = setTimeout(() => setLayers([layer]), BACKGROUND_CROSSFADE_MS);
        }, PREVIEW_SETTLE_MS);
      },
      { defer: true },
    ),
  );

  return <IsomorphicBackground layers={layers()} />;
}

export default function BaseLayout(props: RouteSectionProps) {
  const location = useLocation();
  const capture = () => getAdventCaptureMode(location.pathname, location.search);

  return (
    <MetaProvider>
      <Title>Jakob Strobl | Full-stack developer &amp; indie builder</Title>
      <PostHogProvider>
        <BackgroundProvider>
          {/* A game-only page is framed small inside a post: its background is the visitor's to switch off. */}
          <Show when={!isAdventPlayPath(location.pathname) || playBackdrop()}>
            <PageBackground capture={capture() != null} pathname={location.pathname} />
          </Show>
          <main
            class="min-w-0 w-full flex-row h-screen max-w-dvw items-center justify-center"
            classList={{ flex: capture() !== "effect", hidden: capture() === "effect" }}
          >
            <Umbra></Umbra>
            <Suspense>{props.children}</Suspense>
          </main>
        </BackgroundProvider>
      </PostHogProvider>
    </MetaProvider>
  );
}
