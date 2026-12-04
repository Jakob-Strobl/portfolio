import { A } from "@solidjs/router";
import { createSignal, onMount } from "solid-js";

import { ADVENT_PATH, TESSELLATION_DAY_PATH } from "~/data/advent-of-building";

import Shadow from "./shadow/shadow";

/** A small gold tree-top star: the menu's one seasonal accent. */
function AdventStar() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      class="advent-star mt-px size-3.5 shrink-0 fill-xmas-gold transition-[filter,transform] duration-300 group-hover:scale-125 group-focus-visible:scale-125"
    >
      <path d="M8 0 9.3 5.6 13.7 2.3 10.4 6.7 16 8 10.4 9.3 13.7 13.7 9.3 10.4 8 16 6.7 10.4 2.3 13.7 5.6 9.3 0 8 5.6 6.7 2.3 2.3 6.7 5.6Z" />
    </svg>
  );
}

export default function Menu(props: { captureDayThree?: boolean }) {
  const [isReady, setReady] = createSignal(false);
  onMount(() => {
    setTimeout(() => setReady(true), 0);
  });

  return (
    <Shadow warmupDelayMs={0}>
      <nav>
        {/* Define text size on each element as granular as possible
         *  Controls resulting height of elements in flex col
         */}
        <ul class="flex flex-col gap-2 text-white/88">
          <li
            class="fade-in delay-75 mb-1"
            style={{
              // Set inline so the browser doesn't try to fade from 100% -> 0% opacity
              opacity: !isReady() ? "0" : "100",
            }}
          >
            <A href="/experience" class="hover:text-shadow-lg duration-300 text-3xl transition-text">
              Experience
            </A>
          </li>
          <li class="fade-in delay-150 mb-2" style={{ opacity: !isReady() ? "0" : "100" }}>
            <A href="/contact" class="hover:text-shadow-lg duration-300 text-3xl transition-text">
              Contact
            </A>
          </li>
          <hr class="fade-in delay-300 border-night-100/90 mb-1" style={{ opacity: !isReady() ? "0" : "100" }}></hr>
          <li class="fade-in delay-400" style={{ opacity: !isReady() ? "0" : "100" }}>
            <A
              href={props.captureDayThree ? `${TESSELLATION_DAY_PATH}?capture=day-3` : ADVENT_PATH}
              class="advent-menu-link group inline-flex items-start gap-1.5 duration-300 transition-text text-xl"
            >
              {props.captureDayThree ? "Day 3" : "Advent of Building"}
              <AdventStar />
            </A>
          </li>
          <li class="fade-in delay-500" style={{ opacity: !isReady() ? "0" : "100" }}>
            <A href="/gallery" class="hover:text-shadow-lg duration-300 transition-text text-xl">
              Photography
            </A>
          </li>
        </ul>
      </nav>
    </Shadow>
  );
}
