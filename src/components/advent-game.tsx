import { clientOnly } from "@solidjs/start";
import ArrowUpRight from "lucide-solid/icons/arrow-up-right";
import Gamepad2 from "lucide-solid/icons/gamepad-2";
import { Show } from "solid-js";

import { createNearViewport } from "~/components/near-viewport";
import { type AdventGame as AdventGameEntry, getAdventPlayPath } from "~/data/advent-of-building";
import { findSantaMission, SANTA_SCREEN } from "~/games/santa/missions";

const SantaGame = clientOnly(() => import("~/components/santa-game"));

/** Start loading the game when its frame is within this distance of the viewport. */
const GAME_ROOT_MARGIN = "400px 0px";

const LINK_CLASS =
  "inline-flex min-h-9 items-center gap-1.5 rounded-md border border-xmas-gold/35 px-3 text-sm font-medium text-xmas-gold-soft transition-colors hover:border-xmas-gold/70 hover:bg-xmas-gold/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xmas-gold";

/**
 * A day's game, played in the day's card. It always opens the mission the day names. The game loads only as its card
 * nears the viewport; until then, and wherever it can't run, a link to the game's own page stands in for it.
 */
export default function AdventGame(props: { day: number; game: AdventGameEntry }) {
  let frame: HTMLDivElement | undefined;
  const isNear = createNearViewport(() => frame, GAME_ROOT_MARGIN);
  const mission = () => findSantaMission(props.game.mission);
  const playPath = () => getAdventPlayPath(props.day);

  const stand = () => (
    <div
      style={{ "aspect-ratio": `${SANTA_SCREEN.width} / ${SANTA_SCREEN.height}` }}
      class="mx-auto flex w-full max-w-[31rem] flex-col items-center justify-center gap-3 rounded-xl border border-white/15 bg-night-900 p-4 text-center"
    >
      <Gamepad2 size={28} aria-hidden="true" class="text-xmas-gold-soft" />
      <p class="m-0 text-sm text-white/70">{mission()?.goal}</p>
      <a href={playPath()} class={LINK_CLASS}>
        Play {mission()?.title}
      </a>
    </div>
  );

  return (
    <figure class="m-0">
      <div ref={frame}>
        <Show when={isNear()} fallback={stand()}>
          <SantaGame mission={props.game.mission} fallback={stand()} />
        </Show>
      </div>
      <figcaption class="mt-3 flex justify-center">
        <a href={playPath()} target="_blank" rel="noopener" class={LINK_CLASS}>
          Open the game on its own
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}
