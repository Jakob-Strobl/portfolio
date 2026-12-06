import type { APIEvent } from "@solidjs/start/server";

import { handleRunPost, type SantaRunsEnv } from "~/server/santa-runs";

/** The Cloudflare bindings, which Nitro's Cloudflare presets hang on the request as `runtime.cloudflare.env`. */
function bindings(event: APIEvent): SantaRunsEnv {
  const request = event.nativeEvent.req as { runtime?: { cloudflare?: { env?: SantaRunsEnv } } };
  return request.runtime?.cloudflare?.env ?? {};
}

const answer = (event: APIEvent) => handleRunPost(event.request, bindings(event));

export const POST = answer;
// Anything else is told it is POST only.
export const GET = answer;
export const PUT = answer;
export const DELETE = answer;
