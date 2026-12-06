// @vitest-environment happy-dom
import { bindFocusLoss, bindGameKeys, createControls } from "../../src/games/santa/controls";

function key(target: EventTarget, type: "keydown" | "keyup", code: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

function commands() {
  return { restart: vi.fn(), toggleSound: vi.fn(), togglePause: vi.fn(), touched: vi.fn(), other: vi.fn(() => false) };
}

describe("Santa game controls", () => {
  it("walks at full speed on the keys, and no faster on a diagonal", () => {
    const controls = createControls();
    controls.hold("right", true);
    expect(controls.read()).toEqual({ x: 1, y: 0, action: false, second: false });

    controls.hold("up", true);
    const diagonal = controls.read();
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1);
    expect(diagonal.y).toBeLessThan(0);

    controls.hold("left", true);
    expect(controls.read().x).toBe(0);
  });

  it("lets the touch pad be leaned gently, with a dead zone in the middle", () => {
    const controls = createControls();
    controls.lean(0.5, 0);
    expect(controls.read().x).toBe(0.5);
    controls.lean(0.1, 0.05);
    expect(controls.read()).toMatchObject({ x: 0, y: 0 });
    controls.lean(3, 4);
    const full = controls.read();
    expect(Math.hypot(full.x, full.y)).toBeCloseTo(1);
  });

  it("rings the bell once per press", () => {
    const controls = createControls();
    controls.pressAction();
    expect(controls.read().action).toBe(true);
    expect(controls.read().action).toBe(false);
  });

  it("lets go of everything at once", () => {
    const controls = createControls();
    controls.hold("down", true);
    controls.lean(1, 0);
    controls.pressAction();
    expect(controls.isHeld()).toBe(true);

    controls.releaseAll();
    expect(controls.isHeld()).toBe(false);
    expect(controls.read()).toEqual({ x: 0, y: 0, action: false, second: false });
  });
});

describe("Santa game keys", () => {
  it("moves on arrows and WASD, and keeps those keys from scrolling the page", () => {
    const root = document.createElement("div");
    const controls = createControls();
    const stop = bindGameKeys(root, controls, commands());

    expect(key(root, "keydown", "ArrowDown").defaultPrevented).toBe(true);
    expect(controls.read().y).toBe(1);
    key(root, "keyup", "ArrowDown");
    key(root, "keydown", "KeyA");
    expect(controls.read()).toMatchObject({ x: -1, y: 0 });
    expect(key(root, "keydown", "Space").defaultPrevented).toBe(true);
    expect(controls.read().action).toBe(true);
    // X is the second button, read once like the first.
    expect(key(root, "keydown", "KeyX").defaultPrevented).toBe(true);
    expect(controls.read()).toMatchObject({ action: false, second: true });
    expect(controls.read().second).toBe(false);

    stop();
    key(root, "keyup", "KeyA");
    key(root, "keydown", "ArrowUp");
    // Unbound: the held key stays as it was, and new ones are not heard.
    expect(controls.read()).toMatchObject({ x: -1, y: 0 });
  });

  it("does not ring again while Space is held, and leaves browser shortcuts alone", () => {
    const root = document.createElement("div");
    const controls = createControls();
    const game = commands();
    bindGameKeys(root, controls, game);

    key(root, "keydown", "Space");
    controls.read();
    key(root, "keydown", "Space", { repeat: true });
    expect(controls.read().action).toBe(false);

    expect(key(root, "keydown", "KeyR", { metaKey: true }).defaultPrevented).toBe(false);
    expect(game.restart).not.toHaveBeenCalled();
    expect(key(root, "keydown", "KeyT").defaultPrevented).toBe(false);
  });

  it("restarts on R, toggles sound on M and pauses on P or Escape", () => {
    const root = document.createElement("div");
    const game = commands();
    bindGameKeys(root, createControls(), game);

    key(root, "keydown", "KeyR");
    key(root, "keydown", "KeyM");
    key(root, "keydown", "KeyP");
    key(root, "keydown", "Escape");
    expect(game.restart).toHaveBeenCalledTimes(1);
    expect(game.toggleSound).toHaveBeenCalledTimes(1);
    expect(game.togglePause).toHaveBeenCalledTimes(2);
  });

  it("leaves Space to a focused button inside the game", () => {
    const root = document.createElement("div");
    const button = root.appendChild(document.createElement("button"));
    const controls = createControls();
    bindGameKeys(root, controls, commands());

    expect(key(button, "keydown", "Space").defaultPrevented).toBe(false);
    expect(controls.read().action).toBe(false);
    // Arrows still steer from there.
    key(button, "keydown", "ArrowLeft");
    expect(controls.read().x).toBe(-1);
  });

  it("offers playtest keys only what the game has no use for", () => {
    const root = document.createElement("div");
    const game = commands();
    game.other.mockReturnValue(true);
    bindGameKeys(root, createControls(), game);

    expect(key(root, "keydown", "KeyC").defaultPrevented).toBe(true);
    expect(game.other).toHaveBeenCalledWith("KeyC");
    key(root, "keydown", "ArrowUp");
    expect(game.other).toHaveBeenCalledTimes(1);
  });
});

describe("Santa game focus", () => {
  function held() {
    const root = document.body.appendChild(document.createElement("div"));
    root.tabIndex = 0;
    const controls = createControls();
    bindGameKeys(root, controls, commands());
    const lost = vi.fn(() => controls.releaseAll());
    const stop = bindFocusLoss(root, lost);
    key(root, "keydown", "ArrowRight");
    expect(controls.isHeld()).toBe(true);
    return { root, controls, lost, stop };
  }

  it("releases a held key when the window loses focus", () => {
    const { controls, lost } = held();
    window.dispatchEvent(new Event("blur"));

    expect(lost).toHaveBeenCalledTimes(1);
    expect(controls.read()).toEqual({ x: 0, y: 0, action: false, second: false });
  });

  it("releases when the tab is hidden, but not when it comes back", () => {
    const { controls, lost } = held();
    const visibility = vi.spyOn(document, "visibilityState", "get");
    visibility.mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(controls.isHeld()).toBe(false);

    visibility.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(lost).toHaveBeenCalledTimes(1);
    visibility.mockRestore();
  });

  it("releases when focus leaves the game for elsewhere on the page, not when it moves within it", () => {
    const { root, controls, lost } = held();
    const inside = root.appendChild(document.createElement("button"));
    const outside = document.body.appendChild(document.createElement("button"));

    root.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: inside }));
    expect(lost).not.toHaveBeenCalled();
    expect(controls.isHeld()).toBe(true);

    root.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: outside }));
    expect(lost).toHaveBeenCalledTimes(1);
    expect(controls.isHeld()).toBe(false);
  });

  it("stops listening once unbound", () => {
    const { lost, stop } = held();
    stop();
    window.dispatchEvent(new Event("blur"));
    expect(lost).not.toHaveBeenCalled();
  });
});
