import ArrowUpRight from "lucide-solid/icons/arrow-up-right";
import Check from "lucide-solid/icons/check";
import Copy from "lucide-solid/icons/copy";
import Mail from "lucide-solid/icons/mail";
import { A } from "@solidjs/router";
import { createSignal, onCleanup } from "solid-js";
import type { JSX } from "solid-js";

import { copyToClipboard } from "../actions/clipboard-actions";
import { CARD_CONTENT_DELAY_MS, cardEntranceDelay } from "../components/shadow/entrance";
import Shadow from "../components/shadow/shadow";
import TimelineLayout from "../layouts/timeline-layout";
import Seo from "~/components/seo";
import { ADVENT_PATH } from "~/data/advent-of-building";

const HANDLE = "hey";
const DOMAIN = "jstrobl.dev";

const LABEL_CLASS = "text-sm font-semibold tracking-[0.16em] text-white/65 uppercase";

const ROW_CLASS =
  "group flex items-center gap-4 rounded-xl border border-white/10 bg-white/3 px-4 py-3.5 transition-colors duration-300 hover:border-night-300/50 hover:bg-white/6 focus-visible:outline-2 focus-visible:outline-night-300";

/** How long the email row says "Copied" before it offers to copy again. */
const COPIED_MS = 2400;

/**
 * One way to reach me: an icon, the place, where to find me there, and what clicking does: an arrow where it leaves
 * the site, or "Copy", which turns to "Copied" once it has.
 */
function ContactRow(props: {
  icon: JSX.Element;
  label: string;
  detail: JSX.Element;
  action: "external" | "copy";
  copied?: boolean;
}) {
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
        <span
          aria-hidden="true"
          class="flex shrink-0 items-center gap-1.5 text-sm font-medium transition-colors duration-300"
          classList={{
            "text-white/50 group-hover:text-night-300": !props.copied,
            "text-xmas-pine": props.copied === true,
          }}
        >
          {props.copied ? <Check size={16} /> : <Copy size={16} />}
          {/* Beside the narrower two-column layout, the icon alone, so the address keeps its room. */}
          <span class="md:max-lg:hidden">{props.copied ? "Copied" : "Copy"}</span>
        </span>
      )}
    </>
  );
}

export default function Contact() {
  const [copied, setCopied] = createSignal(false);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(copiedTimer));

  const clickEmailHandler = async () => {
    const successful = await copyToClipboard(`${HANDLE + "@"}${DOMAIN}`);
    if (successful) {
      setCopied(true);
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => setCopied(false), COPIED_MS);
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
          <Shadow
            warmupDelayMs={cardEntranceDelay(0)}
            contentFadeInDelayMs={CARD_CONTENT_DELAY_MS}
            paddingOverride="p-5 sm:p-8"
          >
            {/* On phones the ways to reach me come right after the hello; on wider screens they sit beside the rest. */}
            <div class="grid gap-y-8 text-base leading-7 text-white/80 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:gap-x-10 md:text-lg md:leading-8">
              {/* The photo sits beside the hello; on phones the paragraph runs full width below them. */}
              <div class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-4 border-b border-white/10 pb-8 sm:gap-x-7 md:col-span-2">
                <img
                  class="size-20 shrink-0 rounded-full object-cover ring-1 ring-night-300/40 sm:row-span-2 sm:size-28"
                  src="/images/jakob-strobl.webp"
                  alt="Jakob Strobl"
                  width="240"
                  height="240"
                />
                <h2 class="text-2xl leading-tight font-medium text-white sm:self-end sm:text-3xl">Hi, I'm Jakob.</h2>
                <p class="col-span-2 max-w-prose sm:col-span-1 sm:col-start-2 sm:self-start">
                  I co-founded {/* In Level Up's own orange. */}
                  <a
                    href="https://lvlup.software"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="font-medium text-kiln underline decoration-kiln/40 underline-offset-4 transition-[text-decoration-color,text-shadow] duration-300 [text-shadow:0_0_0.5rem_rgb(242_128_76/0.3)] hover:decoration-kiln hover:[text-shadow:0_0_0.6rem_rgb(242_128_76/0.55)]"
                  >
                    Level Up Software
                  </a>
                  , where I'm the visual half: I design interactive design languages and connect software with the
                  people using it.
                </p>
              </div>
              {/* A column of its own: a line down its side, and a label level with the one beside it. */}
              <div class="flex flex-col gap-3 md:col-start-2 md:row-start-2 md:border-l md:border-white/10 md:pl-10">
                <h2 class={LABEL_CLASS}>Get in touch</h2>
                <p>
                  If you're looking for a product-minded developer with a sharp eye for UI/UX, who designs and builds
                  polished, intuitive interfaces,{" "}
                  <span class="font-medium whitespace-nowrap text-night-300">let's talk.</span>
                </p>
                <div class="mt-1 flex flex-col gap-3">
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
                        </>
                      }
                      action="copy"
                      copied={copied()}
                    />
                  </button>
                  <span role="status" class="sr-only">
                    {copied() ? "Email address copied" : ""}
                  </span>
                  <div id="github">
                    <a
                      class={ROW_CLASS}
                      href="https://github.com/Jakob-Strobl"
                      target="_blank"
                      rel="me noopener noreferrer"
                    >
                      <ContactRow
                        icon={
                          <img class="h-9 w-auto" src="/images/Github-octocat.png" alt="" width="257" height="250" />
                        }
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
              <div class="flex flex-col gap-8 md:col-start-1 md:row-start-2">
                <section class="flex flex-col gap-3">
                  <h2 class={LABEL_CLASS}>What I build</h2>
                  <p>
                    I build <span class="font-medium text-night-300">privacy-first</span> web apps that push back on the
                    dark patterns of the web. I also make games, AI benchmarks and simulations, and dev tools, on my own
                    and at work.
                  </p>
                  <p>
                    A lot of it happens in public, like {/* In Advent of Building's own gold. */}
                    <A
                      href={ADVENT_PATH}
                      class="font-medium whitespace-nowrap text-xmas-gold-soft underline decoration-xmas-gold/50 underline-offset-4 transition-[text-decoration-color,text-shadow] duration-300 [text-shadow:0_0_0.5rem_rgb(243_210_126/0.35)] hover:decoration-xmas-gold hover:[text-shadow:0_0_0.6rem_rgb(243_210_126/0.6)]"
                    >
                      Advent of Building
                    </A>
                    .
                  </p>
                </section>
                <section class="flex flex-col gap-3">
                  <h2 class={LABEL_CLASS}>How I build</h2>
                  <p>
                    I'm at home anywhere from low-level systems to modern frontends. Day to day, that's TypeScript,
                    Rust, and Cloudflare. Svelte and Solid are my favorite frameworks, and I've worked professionally in
                    React and StencilJS. My roots are in compilers, game development, and systems programming.
                  </p>
                </section>
              </div>
            </div>
          </Shadow>
        }
      />
    </>
  );
}
