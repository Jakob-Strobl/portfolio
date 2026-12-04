import { Show } from "solid-js";

/**
 * The project behind a day, or a spoiler until its name is revealed later in December. The blurred text is the
 * day's stand-in, never the real name: unrevealed names are kept out of the code entirely. A revealed name sits in
 * the same chip, unblurred, so a reveal reads as the spoiler coming off.
 */
export default function AdventProjectLabel(props: { project?: string; spoiler: string }) {
  return (
    <Show
      when={props.project}
      fallback={
        <span class="inline-flex items-baseline gap-1.5" title="Spoiler: the project is revealed later in December">
          Project
          <span
            aria-hidden="true"
            class="rounded-[4px] bg-white/12 px-1.5 tracking-normal text-white/90 blur-[3px] select-none"
          >
            {props.spoiler}
          </span>
          <span class="sr-only">{" name revealed later this month"}</span>
        </span>
      }
    >
      {(project) => (
        <span class="inline-flex items-baseline gap-1.5">
          Project <span class="rounded-[4px] bg-white/12 px-1.5 tracking-normal text-white/90">{project()}</span>
        </span>
      )}
    </Show>
  );
}
