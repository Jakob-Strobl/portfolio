// @vitest-environment happy-dom
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";

import PageBar from "../../src/components/page-bar";
import Contact from "../../src/routes/contact";
import Experience from "../../src/routes/experience/(experience)";
import Gallery from "../../src/routes/gallery/(gallery)";
import { waitForShadowAnimations } from "../helpers/test-utils";

async function renderAt(path: string, component: () => ReturnType<typeof Experience>) {
  const history = createMemoryHistory();
  history.set({ value: path, replace: false, scroll: false, state: undefined });
  const page = render(() => (
    <MemoryRouter history={history}>
      <Route path={path} component={component} />
    </MemoryRouter>
  ));
  await waitForShadowAnimations();
  return page;
}

describe("Page bar", () => {
  it("jumps between the Experience sections", async () => {
    const page = await renderAt("/experience", Experience);

    const nav = page.getByRole("navigation", { name: "Experience sections" });
    expect([...nav.querySelectorAll("button")].map((button) => button.textContent)).toEqual([
      "Work",
      "Education",
      "Skills",
      "Projects",
    ]);
    for (const id of ["work", "education", "skills", "projects"]) {
      expect(page.container.querySelector(`#${id}[data-page-section="${id}"]`)).toBeInTheDocument();
    }
  });

  it("jumps between the photo collections", async () => {
    const page = await renderAt("/gallery", Gallery);

    const nav = page.getByRole("navigation", { name: "Photo collections" });
    const labels = [...nav.querySelectorAll("button")].map((button) => button.textContent);
    expect(labels).toContain("Seoul");
    for (const section of page.container.querySelectorAll("section[data-page-section]")) {
      expect(section.id).toBe(section.getAttribute("data-page-section"));
    }
    expect(labels).toHaveLength(page.container.querySelectorAll("section[data-page-section]").length);
  });

  it("gives every timeline page the same header", async () => {
    for (const [path, component, title] of [
      ["/experience", Experience, "Experience"],
      ["/gallery", Gallery, "Travel Photography"],
      ["/contact", Contact, "Let's connect"],
    ] as const) {
      const page = await renderAt(path, component);
      const heading = page.getByRole("heading", { level: 1, name: title });
      expect(heading.closest("header")).toHaveClass("page-header");
      page.unmount();
    }
  });

  it("takes the page's title in once it has scrolled under the bar", () => {
    const [shown, setShown] = createSignal(false);
    const page = render(() => (
      <MemoryRouter>
        <Route path="/" component={() => <PageBar title="Experience" titleShown={shown()} />} />
      </MemoryRouter>
    ));

    const title = page.getByRole("button", { name: "Experience, back to top", hidden: true });
    expect(title).toHaveAttribute("tabindex", "-1");
    expect(title.closest("[aria-hidden]")).not.toBeNull();

    setShown(true);
    expect(title).toHaveAttribute("tabindex", "0");
    expect(title.closest("[aria-hidden]")).toBeNull();
    expect(page.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  });

  it("takes the title in on every screen without a nav, and only on wide ones beside a nav", () => {
    const page = render(() => (
      <MemoryRouter>
        <Route
          path="/"
          component={() => (
            <>
              <PageBar title="Let's connect" titleShown />
              <PageBar title="Experience" titleShown>
                <nav aria-label="Sections" />
              </PageBar>
            </>
          )}
        />
      </MemoryRouter>
    ));

    const slot = (name: string) =>
      page.getByRole("button", { name: `${name}, back to top` }).parentElement!.parentElement!;
    expect(slot("Let's connect")).toHaveClass("grid");
    expect(slot("Let's connect")).not.toHaveClass("hidden");
    expect(slot("Experience")).toHaveClass("hidden", "lg:grid");
  });

  it("pins the full-width bar on Contact, like every timeline page", async () => {
    const page = await renderAt("/contact", Contact);

    const home = page.getByRole("link", { name: "Home" });
    expect(home).toHaveAttribute("href", "/");
    const bar = home.parentElement!;
    expect(bar).toHaveClass("sticky");
    expect(bar).not.toHaveClass("w-fit");
  });
});
