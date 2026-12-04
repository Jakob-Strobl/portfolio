import { Show } from "solid-js";

import { PAGE_ANCHOR_SCROLL_MARGIN, PAGE_SECTION_ATTRIBUTE } from "~/components/page-bar";

/** A page's own accent: gold for Advent of Building, the site's violet everywhere else. */
export type PageAccent = "violet" | "gold";

export type PageHeading = {
  title: string;
  /** A short line above the title, such as where the page is up to. */
  eyebrow?: string;
  subtitle?: string;
  accent?: PageAccent;
  /** Makes the header the first section the page bar jumps to and highlights. */
  sectionId?: string;
};

/**
 * The title at the top of every timeline page, in one type scale and spacing, lit in the page's accent. Once it
 * scrolls under the page bar, a compact copy takes its place in the bar.
 */
export default function PageHeader(props: PageHeading & { ref?: (element: HTMLElement) => void }) {
  return (
    <header
      ref={props.ref}
      data-accent={props.accent ?? "violet"}
      class={`page-header ${props.sectionId == null ? "" : PAGE_ANCHOR_SCROLL_MARGIN}`}
      {...(props.sectionId == null ? {} : { id: props.sectionId, [PAGE_SECTION_ATTRIBUTE]: props.sectionId })}
    >
      <Show when={props.eyebrow}>
        <p class="page-header-eyebrow mb-2 text-xs font-semibold tracking-[0.16em] uppercase sm:text-sm">
          {props.eyebrow}
        </p>
      </Show>
      <h1 class="page-header-title text-4xl leading-tight font-medium tracking-tight text-white sm:text-6xl">
        {props.title}
      </h1>
      <Show when={props.subtitle}>
        <p class="page-header-subtitle mt-1 text-lg sm:text-xl">{props.subtitle}</p>
      </Show>
    </header>
  );
}
