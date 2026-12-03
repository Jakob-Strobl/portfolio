// @vitest-environment happy-dom
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { render } from "@solidjs/testing-library";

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
      "Experience",
      "Education",
      "Skills",
      "Projects",
    ]);
    for (const id of ["experience", "education", "skills", "projects"]) {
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

  it("puts Home right above the Contact card instead of pinning it", async () => {
    const page = await renderAt("/contact", Contact);

    const home = page.getByRole("link", { name: "Home" });
    expect(home).toHaveAttribute("href", "/");
    const bar = home.parentElement!;
    expect(bar).not.toHaveClass("sticky");
    expect(bar.nextElementSibling).toHaveTextContent("Let's connect");
  });
});
