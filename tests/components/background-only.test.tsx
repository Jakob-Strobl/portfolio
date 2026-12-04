// @vitest-environment happy-dom
import { fireEvent, render } from "@solidjs/testing-library";

import { BackgroundOnlyButton, BackgroundOnlyHint, createBackgroundOnly } from "../../src/components/background-only";

function renderBackgroundOnly() {
  const onLeave = vi.fn();
  const followLink = vi.fn();
  const page = render(() => {
    const backgroundOnly = createBackgroundOnly(onLeave);
    return (
      <>
        <div data-testid="page" inert={backgroundOnly.active()}>
          <a href="#experience" onClick={followLink}>
            Experience
          </a>
          <BackgroundOnlyButton onActivate={(way) => backgroundOnly.enter(way)} />
        </div>
        <BackgroundOnlyHint hint={backgroundOnly.hint()} shown={backgroundOnly.hintShown()} />
      </>
    );
  });
  return { page, onLeave, followLink };
}

describe("Showing only the background", () => {
  afterEach(() => delete document.documentElement.dataset.backgroundOnly);

  it("hides the page and its shadows, and says how to bring it back", () => {
    const { page } = renderBackgroundOnly();

    fireEvent.click(page.getByRole("button", { name: "Show only the background" }), { detail: 1 });

    expect(page.getByTestId("page")).toHaveAttribute("inert");
    expect(document.documentElement).toHaveAttribute("data-background-only");
    expect(page.getByRole("status")).toHaveTextContent("Click anywhere to bring back the menu");
  });

  it("brings the page back on the next click, without that click following a link", () => {
    const { page, onLeave, followLink } = renderBackgroundOnly();
    fireEvent.click(page.getByRole("button", { name: "Show only the background" }), { detail: 1 });

    fireEvent.click(page.getByRole("link", { name: "Experience" }));

    expect(followLink).not.toHaveBeenCalled();
    expect(onLeave).toHaveBeenCalledOnce();
    expect(page.getByTestId("page")).not.toHaveAttribute("inert");
    expect(document.documentElement).not.toHaveAttribute("data-background-only");
    expect(page.getByRole("status")).toHaveTextContent("");
  });

  it("asks a keyboard visitor for any key, and comes back on one", () => {
    const { page, onLeave } = renderBackgroundOnly();
    fireEvent.click(page.getByRole("button", { name: "Show only the background" }), { detail: 0 });
    expect(page.getByRole("status")).toHaveTextContent("Press any key to bring back the menu");

    fireEvent.keyDown(document, { key: "Meta", metaKey: true });
    expect(page.getByTestId("page")).toHaveAttribute("inert");

    fireEvent.keyDown(document, { key: "x" });
    expect(onLeave).toHaveBeenCalledOnce();
    expect(page.getByTestId("page")).not.toHaveAttribute("inert");
  });
});
