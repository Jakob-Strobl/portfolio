import { JSX } from "solid-js";

import PageBar, { PAGE_ROOT_ATTRIBUTE } from "../components/page-bar";

export type TimelineLayout = {
  /** Page navigation shown in the sticky bar beside Home, such as a `SectionNav`. */
  nav?: JSX.Element;
  content: JSX.Element;
  contentGap?: string;
};

/**
 * A scrolling page: the sticky page bar on top, then one wide column of content. Every timeline page shares one width,
 * and on wide screens the bar reaches a little past the column, so a long nav has room.
 */
export default function TimelineLayout(props: TimelineLayout) {
  const contentGap = props.contentGap ?? "gap-8";

  return (
    <div
      {...{ [PAGE_ROOT_ATTRIBUTE]: "" }}
      class="w-full max-w-[70rem] min-w-0 self-start px-3 pt-2 pb-[40vh] sm:px-6 sm:pt-3"
    >
      <PageBar class="xl:-mx-16">{props.nav}</PageBar>
      <div class={`mt-12 flex min-w-0 flex-col sm:mt-16 lg:mt-20 ${contentGap}`}>{props.content}</div>
    </div>
  );
}
