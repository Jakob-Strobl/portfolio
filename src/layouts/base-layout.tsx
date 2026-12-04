import { MetaProvider, Title } from "@solidjs/meta";
import { type RouteSectionProps, useLocation } from "@solidjs/router";
import { createEffect, createMemo, createSignal, on, onCleanup, Suspense } from "solid-js";

import type { BackgroundConfig } from "~/backgrounds/types";
import { getAdventCaptureMode, isTessellationDayPath } from "~/data/advent-of-building";
import { BackgroundProvider, useBackground } from "~/providers/background";
import { PostHogProvider } from "~/providers/posthog";

import IsomorphicBackground from "../components/background";
import { prefersReducedMotion } from "../components/page-bar";
import Umbra from "../components/shadow/umbra";

const TESSELLATION_PREVIEW = { kind: "tessellation", seed: 62 } as const;
const TESSELLATION_CAPTURE: BackgroundConfig = { ...TESSELLATION_PREVIEW, speed: 1, intensity: 1 };

/** How long the background takes to dim out, and again to come back, when the preview starts or ends. */
const PREVIEW_FADE_MS = 450;
/** A moment for the new effect to draw its first frames before it comes back up. */
const PREVIEW_SETTLE_MS = 120;

/**
 * The page's background. Day 3 of Advent of Building is about Tessellation, so its permalink shows it; a visitor
 * already on Tessellation keeps their own, rather than seeing it redrawn on the way in and again on the way out.
 * Moving into or out of the preview dims the background out and back in, instead of cutting.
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
  const [shown, setShown] = createSignal(target());
  const [dimmed, setDimmed] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));

  createEffect(
    on(
      target,
      (next) => {
        clearTimeout(timer);
        if (prefersReducedMotion()) {
          setShown(() => next);
          return;
        }
        setDimmed(true);
        timer = setTimeout(() => {
          setShown(() => next);
          timer = setTimeout(() => setDimmed(false), PREVIEW_SETTLE_MS);
        }, PREVIEW_FADE_MS);
      },
      { defer: true },
    ),
  );

  return <IsomorphicBackground config={shown()} dimmed={dimmed()} />;
}

export default function BaseLayout(props: RouteSectionProps) {
  const location = useLocation();
  const capture = () => getAdventCaptureMode(location.pathname, location.search);

  return (
    <MetaProvider>
      <Title>Jakob Strobl | Full-stack developer &amp; indie builder</Title>
      <PostHogProvider>
        <BackgroundProvider>
          <PageBackground capture={capture() != null} pathname={location.pathname} />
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
