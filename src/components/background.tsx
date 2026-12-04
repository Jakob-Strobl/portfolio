import { clientOnly } from "@solidjs/start";

import type { BackgroundConfig } from "~/backgrounds/types";
import { useBackground } from "~/providers/background";

const ClientOnlyBackgroundComponent = clientOnly(() => import("../backgrounds/waves"));

/**
 * Isomorphic background loads the background component only on the client side
 * @returns background compatible with client/server
 */
export default function IsomorphicBackground(props: { config?: Partial<BackgroundConfig>; dimmed?: boolean }) {
  const background = useBackground();

  return (
    <div class="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#130d20]" aria-hidden="true">
      {/* Dimmed down to the base color while one effect gives way to another. */}
      <div
        class="absolute inset-0 transition-opacity duration-450 ease-in-out"
        style={{ opacity: props.dimmed ? "0" : "1" }}
      >
        <ClientOnlyBackgroundComponent
          kind={props.config?.kind ?? background.kind()}
          seed={props.config?.seed ?? background.seed()}
          speed={props.config?.speed ?? background.speed()}
          intensity={props.config?.intensity ?? background.intensity()}
          quality={background.quality()}
          frameRate={background.frameRate()}
        />
      </div>
    </div>
  );
}
