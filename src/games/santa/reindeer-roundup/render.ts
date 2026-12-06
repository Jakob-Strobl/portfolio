import { ALARM, BELL_ICON, COOKIE, DEER, DEER_ICON, SANTA, SNOWMAN, SWEAT, TREE } from "../cast";
import {
  BROWN,
  DARK,
  GOLD,
  INK,
  MAROON,
  RED,
  type Screen,
  SCREEN_WIDTH,
  type Shade,
  SNOW,
  type Sprite,
  UMBER,
  WHITE,
} from "../screen";
import {
  drawBody,
  drawPanel,
  drawRail,
  drawShadow,
  drawSnowfall,
  drawSnowMarks,
  formatSeconds,
  HUD_HEIGHT,
  HUD_TOP,
} from "../stage";

import { type Cookie, type Deer, findSnack, GATE, OBSTACLES, type Roundup, type Santa, TUNING } from "./sim";

/** The rail between the stable and the yard, with the gate in it. */
const FENCE_Y = 35;
const GATE_LEFT = GATE.x - GATE.halfWidth - 3;
const GATE_RIGHT = GATE.x + GATE.halfWidth + 3;

export type RoundupView = {
  /** The fastest roundup on this device, in seconds, if there has been one. */
  best?: number;
  /** What pressing the bell does once the run is over, e.g. "BELL = AGAIN". */
  prompt?: string;
};

const STRAW = Array.from({ length: 30 }, (_, index) => ({
  x: 43 + ((index * 29 + 5) % 74),
  y: 14 + ((index * 13 + (index % 3) * 5) % 19),
  shade: (index % 3 === 0 ? WHITE : BROWN) as Shade,
}));

function drawGround(screen: Screen) {
  screen.clear(SNOW);
  drawSnowMarks(screen, 42);

  // The stable: a red roof under snow, over a floor of straw, open at the front.
  screen.rect(38, 0, 84, 12, RED);
  screen.rect(38, 0, 84, 3, WHITE);
  for (let x = 38; x < 122; x += 6) screen.rect(x + 1, 3, 4, 1, WHITE);
  for (let x = 46; x < 118; x += 7) screen.rect(x, 5, 1, 6, MAROON);
  screen.rect(38, 11, 84, 1, INK);
  screen.rect(41, 12, 78, 22, GOLD);
  for (const straw of STRAW) screen.rect(straw.x, straw.y, 2, 1, straw.shade);
  screen.rect(38, 0, 3, 36, UMBER);
  screen.rect(119, 0, 3, 36, UMBER);

  // The yard's other three sides.
  screen.rect(2, FENCE_Y, 1, 97, UMBER);
  screen.rect(157, FENCE_Y, 1, 97, UMBER);
  for (let y = FENCE_Y + 5; y < 130; y += 8) {
    screen.rect(1, y, 3, 2, UMBER);
    screen.rect(156, y, 3, 2, UMBER);
  }
  drawRail(screen, 0, SCREEN_WIDTH, 130);
}

function drawStableFence(screen: Screen, gate: number) {
  drawRail(screen, 0, GATE_LEFT, FENCE_Y);
  drawRail(screen, GATE_RIGHT, SCREEN_WIDTH, FENCE_Y);
  // Taller posts either side of the gate, capped with snow.
  for (const x of [GATE_LEFT - 2, GATE_RIGHT]) {
    screen.rect(x, FENCE_Y - 6, 2, 10, UMBER);
    screen.rect(x, FENCE_Y - 7, 2, 1, WHITE);
  }
  // The two leaves of the gate swing shut from the posts.
  const leaf = Math.round(((GATE_RIGHT - GATE_LEFT) / 2) * gate);
  if (leaf > 0) {
    for (const x of [GATE_LEFT, GATE_RIGHT - leaf]) {
      screen.rect(x, FENCE_Y - 1, leaf, 1, UMBER);
      screen.rect(x, FENCE_Y + 1, leaf, 1, UMBER);
      screen.rect(x, FENCE_Y + 3, leaf, 1, BROWN);
    }
  } else {
    screen.rect(GATE_LEFT, FENCE_Y - 5, 1, 5, BROWN);
    screen.rect(GATE_RIGHT - 1, FENCE_Y - 5, 1, 5, BROWN);
  }
}

function drawDeer(screen: Screen, deer: Deer) {
  const step = deer.moving ? Math.floor(deer.stride / 5) % 2 : -1;
  const sideways = deer.facing === "left" || deer.facing === "right";
  const frames = sideways ? DEER.side : deer.facing === "up" ? DEER.back : DEER.front;
  const still = sideways ? DEER.sideStill : deer.facing === "up" ? DEER.backStill : DEER.frontStill;
  drawShadow(screen, deer.x, deer.y, 10);
  drawBody(screen, step < 0 ? still : frames[step], deer.x, deer.y, deer.facing === "left");
  if (deer.alarm > 0) screen.draw(ALARM, deer.x - 2, deer.y - 23);
}

function drawSanta(screen: Screen, state: Roundup) {
  const santa: Santa = state.santa;
  const snack = findSnack(state);
  const step = santa.moving ? Math.floor(santa.stride / 4) % 2 : -1;
  let image: Sprite;
  let lift = 0;
  if (santa.pose === "eat") image = SANTA.chew[Math.floor((snack?.t ?? 0) / 0.15) % 2];
  else if (santa.pose === "belch") image = SANTA.belch;
  else if (santa.pose === "full") image = SANTA.frontStill;
  else if (santa.pose === "cheer") {
    image = SANTA.frontStill;
    lift = state.ended < 1.6 ? Math.round(Math.abs(Math.sin(state.ended * 9)) * 4) : 0;
  } else if (santa.facing === "down") image = step < 0 ? SANTA.frontStill : SANTA.front[step];
  else if (santa.facing === "up") image = step < 0 ? SANTA.backStill : SANTA.back[step];
  else image = step < 0 ? SANTA.sideStill : SANTA.side[step];

  drawShadow(screen, santa.x, santa.y, 10);
  drawBody(screen, image, santa.x, santa.y, santa.facing === "left" && santa.pose !== "cheer", lift);

  if (santa.pose === "spot") screen.draw(ALARM, santa.x - 2, santa.y - 24);
  if (santa.pose === "aghast") screen.draw(SWEAT, santa.x + (santa.facing === "left" ? 5 : -8), santa.y - 16);
  if (santa.pose === "eat" && snack != null && snack.bites < COOKIE.length) {
    screen.draw(COOKIE[snack.bites], santa.x - 3, santa.y - 7);
  }
  if (santa.pose === "belch" && snack != null) {
    // The word for it, drifting up from his beard, and it is not a small one.
    const rise = Math.min(4, Math.floor(snack.t * 12));
    const left = Math.min(santa.x + 7, SCREEN_WIDTH - 24);
    screen.rect(left - 1, santa.y - 21 - rise, 23, 9, INK);
    screen.rect(left, santa.y - 20 - rise, 21, 7, WHITE);
    screen.text("BURP!", left + 1, santa.y - 19 - rise, DARK);
  }
}

/** A cookie in the air or lying on the snow. One Santa is eating is drawn at his mouth instead. */
function drawCookie(screen: Screen, cookie: Cookie) {
  if (cookie.phase !== "sail" && cookie.phase !== "rest" && cookie.phase !== "lure") return;
  // Its shadow stays on the snow and shrinks as it climbs, so the arc reads.
  const width = cookie.z > 12 ? 3 : 5;
  screen.rect(cookie.x - Math.floor(width / 2), cookie.y + 1, width, 1, UMBER);
  screen.draw(COOKIE[0], cookie.x - 3, cookie.y - 5 - cookie.z);
}

function drawRings(screen: Screen, state: Roundup) {
  for (const ring of state.rings) {
    const spread = 1 - (1 - Math.min(1, ring.age / 0.45)) ** 2;
    const radius = TUNING.bellRadius * spread;
    screen.ring(ring.x, ring.y - 6, radius, UMBER, 3);
    if (radius > 10) screen.ring(ring.x, ring.y - 6, radius - 6, GOLD, 2);
  }
}

function drawHud(screen: Screen, state: Roundup) {
  screen.rect(0, HUD_TOP, SCREEN_WIDTH, HUD_HEIGHT, INK);
  const penned = state.deer.filter((deer) => deer.mode === "penned").length;
  for (let index = 0; index < state.deer.length; index++) {
    screen.draw(DEER_ICON, 4 + index * 10, HUD_TOP + 2, { tint: index < penned ? WHITE : DARK });
  }
  screen.text(`${penned}/${state.deer.length}`, 36, HUD_TOP + 3, WHITE);
  // The bell goes dim while it's still ringing out, and while a cookie has Santa's attention.
  const ready = state.santa.bellCooldown <= 0 && state.mode === "play" && findSnack(state) == null;
  screen.draw(BELL_ICON, 72, HUD_TOP + 2, { tint: ready ? GOLD : DARK });
  screen.text("BELL", 80, HUD_TOP + 3, ready ? WHITE : DARK);
  const clock = formatSeconds(state.time);
  screen.text(clock, SCREEN_WIDTH - 4 - clock.length * 4, HUD_TOP + 3, WHITE);
}

/** How the run ended, across the middle of the yard: the gate and the full stable stay in view above it. */
function drawOutcome(screen: Screen, state: Roundup, view: RoundupView) {
  if (state.mode !== "won" || state.ended <= 0.7) return;
  const blink = Math.floor(state.ended * 2.5) % 2 === 0;
  const middle = SCREEN_WIDTH / 2;
  const isBest = view.best == null || state.time < view.best;
  drawPanel(screen, 62, 92, 46);
  screen.text("ROUNDUP!", middle, 68, RED, { scale: 2, align: "center" });
  screen.text(`TIME ${formatSeconds(state.time)}`, middle, 83, DARK, { align: "center" });
  screen.text(isBest ? "NEW BEST!" : `BEST ${formatSeconds(view.best ?? state.time)}`, middle, 90, DARK, {
    align: "center",
  });
  if (blink && view.prompt) screen.text(view.prompt, middle, 99, INK, { align: "center" });
}

export function drawRoundup(screen: Screen, state: Roundup, view: RoundupView = {}) {
  drawGround(screen);

  // Back to front, by where each thing's feet are: the stable's fence stands among them.
  type Drawable = { y: number; draw: () => void };
  const scene: Drawable[] = [
    { y: FENCE_Y + 1, draw: () => drawStableFence(screen, state.gate) },
    { y: state.santa.y, draw: () => drawSanta(screen, state) },
    ...state.deer.map((deer) => ({ y: deer.y, draw: () => drawDeer(screen, deer) })),
    ...OBSTACLES.map((obstacle) => ({
      y: obstacle.y,
      draw: () => {
        drawShadow(screen, obstacle.x, obstacle.y, 12);
        drawBody(screen, obstacle.kind === "tree" ? TREE : SNOWMAN, obstacle.x, obstacle.y + 1);
      },
    })),
  ];
  for (const cookie of state.cookies) scene.push({ y: cookie.y + 0.5, draw: () => drawCookie(screen, cookie) });
  scene.sort((a, b) => a.y - b.y);
  for (const item of scene) item.draw();

  drawRings(screen, state);
  drawSnowfall(screen, state.tick);
  drawHud(screen, state);
  drawOutcome(screen, state, view);
}

/** The title card's picture: the name, and Santa facing three deer who have other plans. */
export function drawRoundupTitle(screen: Screen, tick: number) {
  screen.clear(SNOW);
  drawSnowMarks(screen, 96);
  drawSnowfall(screen, tick);
  const middle = SCREEN_WIDTH / 2;
  for (const [text, y, shade] of [
    ["REINDEER", 22, RED],
    ["ROUNDUP", 42, DARK],
  ] as const) {
    screen.text(text, middle + 1, y + 1, INK, { scale: 3, align: "center" });
    screen.text(text, middle, y, shade, { scale: 3, align: "center" });
  }
  drawRail(screen, 0, SCREEN_WIDTH, 92);
  const step = Math.floor(tick / 14) % 2;
  drawShadow(screen, 34, 88, 10);
  drawBody(screen, SANTA.side[step], 34, 88);
  [72, 98, 124].forEach((x, index) => {
    const hop = Math.floor(tick / 9 + index * 2) % 6 === 0 ? 1 : 0;
    drawShadow(screen, x, 88, 10);
    drawBody(screen, DEER.side[(step + index) % 2], x, 88, false, hop);
  });
}
