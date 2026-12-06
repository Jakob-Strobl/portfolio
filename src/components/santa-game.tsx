import ArrowLeftRight from "lucide-solid/icons/arrow-left-right";
import Bell from "lucide-solid/icons/bell";
import Carrot from "lucide-solid/icons/carrot";
import Gamepad2 from "lucide-solid/icons/gamepad-2";
import Lightbulb from "lucide-solid/icons/lightbulb";
import Menu from "lucide-solid/icons/menu";
import RotateCcw from "lucide-solid/icons/rotate-ccw";
import Volume1 from "lucide-solid/icons/volume-1";
import Volume2 from "lucide-solid/icons/volume-2";
import VolumeX from "lucide-solid/icons/volume-x";
import { createEffect, createSignal, Match, on, onCleanup, onMount, Show, Switch } from "solid-js";

import { createSpeaker } from "~/games/santa/audio";
import { bindFocusLoss, bindGameKeys, createControls } from "~/games/santa/controls";
import { createHandheld, soundState } from "~/games/santa/handheld";
import { findSantaMission, type SantaMissionId } from "~/games/santa/missions";
import { paintScreen, SCREEN_HEIGHT, SCREEN_WIDTH } from "~/games/santa/screen";

const STEP_MS = 1000 / 60;
/** After a stall this long (a hidden tab, a debugger), the game picks up where it was instead of catching up. */
const MAX_CATCH_UP_MS = 100;
/** The handheld's shell around its screen, each side, in CSS pixels: padding and border. */
const BEZEL_PX = 5;
const MAX_SCALE = 4;
/** The room between the screen and the strip of controls under it, in CSS pixels: the stage's `gap-2`. */
const STRIP_GAP_PX = 8;
/** How far a finger drags across the screen for a full-speed walk, in CSS pixels. */
const DRAG_REACH_PX = 28;
/** Where the choice to show the on-screen buttons is kept, once someone has made one. */
const BUTTONS_KEY = "santas-mission:buttons";
/** A phone on its side: too short to stack the buttons under the screen, so they sit either side of it. */
const SIDEWAYS_MAX_HEIGHT_PX = 480;
/** How far the pad has to lean for an arm of it to light. */
const ARM_LIT = 0.35;

/** The strip of controls under the screen: one bar, as the calendar's own bar is, with everything the keys do on it. */
const STRIP_CLASS =
  "flex max-w-full flex-wrap items-center justify-center gap-1 rounded-xl border border-white/12 bg-night-black/70 p-1 text-xs text-white/70 shadow-[0_0.25rem_1rem_rgb(0_0_0/0.35)] backdrop-blur-sm";
const CONTROL_CLASS =
  "flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 font-medium transition-colors duration-200 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xmas-gold";
/** The big button, in the red of the one on the deck; the second, in its gold; and the quiet ones for everything else. */
const ACTION_CLASS = `${CONTROL_CLASS} border-xmas-red/45 bg-xmas-red/15 text-white hover:border-xmas-red/80 hover:bg-xmas-red/25`;
const SECOND_CLASS = `${CONTROL_CLASS} border-xmas-gold/40 bg-xmas-gold/10 text-xmas-gold-soft hover:border-xmas-gold/75 hover:bg-xmas-gold/20`;
const TOOL_CLASS = `${CONTROL_CLASS} min-w-8 border-transparent px-1.5 text-white/60 hover:bg-white/8 hover:text-white`;
/** A key's cap. */
const KEY_CLASS =
  "rounded-[0.3rem] border border-white/20 bg-white/8 px-1 font-sans text-[0.65rem] leading-4 font-semibold text-white/70";

const PILL_CLASS =
  "flex h-8 min-w-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-night-800 px-2.5 text-white/75 transition-colors select-none hover:border-xmas-gold/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xmas-gold";
const PAD_ARM_CLASS = "absolute rounded-lg bg-night-800 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]";

function readStored(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Santa's handheld: a 160 by 144 screen, a pad and two buttons. Keys work once the game has focus, and a drag across
 * the screen steers too. Under the screen is a strip of everything the keys do. On a touch screen it grows a deck of
 * buttons to press in its place: a cross pad, the two buttons, the menu and sound, under the screen, or either side of
 * it on a phone held sideways. `compact` fills whatever frame it is given, for the game-only page, and there the deck
 * can be switched on and off by hand. The sound button goes round three ways: everything, everything but the music,
 * and nothing; the levels of each are in the game's own menu.
 */
export default function SantaGame(props: { mission: SantaMissionId; compact?: boolean }) {
  let root!: HTMLDivElement;
  let stage!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  /** The strip of controls under the screen, while it is out, and what refits the screen when it changes height. */
  let strip: HTMLDivElement | undefined;
  let stripWatcher: ResizeObserver | undefined;
  const watchStrip = (element: HTMLDivElement) => {
    strip = element;
    stripWatcher?.observe(element);
  };
  let refit = () => {};

  const [scale, setScale] = createSignal(2);
  /** Whether the deck of on-screen buttons is out. */
  const [deck, setDeck] = createSignal(false);
  /** Whether someone has chosen that for themselves, which a stray touch then leaves alone. */
  let deckChosen = false;
  const [short, setShort] = createSignal(false);
  /** The deck goes either side of the screen rather than under it. */
  const sideways = () => props.compact === true && deck() && short();
  /** Whether a run is in play: the screen stops the page scrolling under a steering thumb only then. */
  const [live, setLive] = createSignal(false);
  const [knob, setKnob] = createSignal({ x: 0, y: 0 });
  const [announcement, setAnnouncement] = createSignal("");
  /** What the big button would use right now, when the mission swaps it: a carrot, say, in place of the bell. */
  const [hand, setHand] = createSignal<string>();
  const mission = () => findSantaMission(props.mission);
  const action = () => mission()?.hands?.[hand() ?? ""] ?? mission()?.action ?? { label: "Go", hint: "Go" };
  const second = () => mission()?.second;

  const controls = createControls();
  const speaker = createSpeaker();
  /** The player is somewhere else: another window, another part of the page. The music waits for them. */
  let away = false;
  // Development playtests read their switches from the page's address, e.g. `?shot=cookie`.
  const playtest = import.meta.env.DEV ? new URLSearchParams(window.location.search) : undefined;
  const handheld = createHandheld({
    mission: props.mission,
    playtest,
    storage: (() => {
      try {
        return window.localStorage;
      } catch {
        return undefined;
      }
    })(),
    seed: playtest?.has("seed") ? () => Number(playtest.get("seed")) | 0 : undefined,
    play: (cue) => speaker.play(cue),
    onSound: (levels) => {
      speaker.setLevels(levels);
      setSound(soundState(levels));
    },
    onAnnounce: (text) => setAnnouncement(text),
  });
  speaker.setLevels(handheld.sound());
  /** Which way the sound is: all of it, everything but the music, or none. */
  const [sound, setSound] = createSignal(soundState(handheld.sound()));

  // A handle for playtest tools in development: `__santaGame.inspect()` is the run's state.
  if (import.meta.env.DEV) Object.assign(window, { __santaGame: handheld });

  const letGo = () => {
    controls.releaseAll();
    setKnob({ x: 0, y: 0 });
  };

  /** Any press switches the speaker on, and says the player is here. */
  const touched = () => {
    away = false;
    speaker.wake();
  };

  /** Holds the run still under its menu, or takes it up again. */
  const togglePause = () => {
    speaker.wake();
    letGo();
    handheld.setPaused(!handheld.paused());
  };

  const restart = () => {
    speaker.wake();
    setAnnouncement("");
    handheld.restart();
  };

  // The strip under the screen goes as the deck comes out, and the screen has that room back; and the other way.
  createEffect(on(deck, () => requestAnimationFrame(() => refit()), { defer: true }));

  /** A finger on the game brings the deck out, unless its owner has said otherwise. */
  const sawTouch = () => {
    if (!deckChosen) setDeck(true);
  };

  const toggleDeck = () => {
    deckChosen = true;
    const next = !deck();
    setDeck(next);
    letGo();
    try {
      window.localStorage.setItem(BUTTONS_KEY, next ? "on" : "off");
    } catch {
      // Private browsing: the choice lasts for this visit.
    }
  };

  const toggleSound = () => {
    touched();
    handheld.cycleSound();
  };

  /**
   * A button clicked with a pointer hands focus back to the game, so Space rings the bell again instead of pressing
   * that button twice. Reached by keyboard, it keeps focus, as any button would.
   */
  const fromButton = (run: () => void) => (event: MouseEvent) => {
    run();
    if (event.detail > 0) root.focus({ preventScroll: true });
  };

  const pressAction = () => {
    touched();
    controls.pressAction();
  };
  const pressSecond = () => {
    touched();
    controls.pressSecond();
  };

  onMount(() => {
    const context = canvas.getContext("2d");
    if (context == null) return;
    const image = context.createImageData(SCREEN_WIDTH, SCREEN_HEIGHT);
    const chosen = props.compact ? readStored(BUTTONS_KEY) : null;
    deckChosen = chosen === "on" || chosen === "off";
    setDeck(deckChosen ? chosen === "on" : (window.matchMedia?.("(pointer: coarse)").matches ?? false));

    // The game-only page has nothing else on it, so its keys work without first clicking the game.
    const stopKeys = bindGameKeys(props.compact ? window : root, controls, {
      restart,
      toggleSound,
      togglePause,
      touched,
      other: (code) => import.meta.env.DEV && handheld.playtest(code),
    });
    const stopFocus = bindFocusLoss(root, () => {
      away = true;
      letGo();
      handheld.setPaused(true);
    });

    // The largest whole number of device pixels per screen pixel that fits, so every pixel is the same size.
    const fit = () => {
      const ratio = window.devicePixelRatio || 1;
      // In a frame of its own the screen runs edge to edge: a 480 pixel player holds it at exactly three times.
      const bezel = props.compact ? 0 : BEZEL_PX * 2;
      const width = (stage.clientWidth - bezel) / SCREEN_WIDTH;
      // The strip of controls sits right under the screen, and the two are centred in the frame together.
      const below = strip?.isConnected ? strip.offsetHeight + STRIP_GAP_PX : 0;
      const height = props.compact ? (stage.clientHeight - bezel - below) / SCREEN_HEIGHT : width;
      const room = Math.min(width, height, MAX_SCALE);
      setScale(Math.max(1, Math.floor(room * ratio) / ratio));
    };
    const measure = () => {
      setShort(window.innerWidth > window.innerHeight && window.innerHeight <= SIDEWAYS_MAX_HEIGHT_PX);
      fit();
    };
    measure();
    refit = measure;
    const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(fit);
    resize?.observe(stage);
    // The strip comes and goes with the deck, and wraps onto a second line in a narrow frame.
    stripWatcher = resize;
    if (strip != null) resize?.observe(strip);
    window.addEventListener("resize", measure);

    // Off screen, the game holds still and costs nothing.
    let visible = true;
    const watcher =
      typeof IntersectionObserver === "undefined"
        ? undefined
        : new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (!visible) {
              letGo();
              handheld.setPaused(true);
            }
          });
    watcher?.observe(root);

    let frame = 0;
    let last = performance.now();
    let owed = 0;
    let drawn = false;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      owed = Math.min(owed + now - last, MAX_CATCH_UP_MS);
      last = now;
      // The tune goes round for as long as someone is there to hear it.
      speaker.setMusic(visible && !away ? handheld.music() : undefined);
      speaker.tend();
      // On a faster display, keep the last picture until the handheld advances again.
      if (!visible || (drawn && owed < STEP_MS)) return;
      while (owed >= STEP_MS) {
        owed -= STEP_MS;
        handheld.step(controls.read());
      }
      handheld.draw();
      paintScreen(handheld.screen, image.data);
      context.putImageData(image, 0, 0);
      drawn = true;
      setLive(handheld.isLive());
      setHand(handheld.inHand());
    };
    frame = requestAnimationFrame(loop);

    onCleanup(() => {
      cancelAnimationFrame(frame);
      stopKeys();
      stopFocus();
      resize?.disconnect();
      window.removeEventListener("resize", measure);
      watcher?.disconnect();
      speaker.close();
    });
  });

  // A drag anywhere on the screen steers, from wherever the finger first came down. Starting a run waits for a whole
  // tap: a swipe that scrolls the page past the title card is not a press.
  let drag: { id: number; x: number; y: number } | undefined;
  const onScreenDown = (event: PointerEvent) => {
    if (event.pointerType === "touch") sawTouch();
    root.focus({ preventScroll: true });
    touched();
    if (handheld.awaitsStart()) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture?.(event.pointerId);
  };
  const onScreenClick = () => {
    // A card or a menu is up: a tap on the screen is a press of the big button.
    if (handheld.awaitsStart()) controls.pressAction();
  };
  const onScreenMove = (event: PointerEvent) => {
    if (drag?.id !== event.pointerId) return;
    controls.lean((event.clientX - drag.x) / DRAG_REACH_PX, (event.clientY - drag.y) / DRAG_REACH_PX);
  };
  const onScreenUp = (event: PointerEvent) => {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    controls.lean(0, 0);
  };

  // The cross pad: lean it any way, a little or a lot. It is finer than it looks, and herding wants that.
  let padPointer: number | undefined;
  const leanPad = (event: PointerEvent) => {
    const pad = event.currentTarget as HTMLElement;
    const box = pad.getBoundingClientRect();
    const reach = box.width * 0.36;
    const x = (event.clientX - (box.left + box.width / 2)) / reach;
    const y = (event.clientY - (box.top + box.height / 2)) / reach;
    const size = Math.max(1, Math.hypot(x, y));
    setKnob({ x: x / size, y: y / size });
    controls.lean(x, y);
  };
  const onPadDown = (event: PointerEvent) => {
    event.preventDefault();
    touched();
    padPointer = event.pointerId;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    leanPad(event);
  };
  const onPadMove = (event: PointerEvent) => {
    if (padPointer === event.pointerId) leanPad(event);
  };
  const onPadUp = (event: PointerEvent) => {
    if (padPointer !== event.pointerId) return;
    padPointer = undefined;
    setKnob({ x: 0, y: 0 });
    controls.lean(0, 0);
  };

  const soundLabel = () =>
    ({
      all: "Sound is on: press for no music",
      effects: "Music is off: press for no sound",
      off: "Sound is off: press to turn it on",
    })[sound()];

  const soundButton = (size: number) => (
    <Switch fallback={<Volume2 size={size} aria-hidden="true" />}>
      <Match when={sound() === "effects"}>
        <Volume1 size={size} aria-hidden="true" />
      </Match>
      <Match when={sound() === "off"}>
        <VolumeX size={size} aria-hidden="true" />
      </Match>
    </Switch>
  );
  const deckLabel = () => (deck() ? "Hide the on-screen buttons" : "Show on-screen buttons");
  const actionIcon = (size: number) => (
    <Switch fallback={<Bell size={size} aria-hidden="true" />}>
      <Match when={hand() === "carrot"}>
        <Carrot size={size} aria-hidden="true" />
      </Match>
      <Match when={hand() === "lights"}>
        <Lightbulb size={size} aria-hidden="true" />
      </Match>
    </Switch>
  );

  return (
    <div
      ref={root}
      tabIndex={0}
      role="group"
      aria-label="Santa's Mission, a small game"
      data-santa-game={props.compact ? "compact" : "card"}
      onContextMenu={(event) => event.preventDefault()}
      class="flex items-center gap-3 rounded-xl outline-none select-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-xmas-gold"
      classList={{
        "h-full w-full justify-center": props.compact,
        "w-full": !props.compact,
        "flex-col": !sideways(),
        "pb-2": props.compact && !sideways(),
        "flex-row px-3": sideways(),
      }}
    >
      <div
        ref={stage}
        class="flex min-w-0 flex-col items-center justify-center"
        classList={{
          "min-h-0 flex-1 gap-2": props.compact,
          "gap-3": !props.compact,
          "w-full": !sideways(),
          "order-2 h-full": sideways(),
        }}
      >
        {/* The shell: the site's night violet, with the screen set into it. */}
        <div
          classList={{
            "rounded-lg border border-white/15 bg-night-900 p-1 shadow-[0_0.5rem_1.5rem_rgb(0_0_0/0.45)]":
              !props.compact,
          }}
        >
          <canvas
            ref={canvas}
            width={SCREEN_WIDTH}
            height={SCREEN_HEIGHT}
            role="img"
            aria-label="The game's screen: Santa in a snowy yard with his reindeer and a stable gate"
            style={{
              width: `${SCREEN_WIDTH * scale()}px`,
              height: `${SCREEN_HEIGHT * scale()}px`,
              "image-rendering": "pixelated",
              // Mid-run a thumb on the screen steers Santa; otherwise it may scroll the page as usual.
              "touch-action": live() ? "none" : "pan-y",
            }}
            class="block cursor-pointer rounded-sm bg-[#e0f8d0]"
            onPointerDown={onScreenDown}
            onClick={onScreenClick}
            onPointerMove={onScreenMove}
            onPointerUp={onScreenUp}
            onPointerCancel={onScreenUp}
            onLostPointerCapture={onScreenUp}
          />
        </div>
        <Show when={!deck()}>
          <div ref={watchStrip} data-santa-strip class={STRIP_CLASS}>
            <span class="flex h-8 items-center gap-1.5 px-1.5">
              <kbd class={KEY_CLASS} aria-label="Arrow keys">
                ← ↑ ↓ →
              </kbd>
              Move
            </span>
            <button
              type="button"
              class={ACTION_CLASS}
              title={`${action().hint} (Space)`}
              // The click keeps focus on the game, so the keys go on working.
              onPointerDown={(event) => {
                event.preventDefault();
                root.focus({ preventScroll: true });
                pressAction();
              }}
              onClick={(event) => event.detail === 0 && pressAction()}
            >
              {actionIcon(14)}
              {action().label}
              <kbd class={KEY_CLASS}>Space</kbd>
            </button>
            <Show when={second()}>
              {(button) => (
                <button
                  type="button"
                  class={SECOND_CLASS}
                  title={`${button().hint} (X)`}
                  data-santa-second
                  onPointerDown={(event) => {
                    event.preventDefault();
                    root.focus({ preventScroll: true });
                    pressSecond();
                  }}
                  onClick={(event) => event.detail === 0 && pressSecond()}
                >
                  <ArrowLeftRight size={14} aria-hidden="true" />
                  {button().label}
                  <kbd class={KEY_CLASS}>X</kbd>
                </button>
              )}
            </Show>
            <span aria-hidden="true" class="mx-0.5 h-4 w-px bg-white/15" />
            <button
              type="button"
              class={TOOL_CLASS}
              aria-label="Pause, and the menu"
              title="Pause, and the menu (P)"
              data-santa-menu
              onClick={fromButton(togglePause)}
            >
              <Menu size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              class={TOOL_CLASS}
              aria-label="Restart"
              title="Restart (R)"
              onClick={fromButton(restart)}
            >
              <RotateCcw size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              class={TOOL_CLASS}
              aria-label={soundLabel()}
              data-santa-sound={sound()}
              title={`${soundLabel()} (M)`}
              onClick={fromButton(toggleSound)}
            >
              {soundButton(15)}
            </button>
            <Show when={props.compact}>
              <button
                type="button"
                class={TOOL_CLASS}
                aria-label={deckLabel()}
                aria-pressed={deck()}
                title={deckLabel()}
                data-santa-deck-toggle
                onClick={fromButton(toggleDeck)}
              >
                <Gamepad2 size={16} aria-hidden="true" />
              </button>
            </Show>
          </div>
        </Show>
      </div>

      <Show when={deck()}>
        {/* The deck: pad on the left, the small buttons and the bell on the right, as a handheld has them. */}
        <div
          data-santa-deck
          classList={{
            contents: sideways(),
            "flex w-full max-w-sm items-center justify-between gap-3 px-4": !sideways(),
          }}
        >
          <div
            role="presentation"
            data-santa-pad
            class="relative size-30 shrink-0 touch-none"
            classList={{ "order-1": sideways() }}
            onPointerDown={onPadDown}
            onPointerMove={onPadMove}
            onPointerUp={onPadUp}
            onPointerCancel={onPadUp}
            onLostPointerCapture={onPadUp}
          >
            <span aria-hidden="true" class={`${PAD_ARM_CLASS} inset-y-0 left-1/3 w-1/3`} />
            <span aria-hidden="true" class={`${PAD_ARM_CLASS} inset-x-0 top-1/3 h-1/3`} />
            {/* Over the crossing, so the two arms read as one piece. */}
            <span aria-hidden="true" class="absolute top-1/3 left-1/3 size-1/3 bg-night-800" />
            <span
              aria-hidden="true"
              class="absolute inset-x-0 top-0 flex h-1/3 items-center justify-center text-xs"
              classList={{ "text-xmas-gold": knob().y < -ARM_LIT, "text-white/40": knob().y >= -ARM_LIT }}
            >
              ▲
            </span>
            <span
              aria-hidden="true"
              class="absolute inset-x-0 bottom-0 flex h-1/3 items-center justify-center text-xs"
              classList={{ "text-xmas-gold": knob().y > ARM_LIT, "text-white/40": knob().y <= ARM_LIT }}
            >
              ▼
            </span>
            <span
              aria-hidden="true"
              class="absolute inset-y-0 left-0 flex w-1/3 items-center justify-center text-xs"
              classList={{ "text-xmas-gold": knob().x < -ARM_LIT, "text-white/40": knob().x >= -ARM_LIT }}
            >
              ◀
            </span>
            <span
              aria-hidden="true"
              class="absolute inset-y-0 right-0 flex w-1/3 items-center justify-center text-xs"
              classList={{ "text-xmas-gold": knob().x > ARM_LIT, "text-white/40": knob().x <= ARM_LIT }}
            >
              ▶
            </span>
            <span
              aria-hidden="true"
              style={{ transform: `translate(${knob().x * 0.3}rem, ${knob().y * 0.3}rem)` }}
              class="absolute top-1/2 left-1/2 -mt-2 -ml-2 size-4 rounded-full bg-black/40 shadow-[inset_0_1px_1px_rgb(0_0_0/0.6)]"
            />
          </div>
          <div class="flex items-center gap-3" classList={{ "order-3 flex-col-reverse": sideways() }}>
            <div class="flex gap-2" classList={{ "flex-col": !sideways() }}>
              {/* The menu has the restart in it, and the way back to the title. */}
              <button
                type="button"
                class={PILL_CLASS}
                aria-label="Pause, and the menu"
                title="Pause, and the menu"
                data-santa-menu
                onClick={fromButton(togglePause)}
              >
                <Menu size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                class={PILL_CLASS}
                aria-label={soundLabel()}
                data-santa-sound={sound()}
                title={soundLabel()}
                onClick={fromButton(toggleSound)}
              >
                {soundButton(14)}
              </button>
              <Show when={props.compact}>
                <button
                  type="button"
                  class={PILL_CLASS}
                  aria-label={deckLabel()}
                  aria-pressed={deck()}
                  title={deckLabel()}
                  data-santa-deck-toggle
                  onClick={fromButton(toggleDeck)}
                >
                  <Gamepad2 size={15} aria-hidden="true" />
                </button>
              </Show>
            </div>
            <Show when={second()}>
              {(button) => (
                <button
                  type="button"
                  aria-label={button().hint}
                  title={button().hint}
                  data-santa-second
                  class="flex size-13 shrink-0 touch-none flex-col items-center justify-center rounded-full border border-white/25 bg-xmas-gold text-night-900 shadow-[inset_0_-0.2rem_0_rgb(0_0_0/0.22),0_0.25rem_0.75rem_rgb(0_0_0/0.4)] select-none active:translate-y-px active:shadow-[inset_0_-0.1rem_0_rgb(0_0_0/0.22)] active:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-xmas-gold"
                  classList={{ "self-end": !sideways() }}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    pressSecond();
                  }}
                  onClick={(event) => event.detail === 0 && pressSecond()}
                >
                  <ArrowLeftRight size={16} aria-hidden="true" />
                  <span class="text-[0.55rem] font-semibold tracking-[0.1em] uppercase">{button().label}</span>
                </button>
              )}
            </Show>
            <button
              type="button"
              aria-label={action().hint}
              data-santa-bell
              class="flex size-20 shrink-0 touch-none flex-col items-center justify-center rounded-full border border-white/30 bg-xmas-red text-white shadow-[inset_0_-0.25rem_0_rgb(0_0_0/0.22),0_0.25rem_0.75rem_rgb(0_0_0/0.4)] select-none active:translate-y-px active:shadow-[inset_0_-0.1rem_0_rgb(0_0_0/0.22)] active:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-xmas-gold"
              onPointerDown={(event) => {
                event.preventDefault();
                pressAction();
              }}
              // A press from the keyboard has no pointer behind it.
              onClick={(event) => event.detail === 0 && pressAction()}
            >
              {actionIcon(22)}
              <span class="mt-0.5 text-[0.65rem] font-semibold tracking-[0.12em] uppercase">{action().label}</span>
            </button>
          </div>
        </div>
      </Show>

      <p role="status" class="sr-only">
        {announcement()}
      </p>
    </div>
  );
}
