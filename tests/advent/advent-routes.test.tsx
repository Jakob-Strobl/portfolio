// @vitest-environment happy-dom
import { MetaProvider } from "@solidjs/meta";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { fireEvent, render } from "@solidjs/testing-library";

import { readFileSync } from "node:fs";

import {
  ADVENT_DAY_COUNT,
  ADVENT_DAYS,
  ADVENT_LATE_DAYS,
  ADVENT_SERIES_CARD_PATH,
  ADVENT_PLAYER_SIZE,
  findAdventDay,
  getAdventCardPath,
  getAdventDayPath,
  getAdventLongDate,
  getAdventPlayPath,
  getAdventWeekday,
  getXPostId,
  getYouTubeVideoId,
  isAdventPlayPath,
  LATEST_ADVENT_DAY,
  UPCOMING_ADVENT_DAYS,
} from "../../src/data/advent-of-building";
import {
  BACKGROUND_PREFERENCES_STORAGE_KEY as BACKGROUND_PREFERENCES_KEY,
  BackgroundProvider,
} from "../../src/providers/background";
import { findSantaMission, SANTA_MISSIONS } from "../../src/games/santa/missions";
import { PLAY_BACKDROP_KEY, playBackdrop } from "../../src/providers/play-backdrop";
import AdventOfBuilding from "../../src/routes/advent-of-building/[[day]]";
import AdventPlay from "../../src/routes/advent-of-building/[day]/play";
import { PAGE_SECTION_ATTRIBUTE } from "../../src/components/page-bar";
import { waitForShadowAnimations } from "../helpers/test-utils";

const OPENED_DAY_KEY = "advent-of-building:opened-day";

function giftState() {
  return articleFor(LATEST_ADVENT_DAY.day)?.getAttribute("data-gift");
}

function articleFor(day: number) {
  return document.querySelector(`#day-${day} article`);
}

async function renderAdvent(route = "/advent-of-building", options: { background?: boolean; meta?: boolean } = {}) {
  const history = createMemoryHistory();
  history.set({ value: route, replace: false, scroll: false, state: undefined });

  const routes = () => (
    <MemoryRouter history={history}>
      <Route path="/advent-of-building/:day?" component={AdventOfBuilding} />
      <Route path="/advent-of-building/:day/play" component={AdventPlay} />
    </MemoryRouter>
  );
  const page = render(() => {
    if (options.background) return <BackgroundProvider>{routes()}</BackgroundProvider>;
    // With a meta provider, the page's tags land in the document's head, as they do on the site.
    if (options.meta) return <MetaProvider>{routes()}</MetaProvider>;
    return routes();
  });
  await waitForShadowAnimations();
  return page;
}

/** The content of a meta tag in the document's head, by `name` or `property`. */
function meta(key: string) {
  return document.head.querySelector(`meta[name="${key}"], meta[property="${key}"]`)?.getAttribute("content");
}

const GAME_DAYS = ADVENT_DAYS.filter((entry) => entry.game != null);

describe("Advent of Building calendar", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the title with In public underneath", async () => {
    const page = await renderAdvent();

    const heading = page.getByRole("heading", { level: 1, name: "Advent of Building" });
    expect(heading.nextElementSibling).toHaveTextContent("In public");
  });

  it("has a Home link in the day bar", async () => {
    const page = await renderAdvent();

    expect(page.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  });

  it("offers every December day in the sticky day bar", async () => {
    const page = await renderAdvent();

    const nav = page.getByRole("navigation", { name: "December days" });
    expect(nav.querySelectorAll("a, button, [role=img]")).toHaveLength(ADVENT_DAY_COUNT);
    for (const entry of ADVENT_DAYS) {
      expect(nav.querySelector(`a[href="/advent-of-building/day-${entry.day}"]`)).toBeInTheDocument();
    }
  });

  it("shows each opened day's title and description inline", async () => {
    const page = await renderAdvent();

    for (const entry of ADVENT_DAYS) {
      const article = page.container.querySelector(`#day-${entry.day} article`);
      expect(article).toHaveTextContent(entry.title);
      expect(article).toHaveTextContent(entry.summary);
    }
  });

  it("hides unrevealed project names behind a spoiler", async () => {
    const page = await renderAdvent();

    for (const entry of ADVENT_DAYS.filter(({ project }) => project == null)) {
      const article = page.container.querySelector(`#day-${entry.day} article`)!;
      const spoiler = [...article.querySelectorAll("[aria-hidden=true]")].find(
        (el) => el.textContent === entry.spoiler,
      );
      expect(spoiler).toHaveClass("blur-[3px]", "select-none");
      expect(article).toHaveTextContent("name revealed later this month");
    }
  });

  it("starts each week in the day bar on a Sunday", async () => {
    const page = await renderAdvent();

    const nav = page.getByRole("navigation", { name: "December days" });
    const tiles = [...nav.querySelectorAll("a, button, [role=img]")];
    const weekStarts = tiles.flatMap((tile, index) => (tile.classList.contains("ml-2") ? [index + 1] : []));
    // The bar keeps calendar order, even while days open late.
    expect(weekStarts).toEqual([6, 13, 20]);
    expect(weekStarts.map(getAdventWeekday)).toEqual(["Sun", "Sun", "Sun"]);
  });

  it("keeps earlier days open and wraps the newest one until it is opened", async () => {
    const page = await renderAdvent();

    for (const entry of ADVENT_DAYS.filter(({ day }) => day !== LATEST_ADVENT_DAY.day)) {
      expect(articleFor(entry.day)).not.toHaveAttribute("data-gift", "wrapped");
    }
    expect(giftState()).toBe("wrapped");
    expect(page.getByText("A new present is ready")).toBeInTheDocument();

    const present = page.getByRole("button", { name: `Open Day ${LATEST_ADVENT_DAY.day}` });
    expect(present.closest("[inert]")).toBeNull();
    fireEvent.click(present);
    expect(giftState()).toBe("opening");
    expect(localStorage.getItem(OPENED_DAY_KEY)).toBe(String(LATEST_ADVENT_DAY.day));

    await new Promise((resolve) => setTimeout(resolve, 800));
    expect(giftState()).toBe("open");
    // The paper folds away and can no longer be reached; the day's content can.
    expect(present.closest("[inert]")).not.toBeNull();
    expect(page.container.querySelector(`#day-${LATEST_ADVENT_DAY.day}-content`)).not.toHaveAttribute("inert");
  });

  it("remembers a present this browser already opened", async () => {
    localStorage.setItem(OPENED_DAY_KEY, String(LATEST_ADVENT_DAY.day));
    await renderAdvent();

    expect(giftState()).toBe("open");
  });

  it("opens the newest present when its permalink is followed", async () => {
    await renderAdvent(`/advent-of-building/day-${LATEST_ADVENT_DAY.day}`);

    await new Promise((resolve) => setTimeout(resolve, 1400));
    expect(giftState()).toBe("open");
  });

  it("runs the days so far oldest first, then tomorrow's card", async () => {
    const page = await renderAdvent();

    const days = page.getByRole("list", { name: "Days so far" });
    const order = [...days.querySelectorAll<HTMLElement>(`[${PAGE_SECTION_ATTRIBUTE}]`)].map((card) => card.id);
    expect(order).toEqual([...ADVENT_DAYS.map(({ day }) => `day-${day}`), `day-${LATEST_ADVENT_DAY.day + 1}`]);

    const next = page.container.querySelector(`#day-${LATEST_ADVENT_DAY.day + 1}[data-advent-door]`);
    expect(next).toHaveTextContent(`Up next · Day ${LATEST_ADVENT_DAY.day + 1}`);
    expect(next).toHaveTextContent(`Opens ${getAdventLongDate(LATEST_ADVENT_DAY.day + 1)}`);
  });

  it("layers the next few days behind tomorrow's card and fans them out", async () => {
    const page = await renderAdvent();

    const stack = page.getByRole("list", { name: "Days to come" });
    const behind = UPCOMING_ADVENT_DAYS.slice(1);
    const layers = [...stack.querySelectorAll<HTMLElement>(".advent-layer")];
    // Nearest first, each one further back peeking out no more than the one in front of it.
    expect(layers.map((layer) => layer.id)).toEqual(behind.map((day) => `day-${day}`));
    const peeks = layers.map((layer) => parseFloat(layer.style.getPropertyValue("--peek")));
    expect(peeks).toEqual([...peeks].sort((a, b) => b - a));
    expect(stack.querySelector(`#day-${behind[0]}`)).toHaveTextContent(
      `Day ${behind[0]}, opens ${getAdventLongDate(behind[0])}`,
    );

    // The count covers every day left, not only the ones in the stack, so the rows trail off.
    const daysLeft = ADVENT_DAY_COUNT - (LATEST_ADVENT_DAY.day + 1);
    const toggle = page.getByRole("button", { name: `Show ${daysLeft} more days to come` });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(stack.closest(".advent-stack")).toHaveAttribute("data-expanded");
    const fades = layers.map((layer) => parseFloat(layer.style.getPropertyValue("--fade")));
    expect(fades).toEqual([...fades].sort((a, b) => b - a));
    expect(fades.at(-1)).toBeLessThan(0.5);
  });

  it("nudges a present that isn't ready instead of opening it", async () => {
    const page = await renderAdvent();
    const next = LATEST_ADVENT_DAY.day + 1;

    const present = page.getByRole("button", { name: new RegExp(`^Day ${next} isn't ready yet`) });
    fireEvent.click(present);
    const card = page.container.querySelector(`#day-${next}`)!;
    expect(card.querySelector(".advent-tile-present")).toHaveClass("advent-nudge");
    const first = card.querySelector("[aria-live]")!.textContent;
    expect(first).toContain(getAdventLongDate(next).split(",")[0]);
    fireEvent.click(present);
    // Trying again gets a different line.
    expect(card.querySelector("[aria-live]")!.textContent).not.toBe(first);
    expect(localStorage.getItem(OPENED_DAY_KEY)).toBeNull();
  });

  it("gives each hidden project its own spoiler and shows revealed ones by name", async () => {
    const page = await renderAdvent();
    const blurredIn = (day: number) =>
      [...page.container.querySelectorAll(`#day-${day} article [aria-hidden=true]`)].find((element) =>
        element.className.includes("blur"),
      );

    const hidden = ADVENT_DAYS.filter(({ project }) => project == null);
    const spoilers = hidden.map((entry) => blurredIn(entry.day)?.textContent);
    expect(spoilers).toEqual(hidden.map(({ spoiler }) => spoiler));
    expect(new Set(spoilers).size).toBeGreaterThan(1);

    for (const entry of ADVENT_DAYS.filter(({ project }) => project != null)) {
      expect(blurredIn(entry.day)).toBeUndefined();
      expect(page.container.querySelector(`#day-${entry.day} article`)).toHaveTextContent(`Project ${entry.project}`);
    }
  });

  it("only shows source links as the embed fallback", async () => {
    const page = await renderAdvent();
    // The newest day's videos are inside its present: open it first.
    fireEvent.click(page.getByRole("button", { name: `Open Day ${LATEST_ADVENT_DAY.day}` }));
    await new Promise((resolve) => setTimeout(resolve, 800));

    expect(page.queryByRole("list", { name: "Sources" })).toBeNull();
    // Without IntersectionObserver the embeds never start, so each slot keeps its fallback link.
    for (const entry of ADVENT_DAYS) {
      for (const video of entry.videos) {
        const link = page.container.querySelector(`#day-${entry.day} a[href="${video.href}"]`);
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
      }
    }
  });

  it("lays out every day the same once opened, its video beside its title", async () => {
    const page = await renderAdvent();
    fireEvent.click(page.getByRole("button", { name: `Open Day ${LATEST_ADVENT_DAY.day}` }));
    await new Promise((resolve) => setTimeout(resolve, 800));

    for (const entry of ADVENT_DAYS) {
      const card = page.container.querySelector(`#day-${entry.day}`)!;
      const media = card.querySelector("[class*='grid-area:media']");
      const title = card.querySelector(`#day-${entry.day}-title`);
      expect(media, `Day ${entry.day} has no video`).not.toBeNull();
      expect(media!.parentElement!.contains(title), `Day ${entry.day}'s video isn't beside its title`).toBe(true);
    }
  });

  it("shows each X post as text beside its video, with no source switcher", async () => {
    const page = await renderAdvent();

    expect(page.queryByRole("group", { name: "Video source" })).toBeNull();
    for (const entry of ADVENT_DAYS) {
      for (const post of entry.videos.filter((video) => video.platform === "x")) {
        const quote = page.container.querySelector(`#day-${entry.day} blockquote[cite="${post.href}"]`);
        expect(quote?.textContent).toBe(post.text);
        const link = quote?.closest("figure")?.querySelector(`a[href="${post.href}"]`);
        expect(link).toHaveTextContent(post.thread ? "Read the thread on X" : "View the post on X");
      }
    }
  });

  it("stacks a day's older clips beside its Short, turned by tabs or a click on a card", async () => {
    const page = await renderAdvent();
    // The newest day shows its video only once its present is opened.
    fireEvent.click(page.getByRole("button", { name: `Open Day ${LATEST_ADVENT_DAY.day}` }));
    await new Promise((resolve) => setTimeout(resolve, 800));

    for (const entry of ADVENT_DAYS.filter((day) => day.clips != null)) {
      const card = page.container.querySelector(`#day-${entry.day}`)!;
      const tablist = card.querySelector(`[role="tablist"][aria-label="${entry.clips!.heading}"]`)!;
      expect(tablist, `Day ${entry.day}'s clip tabs are missing`).not.toBeNull();
      const tabs = [...tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
      const short = entry.videos.find((video) => video.platform === "youtube")!;
      const hrefs = [short.href, ...entry.clips!.videos.map((clip) => clip.href)];
      expect(tabs.map((tab) => tab.textContent)).toEqual([
        `Day ${entry.day}`,
        ...entry.clips!.videos.map((clip) => clip.label),
      ]);

      const front = () => card.querySelector('[role="tabpanel"]')!.querySelector("a[href]")!.getAttribute("href");
      const behind = (place: number) => card.querySelector<HTMLElement>(`[data-stack-place="${place}"] button`)!;

      // The Short is in front, with one card behind it per clip; only the front card has a player.
      expect(front()).toBe(short.href);
      expect(card.querySelectorAll("[data-stack-place] button")).toHaveLength(hrefs.length - 1);

      // A tab brings its video to the front.
      fireEvent.click(tabs[1]);
      expect(tabs[1]).toHaveAttribute("aria-selected", "true");
      expect(front()).toBe(hrefs[1]);
      expect(card).toHaveTextContent(entry.clips!.videos[0].title);

      // Clicking a card behind turns the deck the same way, around the loop: two places back from the second video
      // is the first again when there are three.
      fireEvent.click(behind(hrefs.length - 1));
      expect(front()).toBe(hrefs[0]);
      expect(tabs[0]).toHaveAttribute("aria-selected", "true");
      fireEvent.click(behind(1));
      expect(front()).toBe(hrefs[1]);

      fireEvent.keyDown(tabs[1], { key: "ArrowLeft" });
      expect(front()).toBe(hrefs[0]);
    }
  });

  it("describes a day's video to search engines on its permalink", async () => {
    await renderAdvent("/advent-of-building/day-1");

    const graph = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(
      (script) => JSON.parse(script.textContent ?? "{}")["@graph"] ?? [],
    );
    const video = graph.find((node: { "@type"?: string }) => node["@type"] === "VideoObject");
    expect(video).toMatchObject({
      name: `Day 1: ${ADVENT_DAYS[0].title}`,
      uploadDate: "2026-12-01",
      embedUrl: "https://www.youtube.com/embed/XRalmRAS1DM",
      thumbnailUrl: "https://i.ytimg.com/vi/XRalmRAS1DM/hqdefault.jpg",
    });
  });

  it("opens a day permalink on the full page with that day current", async () => {
    const page = await renderAdvent("/advent-of-building/day-2");

    expect(page.getByRole("list", { name: "Days so far" })).toBeInTheDocument();
    const nav = page.getByRole("navigation", { name: "December days" });
    expect(nav.querySelector('[aria-current="page"]')).toHaveAttribute("href", "/advent-of-building/day-2");
    expect(page.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  });

  it("flashes an opened day's card when the day bar jumps to it, but not on landing", async () => {
    const page = await renderAdvent("/advent-of-building/day-1");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(page.container.querySelector("#day-1")).not.toHaveClass("advent-flash");

    const nav = page.getByRole("navigation", { name: "December days" });
    fireEvent.click(nav.querySelector('a[href="/advent-of-building/day-2"]')!);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(page.container.querySelector("#day-2")).toHaveClass("advent-flash");
  });

  it("goes back to the day already in the URL when the day bar picks it again", async () => {
    const page = await renderAdvent("/advent-of-building/day-1");
    await new Promise((resolve) => setTimeout(resolve, 50));
    const card = page.container.querySelector("#day-1")!;
    const scrollIntoView = vi.spyOn(card, "scrollIntoView");

    const nav = page.getByRole("navigation", { name: "December days" });
    fireEvent.click(nav.querySelector('a[href="/advent-of-building/day-1"]')!);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(scrollIntoView).toHaveBeenCalled();
    expect(card).toHaveClass("advent-flash");
  });

  it("points a visitor seeing Waves at the Tessellation day's own page, and only there", async () => {
    const prompt = /Click to see Tessellation/;
    const promptIn = (page: Awaited<ReturnType<typeof renderAdvent>>) =>
      page.queryByRole("link", { name: prompt, hidden: true });

    localStorage.setItem(BACKGROUND_PREFERENCES_KEY, JSON.stringify({ effect: "waves" }));
    let page = await renderAdvent("/advent-of-building", { background: true });
    const link = promptIn(page);
    expect(link).toHaveAttribute("href", "/advent-of-building/day-3");
    expect(page.container.querySelector("#day-3")?.contains(link)).toBe(true);
    page.unmount();

    // Already on its page, where Tessellation is showing.
    page = await renderAdvent("/advent-of-building/day-3", { background: true });
    expect(promptIn(page)).toBeNull();
    page.unmount();

    localStorage.setItem(BACKGROUND_PREFERENCES_KEY, JSON.stringify({ effect: "tessellation" }));
    page = await renderAdvent("/advent-of-building", { background: true });
    expect(promptIn(page)).toBeNull();
    page.unmount();
  });

  it("reports unpublished and unknown days as unavailable", async () => {
    for (const route of ["/advent-of-building/day-25", "/advent-of-building/nope"]) {
      const page = await renderAdvent(route);
      expect(page.getByRole("heading", { level: 1, name: "This door isn’t open yet" })).toBeInTheDocument();
      expect(page.getByRole("link", { name: "See the calendar" })).toHaveAttribute("href", "/advent-of-building");
      // A short page: Home sits right above its card instead of pinned to the top.
      const bar = page.getByRole("link", { name: "Home" }).parentElement!;
      expect(bar).not.toHaveClass("sticky");
      expect(bar).toHaveClass("w-fit");
      page.unmount();
    }
  });
});

describe("Advent game days", () => {
  beforeEach(() => localStorage.clear());

  it("has Reindeer Roundup on Day 5, for good", () => {
    // Day 5's page and its game-only page name this mission in the data, not "the newest one".
    expect(findAdventDay("day-5")?.game).toEqual({ mission: "reindeer-roundup" });
    expect(findSantaMission("reindeer-roundup")?.title).toBe("Reindeer Roundup");
    expect(GAME_DAYS.length).toBeGreaterThan(0);
    for (const entry of GAME_DAYS) {
      expect(SANTA_MISSIONS.map(({ id }) => id)).toContain(entry.game!.mission);
    }
    // No two days share a mission: each day's link opens its own.
    expect(new Set(GAME_DAYS.map((entry) => entry.game!.mission)).size).toBe(GAME_DAYS.length);
  });

  it("puts the game in its day's card, with how to play and a link to the game on its own", async () => {
    for (const entry of GAME_DAYS) {
      localStorage.setItem(OPENED_DAY_KEY, String(LATEST_ADVENT_DAY.day));
      const page = await renderAdvent();
      const card = page.container.querySelector(`#day-${entry.day}`)!;
      const mission = findSantaMission(entry.game!.mission)!;

      const media = card.querySelector("[class*='grid-area:media']")!;
      // Without IntersectionObserver the game never loads, so its stand-in links to the game's own page.
      const links = [...media.querySelectorAll<HTMLAnchorElement>(`a[href="${getAdventPlayPath(entry.day)}"]`)];
      expect(links.map((link) => link.textContent)).toEqual([`Play ${mission.title}`, "Open the game on its own"]);
      for (const line of mission.howTo) expect(card).toHaveTextContent(line);
      page.unmount();
    }
  });

  it("frames the game in a post on X from the day's own link: a player card", async () => {
    for (const entry of GAME_DAYS) {
      const page = await renderAdvent(getAdventDayPath(entry.day), { meta: true });
      const play = `https://jstrobl.dev/advent-of-building/day-${entry.day}/play`;

      expect(meta("twitter:card")).toBe("player");
      expect(meta("twitter:player")).toBe(play);
      // The account the posts go out from, the same one the day's X post will be on.
      expect(meta("twitter:site")).toBe("@jstroblll");
      expect(meta("twitter:player:width")).toBe(String(ADVENT_PLAYER_SIZE.width));
      expect(meta("twitter:player:height")).toBe(String(ADVENT_PLAYER_SIZE.height));
      // The image shows wherever the frame can't, and in every other app's preview.
      const card = `https://jstrobl.dev${getAdventCardPath(entry.day)}`;
      expect(meta("twitter:image")).toBe(card);
      expect(meta("og:image")).toBe(card);
      expect(meta("og:url")).toBe(`https://jstrobl.dev/advent-of-building/day-${entry.day}`);
      expect(meta("twitter:title")).toBe(`Day ${entry.day}: ${entry.title} | Advent of Building`);
      expect(meta("twitter:description")).toBe(entry.summary);
      expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
        "href",
        `https://jstrobl.dev/advent-of-building/day-${entry.day}`,
      );
      page.unmount();
    }
  });

  it("keeps the large image card on days that are videos, and on the series page", async () => {
    for (const route of ["/advent-of-building/day-1", "/advent-of-building"]) {
      const page = await renderAdvent(route, { meta: true });
      expect(meta("twitter:card")).toBe("summary_large_image");
      expect(meta("twitter:player")).toBeUndefined();
      page.unmount();
    }
  });

  it("describes the game to search engines on its day's page", async () => {
    await renderAdvent("/advent-of-building/day-5");

    const graph = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(
      (script) => JSON.parse(script.textContent ?? "{}")["@graph"] ?? [],
    );
    const game = graph.find((node: { "@type"?: string }) => node["@type"] === "VideoGame");
    expect(game).toMatchObject({
      name: "Reindeer Roundup",
      url: "https://jstrobl.dev/advent-of-building/day-5",
      playMode: "SinglePlayer",
    });
  });

  it("opens the game on its own when its URL is opened directly, pointing search at the day's page", async () => {
    const page = await renderAdvent("/advent-of-building/day-5/play", { meta: true });

    expect(page.getByRole("heading", { level: 1, name: "Reindeer Roundup" })).toBeInTheDocument();
    // Nothing of the calendar around it.
    expect(page.queryByRole("navigation", { name: "December days" })).toBeNull();
    expect(page.queryByRole("list", { name: "Days so far" })).toBeNull();
    const back = page.getByRole("link", { name: "Day 5 of Advent of Building" });
    expect(back).toHaveAttribute("href", "/advent-of-building/day-5");
    // Out of whatever frame it is embedded in.
    expect(back).toHaveAttribute("target", "_top");
    // It wears the day's tile and the calendar's name, with a string of lights under the bar for show.
    expect(back).toHaveTextContent(/^5\s*Advent of Building$/);
    const lights = page.container.querySelector(".advent-garland")!;
    expect(lights).toHaveAttribute("aria-hidden", "true");
    expect(lights.querySelectorAll(".advent-light").length).toBeGreaterThan(6);

    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://jstrobl.dev/advent-of-building/day-5",
    );
    expect(meta("twitter:card")).toBe("player");
    expect(meta("twitter:player")).toBe("https://jstrobl.dev/advent-of-building/day-5/play");
  });

  it("shows the site's background behind the game on its own, with a switch that is remembered", async () => {
    const page = await renderAdvent("/advent-of-building/day-5/play");
    const frame = page.container.querySelector("[data-backdrop]")!;
    // On unless switched off, with the way back to the site beside the way back to the day.
    expect(frame).toHaveAttribute("data-backdrop", "on");
    expect(playBackdrop()).toBe(true);
    const home = page.getByRole("link", { name: "jstrobl.dev" });
    expect(home).toHaveAttribute("href", "/");
    expect(home).toHaveAttribute("target", "_top");

    const toggle = page.getByRole("button", { name: "Background on" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).toHaveAttribute("title", "Moving background: on");
    fireEvent.click(toggle);
    expect(frame).toHaveAttribute("data-backdrop", "off");
    expect(page.getByRole("button", { name: "Background off" })).toHaveAttribute("aria-pressed", "false");
    expect(localStorage.getItem(PLAY_BACKDROP_KEY)).toBe("off");
    page.unmount();

    // The next visit remembers.
    const again = await renderAdvent("/advent-of-building/day-5/play");
    expect(again.container.querySelector("[data-backdrop]")).toHaveAttribute("data-backdrop", "off");
    fireEvent.click(again.getByRole("button", { name: "Background off" }));
    expect(localStorage.getItem(PLAY_BACKDROP_KEY)).toBe("on");
    again.unmount();
    localStorage.removeItem(PLAY_BACKDROP_KEY);
  });

  it("leaves the background off for a visitor who has asked for less motion, until they switch it on", async () => {
    const matchMedia = vi
      .spyOn(window, "matchMedia")
      .mockImplementation(
        (query) => ({ matches: query.includes("prefers-reduced-motion"), media: query }) as MediaQueryList,
      );
    const page = await renderAdvent("/advent-of-building/day-5/play");
    expect(page.container.querySelector("[data-backdrop]")).toHaveAttribute("data-backdrop", "off");
    fireEvent.click(page.getByRole("button", { name: "Background off" }));
    expect(page.container.querySelector("[data-backdrop]")).toHaveAttribute("data-backdrop", "on");
    page.unmount();
    matchMedia.mockRestore();
    localStorage.removeItem(PLAY_BACKDROP_KEY);
  });

  it("has no game-only page for a day without a game, or for a day that isn't out", async () => {
    for (const route of ["/advent-of-building/day-1/play", "/advent-of-building/day-25/play"]) {
      const page = await renderAdvent(route, { meta: true });
      expect(page.getByRole("heading", { level: 1, name: "There’s no game behind this door" })).toBeInTheDocument();
      expect(meta("robots")).toBe("noindex, follow");
      expect(meta("twitter:player")).toBeUndefined();
      page.unmount();
    }
  });

  it("tells a game-only path from every other page", () => {
    expect(getAdventPlayPath(5)).toBe("/advent-of-building/day-5/play");
    expect(isAdventPlayPath("/advent-of-building/day-5/play")).toBe(true);
    expect(isAdventPlayPath("/advent-of-building/day-5/play/")).toBe(true);
    expect(isAdventPlayPath("/advent-of-building/day-5")).toBe(false);
    expect(isAdventPlayPath("/advent-of-building")).toBe(false);
    expect(isAdventPlayPath("/play")).toBe(false);
  });
});

describe("Advent data", () => {
  it("gives every day one YouTube Short and one X post, or a still or a game while they're on the way", () => {
    for (const entry of ADVENT_DAYS) {
      if (entry.videos.length === 0) {
        // A game is its day, so it can go up before its posts: the post links to it.
        expect(entry.still ?? entry.game, `Day ${entry.day} has no posts, no still and no game`).toBeDefined();
        continue;
      }
      const shorts = entry.videos.filter((video) => video.platform === "youtube");
      const posts = entry.videos.filter((video) => video.platform === "x");
      expect(shorts, `Day ${entry.day} needs one YouTube Short`).toHaveLength(1);
      expect(posts, `Day ${entry.day} needs one X post`).toHaveLength(1);
      expect(shorts[0].href).toMatch(/^https:\/\/youtube\.com\/shorts\/[\w-]{11}$/);
      expect(posts[0].href).toMatch(/^https:\/\/x\.com\/\w+\/status\/\d+$/);
      expect(posts[0].text?.trim(), `Day ${entry.day} needs its X post's text`).toBeTruthy();
    }
  });

  it("writes each older clip as a YouTube Short with its title and a short tab label", () => {
    for (const entry of ADVENT_DAYS) {
      for (const clip of entry.clips?.videos ?? []) {
        expect(clip.href).toMatch(/^https:\/\/youtube\.com\/shorts\/[\w-]{11}$/);
        expect(clip.title.trim(), `a Day ${entry.day} clip needs its title`).toBeTruthy();
        expect(clip.title, "titles drop the video's hashtags").not.toMatch(/#/);
        expect(clip.label.length, `"${clip.label}" is too long for its tab`).toBeLessThanOrEqual(11);
      }
    }
  });

  it("gives every published day, and the series, a 1200x630 link preview card", () => {
    // A PNG's width and height sit in its IHDR chunk, 16 bytes in.
    const size = (path: string) => {
      const png = readFileSync(`public${path}`);
      return [png.readUInt32BE(16), png.readUInt32BE(20)];
    };
    for (const entry of ADVENT_DAYS)
      expect(size(getAdventCardPath(entry.day)), `Day ${entry.day}`).toEqual([1200, 630]);
    expect(size(ADVENT_SERIES_CARD_PATH)).toEqual([1200, 630]);
  });

  it("matches day segments to published days", () => {
    expect(findAdventDay("day-1")?.title).toBe("Voxel terrain study: blocky to natural");
    expect(findAdventDay("day-01")?.day).toBe(1);
    expect(findAdventDay("day-24")).toBeUndefined();
    expect(findAdventDay("1")).toBeUndefined();
    expect(findAdventDay(undefined)).toBeUndefined();
  });

  it("dates days in December 2026", () => {
    expect(getAdventWeekday(1)).toBe("Tue");
    expect(getAdventWeekday(25)).toBe("Fri");
  });

  it("opens the late days a day after their number, until the series catches up", () => {
    const { from, until } = ADVENT_LATE_DAYS;
    expect(getAdventLongDate(from - 1)).toBe(`${getAdventLongDate(from - 1).split(",")[0]}, December ${from - 1}`);
    expect(getAdventLongDate(5)).toBe("Sunday, December 6");
    expect(getAdventLongDate(until - 1)).toBe(getAdventLongDate(until));
    expect(getAdventLongDate(until)).toMatch(new RegExp(`December ${until}$`));
    expect(getAdventLongDate(25)).toBe("Friday, December 25");
  });

  it("reads embed ids from platform links", () => {
    expect(getYouTubeVideoId("https://youtube.com/shorts/XRalmRAS1DM")).toBe("XRalmRAS1DM");
    expect(getYouTubeVideoId("https://www.youtube.com/watch?v=Pz0mMMAXMWs")).toBe("Pz0mMMAXMWs");
    expect(getXPostId("https://x.com/jstroblll/status/2127973156782493938")).toBe("2127973156782493938");
    expect(getXPostId("not a url")).toBeUndefined();
  });
});
