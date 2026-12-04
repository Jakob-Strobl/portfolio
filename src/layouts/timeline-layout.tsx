import { createSignal, JSX, onCleanup, onMount } from "solid-js";

import PageBar, { PAGE_ROOT_ATTRIBUTE } from "../components/page-bar";
import PageHeader, { type PageHeading } from "../components/page-header";

export type TimelineLayout = {
  /**
   * The page's title, at the top of the column and, once scrolled away, in the page bar; unless the header is itself
   * the first section of the bar's nav, which already names it.
   */
  header: PageHeading;
  /** Page navigation shown in the sticky bar beside Home, such as a `SectionNav`. */
  nav?: JSX.Element;
  content: JSX.Element;
  contentGap?: string;
};

/** How far down the viewport the sticky page bar reaches: a title above this line has gone under the bar. */
const BAR_BOTTOM_PX = 64;

/**
 * A scrolling page: the sticky page bar on top, then the page's title and one wide column of content. Every timeline
 * page shares one width, title style and bar; on wide screens the bar reaches a little past the column, so a long nav
 * has room.
 */
export default function TimelineLayout(props: TimelineLayout) {
  const contentGap = props.contentGap ?? "gap-8";
  const [titleUnderBar, setTitleUnderBar] = createSignal(false);
  let header: HTMLElement | undefined;

  onMount(() => {
    if (header == null || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setTitleUnderBar(!entry.isIntersecting && entry.boundingClientRect.top < BAR_BOTTOM_PX),
      { rootMargin: `-${BAR_BOTTOM_PX}px 0px 0px 0px` },
    );
    observer.observe(header);
    onCleanup(() => observer.disconnect());
  });

  return (
    <div
      {...{ [PAGE_ROOT_ATTRIBUTE]: "" }}
      class="w-full max-w-[70rem] min-w-0 self-start px-3 pt-2 pb-[40vh] sm:px-6 sm:pt-3"
    >
      <PageBar
        class="xl:-mx-16"
        title={props.header.sectionId == null ? props.header.title : undefined}
        accent={props.header.accent}
        titleShown={titleUnderBar()}
      >
        {props.nav}
      </PageBar>
      <div class="mt-12 min-w-0 sm:mt-16 lg:mt-20">
        <PageHeader {...props.header} ref={(element) => (header = element)} />
        <div class={`mt-8 flex min-w-0 flex-col sm:mt-10 ${contentGap}`}>{props.content}</div>
      </div>
    </div>
  );
}
