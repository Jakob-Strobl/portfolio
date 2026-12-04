import { clientOnly } from "@solidjs/start";
import { type Accessor, For } from "solid-js";

import type { BackgroundConfig } from "~/backgrounds/types";
import { useBackground } from "~/providers/background";

const ClientOnlyBackgroundComponent = clientOnly(() => import("../backgrounds/waves"));

/** How long a new background takes to fade in over the one it replaces. */
export const BACKGROUND_CROSSFADE_MS = 900;

/**
 * One background in the stack: the newest is on top. A layer without a `config` shows the visitor's own background.
 */
export type BackgroundLayer = { id: number; config?: Partial<BackgroundConfig>; visible: Accessor<boolean> };

/**
 * Isomorphic background loads the background component only on the client side. Usually one layer; while one
 * background gives way to another, the new one fades in on top of the old until it covers it.
 * @returns background compatible with client/server
 */
export default function IsomorphicBackground(props: {
  config?: Partial<BackgroundConfig>;
  layers?: readonly BackgroundLayer[];
}) {
  const background = useBackground();
  const layers = () => props.layers ?? [{ id: 0, config: props.config, visible: () => true }];

  return (
    <div class="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-night-page" aria-hidden="true">
      <For each={layers()}>
        {(layer) => (
          <div
            class="absolute inset-0 transition-opacity ease-in-out"
            style={{ opacity: layer.visible() ? "1" : "0", "transition-duration": `${BACKGROUND_CROSSFADE_MS}ms` }}
          >
            <ClientOnlyBackgroundComponent
              kind={layer.config?.kind ?? background.kind()}
              seed={layer.config?.seed ?? background.seed()}
              speed={layer.config?.speed ?? background.speed()}
              intensity={layer.config?.intensity ?? background.intensity()}
              quality={background.quality()}
              frameRate={background.frameRate()}
            />
          </div>
        )}
      </For>
    </div>
  );
}
