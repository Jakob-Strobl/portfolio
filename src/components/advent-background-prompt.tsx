import { A, useLocation } from "@solidjs/router";
import Sparkles from "lucide-solid/icons/sparkles";
import { createSignal, onMount, Show } from "solid-js";

import { getAdventDayPath, isTessellationDayPath, TESSELLATION_DAY_PATH } from "~/data/advent-of-building";
import { useOptionalBackground } from "~/providers/background";

/**
 * On the day about Tessellation, a visitor seeing Waves behind the page is pointed at the day's own page, where
 * Tessellation fades in behind it. Shown only once the visitor's own background is known in the browser.
 */
export default function AdventBackgroundPrompt(props: { day: number }) {
  const background = useOptionalBackground();
  const location = useLocation();
  const [mounted, setMounted] = createSignal(false);
  onMount(() => setMounted(true));

  const shows = () =>
    mounted() &&
    isTessellationDayPath(getAdventDayPath(props.day)) &&
    background?.kind() === "waves" &&
    !isTessellationDayPath(location.pathname);

  return (
    <Show when={shows()}>
      <A
        href={TESSELLATION_DAY_PATH}
        class="advent-prompt group relative mt-4 inline-flex items-center gap-2 rounded-full border border-xmas-gold/45 bg-night-black/75 py-1.5 pr-4 pl-3 text-sm font-medium text-xmas-gold-soft shadow-[0_0_1.1rem_-0.3rem_rgb(243_210_126/0.55)] backdrop-blur-sm transition-colors duration-300 hover:border-xmas-gold/80 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xmas-gold"
      >
        {/* The bubble's tail, pointing up at the words about the background. */}
        <span
          aria-hidden="true"
          class="absolute -top-[5px] left-5 size-2.5 rotate-45 border-t border-l border-xmas-gold/45 bg-night-black transition-colors duration-300 group-hover:border-xmas-gold/80"
        />
        <Sparkles size={14} aria-hidden="true" class="shrink-0" />
        You're seeing Waves. Click to see Tessellation behind this page
      </A>
    </Show>
  );
}
