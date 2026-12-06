import { describe, expect, it } from "vitest";

import viteConfig from "../../vite.config";

describe("Package resolve conditions", () => {
  // SolidStart and the Solid plugin choose the conditions for the client and for the server. A list set here is added
  // to the client's in every mode: `development` then ships Solid's development build to production, and `browser`
  // breaks the dev toolbar's source-map reader.
  it("are left to SolidStart", () => {
    const config = viteConfig as { resolve?: { conditions?: string[] }; ssr?: { resolve?: { conditions?: string[] } } };

    expect(config.resolve?.conditions).toBeUndefined();
    expect(config.ssr?.resolve?.conditions).toBeUndefined();
  });
});
