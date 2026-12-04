import { For, Show } from "solid-js";

/** One reindeer facing left, drawn around its body's center. */
function Reindeer(props: { x: number; y: number; delay: number; leader?: boolean }) {
  return (
    <g transform={`translate(${props.x} ${props.y})`}>
      <g class="advent-sleigh-bob" style={{ "animation-delay": `${props.delay}ms` }}>
        <g class="advent-sleigh-legs" style={{ "animation-delay": `${props.delay}ms` }}>
          <path d="M-11 4 L-16 16 M-7 4 L-5 16" />
        </g>
        <g class="advent-sleigh-legs advent-sleigh-legs-back" style={{ "animation-delay": `${props.delay}ms` }}>
          <path d="M9 4 L14 15 M13 3 L17 14" />
        </g>
        <ellipse cx="0" cy="0" rx="17" ry="7.5" class="fill-current stroke-none" />
        <path d="M-12 -3 Q-17 -10 -20 -17" stroke-width="5.5" />
        <ellipse
          cx="-24.5"
          cy="-19"
          rx="6.5"
          ry="3.8"
          transform="rotate(-12 -24.5 -19)"
          class="fill-current stroke-none"
        />
        <path d="M-20 -22 L-17 -32 M-18.4 -27 L-13 -30 M-23 -23 L-26 -33 M-24.8 -29 L-30 -31" stroke-width="1.6" />
        <path d="M15 -4 L21 -7" stroke-width="2.5" />
        <Show when={props.leader} fallback={<circle cx="-30.5" cy="-18" r="1.6" class="fill-current stroke-none" />}>
          <circle cx="-31" cy="-18" r="2.8" class="advent-sleigh-nose fill-xmas-red stroke-none" />
        </Show>
      </g>
    </g>
  );
}

const SPARKLES = [
  { x: 404, y: 76, r: 2.2 },
  { x: 418, y: 64, r: 1.6 },
  { x: 432, y: 80, r: 1.8 },
  { x: 446, y: 68, r: 1.3 },
  { x: 458, y: 78, r: 1.1 },
];

/**
 * Christmas Day's flourish: a sleigh and its reindeer cross the sky once, drawn in the page's gold and cranberry.
 * Purely decorative, and skipped when the visitor prefers reduced motion.
 */
export default function AdventSleigh(props: { flying: boolean; onLanded: () => void }) {
  return (
    <Show when={props.flying}>
      <div
        aria-hidden="true"
        class="advent-sleigh pointer-events-none fixed inset-x-0 top-16 z-30 h-44 overflow-hidden"
      >
        <div
          class="advent-sleigh-flight absolute top-8 left-0 w-72 sm:w-[28rem]"
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) props.onLanded();
          }}
        >
          <svg
            viewBox="0 0 470 100"
            class="w-full overflow-visible stroke-current text-xmas-gold-soft [stroke-linecap:round] [stroke-linejoin:round]"
            fill="none"
          >
            {/* Harness from the lead reindeer back to the sleigh. */}
            <path d="M-6 46 Q160 60 318 52" stroke-width="1" class="stroke-xmas-gold/70" />
            <Reindeer x={20} y={50} delay={0} leader />
            <Reindeer x={86} y={54} delay={110} />
            <Reindeer x={152} y={52} delay={220} />
            <Reindeer x={218} y={56} delay={330} />

            <g class="advent-sleigh-bob" style={{ "animation-delay": "440ms" }}>
              {/* Runner and struts. */}
              <path d="M290 82 Q284 90 294 90 L384 90 Q398 90 402 78" stroke-width="2.5" class="stroke-xmas-gold" />
              <path d="M318 72 L314 90 M366 72 L370 90" stroke-width="2" class="stroke-xmas-gold" />
              {/* The sack of presents. */}
              <ellipse
                cx="376"
                cy="40"
                rx="15"
                ry="14"
                stroke-width="1.5"
                class="fill-xmas-pine-deep stroke-xmas-pine"
              />
              <path d="M368 30 L372 22 M380 28 L386 22" stroke-width="1.5" class="stroke-xmas-pine" />
              {/* Santa: hat, face, beard, coat, and an arm holding the reins. */}
              <circle cx="337" cy="44" r="12" class="fill-xmas-red stroke-none" />
              <circle cx="342" cy="27" r="6.5" class="fill-xmas-gold-soft stroke-none" />
              <path d="M335 28 Q340 40 348 28" class="fill-white stroke-none" />
              <path d="M336 23 Q342 15 352 21 L356 12" stroke-width="5" class="stroke-xmas-red" />
              <circle cx="357" cy="11" r="2.6" class="fill-white stroke-none" />
              <path d="M330 42 L318 50" stroke-width="4" class="stroke-xmas-red" />
              {/* The sleigh's body, curled at the back. */}
              <path
                d="M300 54 Q300 74 322 74 L368 74 Q390 74 394 54 L398 36 Q390 48 376 50 L314 50 Q302 50 300 54 Z"
                stroke-width="1.5"
                class="fill-[#8c1d34] stroke-xmas-gold"
              />
              <path d="M398 36 Q404 30 400 26" stroke-width="2" class="stroke-xmas-gold" />
            </g>

            <For each={SPARKLES}>
              {(sparkle, index) => (
                <circle
                  cx={sparkle.x}
                  cy={sparkle.y}
                  r={sparkle.r}
                  class="advent-sleigh-sparkle fill-xmas-gold stroke-none"
                  style={{ "animation-delay": `${index() * 140}ms` }}
                />
              )}
            </For>
          </svg>
        </div>
      </div>
    </Show>
  );
}
