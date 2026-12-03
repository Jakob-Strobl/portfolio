import { A } from "@solidjs/router";
import ArrowBigLeft from "lucide-solid/icons/arrow-big-left";
import { children, createEffect, createSignal, For, on, onCleanup, onMount, Show } from "solid-js";
import type { Accessor, JSX } from "solid-js";

/** Keep anchor tops clear of the sticky page bar when the page scrolls to them. */
export const PAGE_ANCHOR_SCROLL_MARGIN = "scroll-mt-24 sm:scroll-mt-28";

/** Marks the start of a section the page bar can jump to; the value is the key the bar highlights. */
export const PAGE_SECTION_ATTRIBUTE = "data-page-section";

/** Marks a page's root container, whose size changes as its content loads. */
export const PAGE_ROOT_ATTRIBUTE = "data-page-root";

/** A section counts as "in view" once its top passes this share of the viewport height. */
const ACTIVE_LINE = 0.4;

export type PageSection = { id: string; label: string };

/** Entrance order of a `page-bar-item`; Home and the divider take 0 and 1. */
export function pageBarItemStyle(index: number) {
  return { "--i": String(index) };
}

export function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function scrollToAnchor(id: string, behavior: ScrollBehavior = "smooth") {
  const target = document.getElementById(id);
  if (target == null) return;
  target.scrollIntoView({
    block: "start",
    behavior: behavior === "smooth" && prefersReducedMotion() ? "auto" : behavior,
  });
  return target;
}

/** The key of the last section whose top has passed the active line, in document order. */
export function createScrollSpy(): Accessor<string | undefined> {
  const [active, setActive] = createSignal<string>();

  onMount(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * ACTIVE_LINE;
      let current: string | undefined;
      for (const anchor of document.querySelectorAll<HTMLElement>(`[${PAGE_SECTION_ATTRIBUTE}]`)) {
        if (anchor.getBoundingClientRect().top > line) break;
        current = anchor.getAttribute(PAGE_SECTION_ATTRIBUTE) ?? undefined;
      }
      setActive(current);
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    onCleanup(() => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    });
  });

  return active;
}

/** Keeps the active item centered in a strip that is narrower than its items. */
export function createActiveCentering(
  strip: () => HTMLElement | undefined,
  items: Map<string, HTMLElement>,
  active: Accessor<string | undefined>,
) {
  createEffect(
    on(active, (key, previousKey) => {
      const container = strip();
      const item = key == null ? undefined : items.get(key);
      if (container == null || item == null || container.scrollWidth <= container.clientWidth) return;
      container.scrollTo({
        left: item.offsetLeft - (container.clientWidth - item.offsetWidth) / 2,
        behavior: previousKey == null || prefersReducedMotion() ? "auto" : "smooth",
      });
    }),
  );
}

/** The horizontally scrolling track inside the bar. Edges fade where it scrolls. */
export const PAGE_BAR_STRIP_CLASS =
  "relative flex items-center overflow-x-auto px-2 py-1 [scrollbar-width:none] mask-[linear-gradient(to_right,transparent,#000_0.5rem,#000_calc(100%-0.5rem),transparent)] [&::-webkit-scrollbar]:hidden";

/** Jump links to the sections of a page, highlighting the one in view. */
export function SectionNav(props: { label: string; sections: readonly PageSection[] }) {
  const active = createScrollSpy();
  const items = new Map<string, HTMLElement>();
  let strip: HTMLDivElement | undefined;
  createActiveCentering(() => strip, items, active);

  return (
    <nav aria-label={props.label} class="min-w-0 flex-1">
      <div ref={strip} class={`${PAGE_BAR_STRIP_CLASS} gap-1`}>
        <For each={props.sections}>
          {(section, index) => (
            <button
              type="button"
              style={pageBarItemStyle(index() + 2)}
              ref={(element) => items.set(section.id, element)}
              data-active={active() === section.id ? "" : undefined}
              aria-current={active() === section.id ? "location" : undefined}
              onClick={() => scrollToAnchor(section.id)}
              class="page-bar-item h-8 shrink-0 cursor-pointer rounded-lg px-2.5 text-sm font-medium whitespace-nowrap text-white/60 transition-colors duration-200 hover:bg-white/6 hover:text-white focus-visible:outline-2 focus-visible:outline-night-300 data-active:bg-night-300/20 data-active:text-white"
            >
              {section.label}
            </button>
          )}
        </For>
      </div>
    </nav>
  );
}

/**
 * The sticky bar at the top of every inner page: a compact way home, and optionally a way around the page.
 */
export default function PageBar(props: { children?: JSX.Element; sticky?: boolean; class?: string }) {
  const nav = children(() => props.children);

  return (
    <div
      class={`page-bar-enter z-20 flex items-center gap-1.5 rounded-xl border border-white/10 bg-night-black/70 p-1.5 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.7)] backdrop-blur-md ${props.class ?? ""}`}
      classList={{ "w-fit": nav() == null, "sticky top-2 sm:top-3": props.sticky !== false }}
    >
      <A
        href="/"
        style={pageBarItemStyle(0)}
        class="page-bar-item flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-white/80 transition-[color,background-color,text-shadow] duration-300 hover:bg-white/8 hover:text-white hover:text-shadow-md focus-visible:outline-2 focus-visible:outline-night-300 sm:px-2.5"
      >
        <ArrowBigLeft size={16} aria-hidden="true" />
        <span class="sr-only sm:not-sr-only">Home</span>
      </A>
      <Show when={nav()}>
        <span aria-hidden="true" style={pageBarItemStyle(1)} class="page-bar-item h-5 w-px shrink-0 bg-white/12" />
        {nav()}
      </Show>
    </div>
  );
}
