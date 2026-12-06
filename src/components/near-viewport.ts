import { createSignal, onCleanup, onMount } from "solid-js";
import type { Accessor } from "solid-js";

/**
 * Becomes true once the element comes within `rootMargin` of the viewport, then stays true: the moment to start
 * loading something heavy that sits further down the page.
 */
export function createNearViewport(element: Accessor<HTMLElement | undefined>, rootMargin: string) {
  const [isNear, setNear] = createSignal(false);

  onMount(() => {
    const target = element();
    // Without IntersectionObserver (old browsers, test DOMs) whatever stands in for the heavy thing stays.
    if (target == null || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin },
    );
    observer.observe(target);
    onCleanup(() => observer.disconnect());
  });

  return isNear;
}
