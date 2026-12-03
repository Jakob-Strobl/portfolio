// @vitest-environment happy-dom

import { render } from "@solidjs/testing-library";
import { createSignal, For, Show } from "solid-js";

import Shadow from "../../src/components/shadow/shadow";
import Umbra, { setState, state } from "../../src/components/shadow/umbra";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe("Shadow entrance lifecycle", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
    setState({ shadows: [], removedShadows: [] });
  });

  afterEach(() => {
    setState({ shadows: [], removedShadows: [] });
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  test("waits for the detached renderer's real transition end before becoming warm", async () => {
    const page = render(() => <Shadow warmupDelayMs={125}>Independent source</Shadow>);
    const source = page.container.querySelector<HTMLElement>("[data-shadow]")!;
    state.shadows[0].setVisible(true);

    expect(state.shadows[0].shadowState()).toBe("fade-in");
    expect(source.style.opacity).toBe("0");

    await vi.advanceTimersByTimeAsync(34);
    await vi.advanceTimersByTimeAsync(125);
    expect(state.shadows[0].shadowState()).toBe("mounted");
    expect(source.style.opacity).toBe("100");

    await vi.advanceTimersByTimeAsync(1000);
    expect(state.shadows[0].shadowState()).toBe("mounted");
  });

  test("does not duplicate or restart source timers when the detached renderer remounts", async () => {
    const [showRenderer, setShowRenderer] = createSignal(true);
    render(() => (
      <>
        <Show when={showRenderer()}>
          <Umbra />
        </Show>
        <Shadow warmupDelayMs={125}>Stable source</Shadow>
      </>
    ));
    state.shadows[0].setVisible(true);

    await vi.advanceTimersByTimeAsync(34);
    expect(vi.getTimerCount()).toBe(1);

    setShowRenderer(false);
    setShowRenderer(true);
    expect(vi.getTimerCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(125);
    expect(state.shadows[0].shadowState()).toBe("mounted");
    expect(vi.getTimerCount()).toBe(0);

    const detached = document.querySelector<HTMLElement>("div[style*='translate3d']")!;
    const transitionEnd = new Event("transitionend", { bubbles: true });
    Object.defineProperty(transitionEnd, "propertyName", { value: "transform" });
    detached.dispatchEvent(transitionEnd);
    expect(state.shadows[0].shadowState()).toBe("warm");
  });

  test("preserves staggered entrances after a hydrated menu removal and suspended route gap", async () => {
    const [route, setRoute] = createSignal<"menu" | "loading" | "experience">("menu");
    const page = render(() => (
      <>
        <Umbra />
        <Show when={route() === "menu"}>
          <Shadow warmupDelayMs={0}>Menu</Shadow>
        </Show>
        <Show when={route() === "experience"}>
          <Shadow warmupDelayMs={125}>Level Up</Shadow>
          <Shadow warmupDelayMs={250}>Cox Automotive</Shadow>
          <Shadow warmupDelayMs={375}>University of Pittsburgh</Shadow>
        </Show>
      </>
    ));
    state.shadows[0].setVisible(true);

    await vi.advanceTimersByTimeAsync(34);
    expect(state.shadows[0].shadowState()).toBe("mounted");

    setRoute("loading");
    await vi.runAllTicks();
    expect(state.shadows).toHaveLength(0);
    expect(state.removedShadows).toHaveLength(0);

    setRoute("experience");
    const sources = Array.from(page.container.querySelectorAll<HTMLElement>("[data-shadow]"));
    state.shadows.forEach((shadow) => shadow.setVisible(true));
    expect(state.shadows.map((shadow) => shadow.shadowState())).toEqual(["fade-in", "fade-in", "fade-in"]);
    expect(sources.map((source) => source.style.opacity)).toEqual(["0", "0", "0"]);

    await vi.advanceTimersByTimeAsync(34);
    await vi.advanceTimersByTimeAsync(125);
    expect(state.shadows.map((shadow) => shadow.shadowState())).toEqual(["mounted", "fade-in", "fade-in"]);
    expect(sources.map((source) => source.style.opacity)).toEqual(["100", "0", "0"]);

    await vi.advanceTimersByTimeAsync(125);
    expect(state.shadows.map((shadow) => shadow.shadowState())).toEqual(["mounted", "mounted", "fade-in"]);

    await vi.advanceTimersByTimeAsync(125);
    expect(state.shadows.map((shadow) => shadow.shadowState())).toEqual(["mounted", "mounted", "mounted"]);
  });

  test("grows the next page's first shadow out of the old page's top shadow, whatever order it unmounted in", async () => {
    // Each card sits at the page height written in its text, so the list's top card is the 100 one.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const top = Number(this.textContent?.match(/\d+/)?.[0] ?? 0);
      return { x: 0, y: top, left: 0, top, width: 200, height: 80, right: 200, bottom: top + 80 } as DOMRect;
    });
    const [route, setRoute] = createSignal<"days" | "menu">("days");
    render(() => (
      <>
        <Show when={route() === "days"}>
          {/* A <For> disposes its rows top-down, the opposite of the order addShadow assumes. */}
          <For each={[100, 500, 900]}>{(top) => <Shadow warmupDelayMs={0}>Card {top}</Shadow>}</For>
        </Show>
        <Show when={route() === "menu"}>
          <Shadow warmupDelayMs={0}>Menu 40</Shadow>
        </Show>
      </>
    ));

    setRoute("menu");

    expect(state.shadows).toHaveLength(1);
    expect(state.shadows[0].origin.position.y).toBe(100);
  });
});
