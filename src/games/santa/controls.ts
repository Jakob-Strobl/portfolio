import type { MissionInput } from "./game";

export type Direction = "up" | "down" | "left" | "right";

/**
 * What the player is holding, from the keyboard and from touch together. Keys are all or nothing; the touch pad can
 * be leaned on gently. The two buttons are each read once per press.
 */
export type Controls = {
  hold(direction: Direction, down: boolean): void;
  /** Leans the touch pad: each axis from -1 to 1. */
  lean(x: number, y: number): void;
  pressAction(): void;
  /** The smaller second button, for missions that have a use for one. */
  pressSecond(): void;
  /** Lets go of everything, as when the game loses focus mid-stride. */
  releaseAll(): void;
  /** The input for the next step. Taking it uses up any pending button press. */
  read(): MissionInput;
  /** Whether anything is held or pending. */
  isHeld(): boolean;
};

/** Below this much lean, the pad counts as let go. */
const DEAD_ZONE = 0.18;

export function createControls(): Controls {
  const held = new Set<Direction>();
  let leanX = 0;
  let leanY = 0;
  let action = false;
  let second = false;

  return {
    hold(direction, down) {
      if (down) held.add(direction);
      else held.delete(direction);
    },
    lean(x, y) {
      const size = Math.hypot(x, y);
      if (size < DEAD_ZONE) {
        leanX = 0;
        leanY = 0;
      } else {
        const scale = size > 1 ? 1 / size : 1;
        leanX = x * scale;
        leanY = y * scale;
      }
    },
    pressAction: () => void (action = true),
    pressSecond: () => void (second = true),
    releaseAll() {
      held.clear();
      leanX = 0;
      leanY = 0;
      action = false;
      second = false;
    },
    read() {
      let x = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
      let y = (held.has("down") ? 1 : 0) - (held.has("up") ? 1 : 0);
      // A diagonal on the keys is no faster than a straight line.
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      if (x === 0 && y === 0) {
        x = leanX;
        y = leanY;
      }
      const input = { x, y, action, second };
      action = false;
      second = false;
      return input;
    },
    isHeld: () => held.size > 0 || leanX !== 0 || leanY !== 0 || action || second,
  };
}

const DIRECTION_KEYS: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyW: "up",
  KeyS: "down",
  KeyA: "left",
  KeyD: "right",
};
const ACTION_KEYS = new Set(["Space", "Enter", "KeyZ"]);
const SECOND_KEYS = new Set(["KeyX", "KeyB"]);

export type GameCommands = {
  restart(): void;
  toggleSound(): void;
  togglePause(): void;
  /** Any key the game uses was pressed: a moment to wake the speaker, or to take a paused game up again. */
  touched(): void;
  /** A key the game has no use of its own for. Return true if a playtest button took it. */
  other?(code: string): boolean;
};

/**
 * Listens for the game's keys on `target`: arrows or WASD to move, Space (or Enter, Z) for the action button, X (or B)
 * for the second button, R to restart, M for sound, P or Escape to pause. Keys the game uses don't also scroll the page. Returns a function
 * that stops listening.
 */
export function bindGameKeys(target: Window | HTMLElement, controls: Controls, commands: GameCommands) {
  const onKeyDown = (event: Event) => {
    const key = event as KeyboardEvent;
    // Leave the browser's own shortcuts alone.
    if (key.metaKey || key.ctrlKey || key.altKey) return;
    // A button inside the game keeps its own Space and Enter.
    const onButton = key.target instanceof HTMLElement && key.target.closest("button, a") != null;
    const direction = DIRECTION_KEYS[key.code];
    if (direction != null) {
      controls.hold(direction, true);
    } else if (ACTION_KEYS.has(key.code)) {
      if (onButton) return;
      if (!key.repeat) controls.pressAction();
    } else if (SECOND_KEYS.has(key.code)) {
      if (!key.repeat) controls.pressSecond();
    } else if (key.code === "KeyR") {
      if (!key.repeat) commands.restart();
    } else if (key.code === "KeyM") {
      if (!key.repeat) commands.toggleSound();
    } else if (key.code === "KeyP" || key.code === "Escape") {
      if (!key.repeat) commands.togglePause();
      key.preventDefault();
      return;
    } else if (key.repeat || commands.other?.(key.code) !== true) {
      return;
    }
    key.preventDefault();
    commands.touched();
  };
  const onKeyUp = (event: Event) => {
    const direction = DIRECTION_KEYS[(event as KeyboardEvent).code];
    if (direction != null) controls.hold(direction, false);
  };
  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("keyup", onKeyUp);
  return () => {
    target.removeEventListener("keydown", onKeyDown);
    target.removeEventListener("keyup", onKeyUp);
  };
}

/**
 * Calls `onLost` whenever the game can no longer hear the player let go: the window loses focus, the tab is hidden,
 * or focus leaves `root` for somewhere else on the page. Without it a key held through a tab switch would keep Santa
 * walking. Returns a function that stops listening.
 */
export function bindFocusLoss(root: HTMLElement, onLost: () => void) {
  const onHidden = () => {
    if (document.visibilityState === "hidden") onLost();
  };
  const onFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !root.contains(next)) onLost();
  };
  window.addEventListener("blur", onLost);
  window.addEventListener("pagehide", onLost);
  document.addEventListener("visibilitychange", onHidden);
  root.addEventListener("focusout", onFocusOut);
  return () => {
    window.removeEventListener("blur", onLost);
    window.removeEventListener("pagehide", onLost);
    document.removeEventListener("visibilitychange", onHidden);
    root.removeEventListener("focusout", onFocusOut);
  };
}
