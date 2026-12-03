import { MetaProvider, Title } from "@solidjs/meta";
import { type RouteSectionProps, useLocation } from "@solidjs/router";
import { Suspense } from "solid-js";

import type { BackgroundConfig } from "~/backgrounds/types";
import { getAdventCaptureMode, isTessellationDayPath } from "~/data/advent-of-building";
import { BackgroundProvider } from "~/providers/background";
import { PostHogProvider } from "~/providers/posthog";

import IsomorphicBackground from "../components/background";
import Umbra from "../components/shadow/umbra";

const TESSELLATION_PREVIEW = { kind: "tessellation", seed: 62 } as const;
const TESSELLATION_CAPTURE: BackgroundConfig = { ...TESSELLATION_PREVIEW, speed: 1, intensity: 1 };

export default function BaseLayout(props: RouteSectionProps) {
  const location = useLocation();
  const capture = () => getAdventCaptureMode(location.pathname, location.search);
  const backgroundConfig = () => {
    if (capture() != null) return TESSELLATION_CAPTURE;
    if (isTessellationDayPath(location.pathname)) return TESSELLATION_PREVIEW;
  };

  return (
    <MetaProvider>
      <Title>Jakob Strobl | Full-stack developer &amp; indie builder</Title>
      <PostHogProvider>
        <BackgroundProvider>
          <IsomorphicBackground config={backgroundConfig()} />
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
