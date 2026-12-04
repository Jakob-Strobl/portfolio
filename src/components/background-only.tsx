import Fullscreen from "lucide-solid/icons/fullscreen";
import { createSignal, onCleanup, onMount } from "solid-js";
import type { Accessor } from "solid-js";

/** How long the way back stays on screen before it fades, leaving only the background. */
const HINT_MS = 4500;

type Way = "click" | "tap" | "key";

const HINTS: Record<Way, string> = {
  click: "Click anywhere to bring back the menu",
  tap: "Tap anywhere to bring back the menu",
  key: "Press any key to bring back the menu",
};

export type BackgroundOnly = {
  /** Whether the page is hidden, leaving only its background. */
  active: Accessor<boolean>;
  /** The way back, said the way the visitor hid the page. */
  hint: Accessor<string>;
  /** Whether the way back is on screen; it fades after a moment, leaving only the background. */
  hintShown: Accessor<boolean>;
  enter(way: Way): void;
};

/**
 * Hides the page so only its background shows. A click, tap or key press anywhere brings it back, and is used up
 * doing so, so it can't also follow a link the page was hiding.
 */
export function createBackgroundOnly(onLeave: () => void): BackgroundOnly {
  const [active, setActive] = createSignal(false);
  const [hint, setHint] = createSignal("");
  const [hintShown, setHintShown] = createSignal(false);
  let hintTimer: number | undefined;

  const stopListening = () => {
    window.clearTimeout(hintTimer);
    delete document.documentElement.dataset.backgroundOnly;
    document.removeEventListener("click", handleClick, true);
    document.removeEventListener("keydown", handleKeyDown, true);
  };

  const leave = () => {
    stopListening();
    setActive(false);
    setHintShown(false);
    // Emptied, so it's read out again the next time the page is hidden.
    setHint("");
    onLeave();
  };

  function handleClick(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    leave();
  }

  function handleKeyDown(event: KeyboardEvent) {
    // Leave the browser's own shortcuts alone.
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    leave();
  }

  // Only in the browser: on the server, cleanup runs as the page finishes rendering, where there's no window or
  // document to tidy up.
  onMount(() => onCleanup(stopListening));

  return {
    active,
    hint,
    hintShown,
    enter(way) {
      setActive(true);
      // The page's shadows are drawn apart from it, so the stylesheet hides them on this mark.
      document.documentElement.dataset.backgroundOnly = "";
      setHint(HINTS[way]);
      setHintShown(true);
      hintTimer = window.setTimeout(() => setHintShown(false), HINT_MS);
      // Added during the click that hid the page, so that click isn't taken as the way back.
      document.addEventListener("click", handleClick, true);
      document.addEventListener("keydown", handleKeyDown, true);
    },
  };
}

/** The button in the row under the home menu that hides everything but the background. */
export function BackgroundOnlyButton(props: {
  onActivate: (way: Way) => void;
  ref?: (element: HTMLButtonElement) => void;
}) {
  return (
    <button
      ref={props.ref}
      type="button"
      class="flex h-8 w-8 items-center justify-center rounded-md p-1 text-gray-300/80 transition-all duration-200 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-night-300"
      aria-label="Show only the background"
      title="Show only the background"
      onClick={(event) => {
        // A click from the keyboard has no pointer behind it.
        if (event.detail === 0) props.onActivate("key");
        else props.onActivate(event instanceof PointerEvent && event.pointerType === "touch" ? "tap" : "click");
      }}
    >
      <Fullscreen aria-hidden="true" size={15} strokeWidth={1.75} />
    </button>
  );
}

/**
 * The way back, at the foot of the screen while the page is hidden. Its iridescent edge sweeps round once as it
 * appears, so it's seen, and it's read out.
 */
export function BackgroundOnlyHint(props: { hint: string; shown: boolean }) {
  return (
    <div class="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4">
      <p
        role="status"
        data-shown={props.shown ? "" : undefined}
        class="background-only-hint rounded-full px-4 py-2 text-sm text-gray-200 backdrop-blur-xl transition-opacity duration-500 ease-out"
        classList={{ "opacity-100": props.shown, "opacity-0": !props.shown }}
      >
        {props.hint}
      </p>
    </div>
  );
}
