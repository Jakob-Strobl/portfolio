import ArrowUpRight from "lucide-solid/icons/arrow-up-right";
import Copy from "lucide-solid/icons/copy";
import Mail from "lucide-solid/icons/mail";
import { createSignal } from "solid-js";
import type { JSX } from "solid-js";

import { copyToClipboard } from "../actions/clipboard-actions";
import NotifyBubble from "../components/notify-bubble";
import { CARD_CONTENT_DELAY_MS, cardEntranceDelay } from "../components/shadow/entrance";
import Shadow from "../components/shadow/shadow";
import TimelineLayout from "../layouts/timeline-layout";
import Seo from "~/components/seo";

const HANDLE = "hey";
const DOMAIN = "jstrobl.dev";

const ROW_CLASS =
  "group flex items-center gap-4 rounded-xl border border-white/10 bg-white/3 px-4 py-3.5 transition-colors duration-300 hover:border-night-300/50 hover:bg-white/6 focus-visible:outline-2 focus-visible:outline-night-300";

/**
 * One way to reach me: an icon, the place, where to find me there, and what clicking does: an arrow where it leaves
 * the site, or a copy mark.
 */
function ContactRow(props: { icon: JSX.Element; label: string; detail: JSX.Element; action: "external" | "copy" }) {
  return (
    <>
      <span class="flex size-10 shrink-0 items-center justify-center">{props.icon}</span>
      <span class="flex min-w-0 flex-1 flex-col">
        <span class="text-lg leading-6 text-white">{props.label}</span>
        <span class="truncate text-sm text-white/60">{props.detail}</span>
      </span>
      {props.action === "external" ? (
        <ArrowUpRight
          size={18}
          aria-hidden="true"
          class="shrink-0 text-white/40 transition-[color,translate] duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-night-300"
        />
      ) : (
        <Copy
          size={17}
          aria-hidden="true"
          class="shrink-0 text-white/40 transition-colors duration-300 group-hover:text-night-300"
        />
      )}
    </>
  );
}

export default function Contact() {
  const [showClipboardBubble, setBubbleVisible] = createSignal<MouseEvent>();

  const clickEmailHandler = async (ev: MouseEvent) => {
    const successful = await copyToClipboard(`${HANDLE + "@"}${DOMAIN}`);
    if (successful) {
      setBubbleVisible(ev);
      setTimeout(() => setBubbleVisible(undefined), 2400);
    }
  };

  return (
    <>
      <Seo
        title="Contact Jakob Strobl | Full-stack Developer & Indie Builder"
        description="Connect with Jakob Strobl, a full-stack developer and indie builder, via GitHub, LinkedIn, or email."
        path="/contact"
      />
      <TimelineLayout
        header={{ title: "Let's connect", subtitle: "Full-stack developer & indie builder" }}
        content={
          <Shadow warmupDelayMs={cardEntranceDelay(0)} contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}>
            <div class="grid gap-8 text-base leading-7 text-white/80 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:gap-12 md:text-lg md:leading-8">
              <div class="flex flex-col gap-4">
                <div class="flex items-start gap-4 sm:gap-5">
                  <img
                    class="size-16 shrink-0 rounded-full object-cover ring-1 ring-night-300/40 sm:size-24"
                    src="/images/jakob-strobl.webp"
                    alt="Jakob Strobl"
                    width="240"
                    height="240"
                  />
                  <p>
                    <span class="font-medium text-white">Hi, I'm Jakob.</span> I co-founded Level Up Software, where I'm
                    the visual half: I design interactive design languages and connect software with the people using
                    it. Outside client work, I build my own things, from game engines to this site, and share them in
                    public.
                  </p>
                </div>
                <p>
                  I build <span class="font-medium text-night-300">privacy-first</span> web products with TypeScript,
                  Rust, and Cloudflare, and push back on the dark patterns of the web.
                </p>
                <p>
                  I'm at home anywhere from low-level systems to modern frontend frameworks. Svelte and Solid are my
                  favorites, and I've worked professionally in React and StencilJS. My roots are in compilers, game
                  development, and systems programming.
                </p>
                <p>
                  If you're looking for a product-minded developer with a sharp eye for UI/UX, who designs and builds
                  polished, intuitive interfaces,{" "}
                  <span class="font-medium whitespace-nowrap text-night-300">let's talk.</span>
                </p>
              </div>
              <div class="flex flex-col gap-3">
                <h2 class="text-sm font-semibold tracking-[0.16em] text-white/50 uppercase">Contact me directly</h2>
                {/* Copies the address rather than opening a mail app the visitor may not use. */}
                <button
                  type="button"
                  class={`relative w-full cursor-pointer text-left ${ROW_CLASS}`}
                  onClick={clickEmailHandler}
                  title="Copy my email address"
                  aria-label={`Copy my email address, ${HANDLE} at ${DOMAIN}`}
                >
                  <ContactRow
                    icon={<Mail size={26} aria-hidden="true" class="text-night-300" />}
                    label="Email"
                    detail={
                      <>
                        {HANDLE}
                        <span class="text-white/40"> at </span>
                        {DOMAIN}
                        <span class="text-white/40"> · click to copy</span>
                      </>
                    }
                    action="copy"
                  />
                  {showClipboardBubble() != undefined && (
                    <NotifyBubble offset={{ x: 0, y: -8 }} originEvent={showClipboardBubble()}>
                      <p>Copied to clipboard!</p>
                    </NotifyBubble>
                  )}
                </button>
                <div id="github">
                  <a
                    class={ROW_CLASS}
                    href="https://github.com/Jakob-Strobl"
                    target="_blank"
                    rel="me noopener noreferrer"
                  >
                    <ContactRow
                      icon={<img class="h-9 w-auto" src="/images/Github-octocat.png" alt="" width="257" height="250" />}
                      label="GitHub"
                      detail="Jakob-Strobl"
                      action="external"
                    />
                  </a>
                </div>
                <div id="linkedin">
                  <a
                    class={ROW_CLASS}
                    href="https://www.linkedin.com/in/jakob-strobl"
                    target="_blank"
                    rel="me noopener noreferrer"
                  >
                    <ContactRow
                      icon={
                        <img
                          class="h-7 w-auto select-none"
                          src="/images/LinkedIn.png"
                          alt=""
                          width="733"
                          height="540"
                        />
                      }
                      label="LinkedIn"
                      detail="jakob-strobl"
                      action="external"
                    />
                  </a>
                </div>
              </div>
            </div>
          </Shadow>
        }
      />
    </>
  );
}
