import { children, JSX } from "solid-js";

import PageBar, { PAGE_ROOT_ATTRIBUTE } from "../components/page-bar";

export interface CenteredLayoutProps {
  children: JSX.Element | JSX.ArrayElement;
}

/**
 * A single card centered on a page too short to scroll. The way home sits just above the card, aligned with
 * its edge, instead of pinned to the top of the screen.
 */
export default function CenteredLayout(props: CenteredLayoutProps) {
  const resolved = children(() => props.children);
  return (
    <div
      {...{ [PAGE_ROOT_ATTRIBUTE]: "" }}
      class="flex min-h-svh w-full min-w-0 items-center justify-center self-start px-3 py-10 sm:px-6"
    >
      <div class="flex max-w-full min-w-0 flex-col items-start gap-3">
        <PageBar sticky={false} />
        {resolved()}
      </div>
    </div>
  );
}
