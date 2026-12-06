import { ICE, INK, LIGHT, RED, type Screen, SCREEN_WIDTH, type Sprite, UMBER, BROWN, WHITE } from "./screen";

/**
 * The stagecraft every mission shares: snow underfoot and in the air, timber fences, shadows, and the card that says
 * how a run ended. A mission lays out its own place with these, so all five are plainly the same North Pole.
 */

/** The strip along the bottom of the screen that a mission keeps for its score and its clock. */
export const HUD_TOP = 134;
export const HUD_HEIGHT = 10;

export function formatSeconds(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** A fixed scatter of marks in the snow, the same every frame: tufts of grass, and blue dints. */
const SNOW_MARKS = Array.from({ length: 46 }, (_, index) => ({
  x: 6 + ((index * 67 + 13) % 148),
  y: 2 + ((index * 41 + (index % 5) * 17) % 128),
  tuft: index % 4 === 0,
  dint: index % 3 === 1,
}));

/** How far down the scatter runs before it repeats. */
const SNOW_MARKS_HEIGHT = 131;

/**
 * Marks across the ground from `top` down to `bottom`, the status strip unless the ground runs on below it, and out
 * to `width` if the ground is wider than the screen. Clear the screen to `SNOW` first.
 */
export function drawSnowMarks(screen: Screen, top = 0, bottom = HUD_TOP, width = SCREEN_WIDTH) {
  for (let across = 0; across < width; across += SCREEN_WIDTH) {
    // Each screen's width of ground starts the scatter at a different height, so it doesn't repeat side by side.
    const slip = ((across / SCREEN_WIDTH) * 47) % SNOW_MARKS_HEIGHT;
    for (let offset = -slip; offset < bottom; offset += SNOW_MARKS_HEIGHT) {
      for (const mark of SNOW_MARKS) {
        const x = mark.x + across;
        const y = mark.y + offset;
        if (y < top || y >= bottom) continue;
        screen.set(x, y, mark.dint ? ICE : LIGHT);
        if (mark.tuft) {
          screen.set(x + 1, y - 1, LIGHT);
          screen.set(x + 2, y, LIGHT);
        }
      }
    }
  }
}

/** Flakes drifting down over everything above the status strip. */
export function drawSnowfall(screen: Screen, tick: number) {
  for (let flake = 0; flake < 16; flake++) {
    const fall = tick * (0.22 + (flake % 3) * 0.07);
    const x = (flake * 37 + 11 + Math.round(Math.sin(tick / 37 + flake) * 2)) % SCREEN_WIDTH;
    const y = (flake * 53 + fall) % HUD_TOP;
    screen.set(x, y, flake % 2 === 0 ? WHITE : ICE);
  }
}

/** A run of timber fence from `from` to `to`, its top rail at `y`. */
export function drawRail(screen: Screen, from: number, to: number, y: number) {
  screen.rect(from, y, to - from, 1, UMBER);
  screen.rect(from, y + 2, to - from, 1, BROWN);
  for (let x = from + 2; x < to - 1; x += 8) screen.rect(x, y - 2, 2, 6, UMBER);
}

/** The soft shadow a body stands on. */
export function drawShadow(screen: Screen, x: number, y: number, width: number) {
  screen.dither(x - width / 2, y, width, 2, ICE);
}

/** Draws a body standing with the middle of its feet at `x`, `y`, lifted `lift` pixels into the air. */
export function drawBody(screen: Screen, image: Sprite, x: number, y: number, flip = false, lift = 0) {
  screen.draw(image, x - image.width / 2, y - image.height + 1 - lift, { flip });
}

/** A card across the middle of the screen, for how a run ended. Returns its left edge. */
export function drawPanel(screen: Screen, y: number, width: number, height: number) {
  const x = (SCREEN_WIDTH - width) / 2;
  screen.rect(x - 1, y - 1, width + 2, height + 2, INK);
  screen.rect(x, y, width, height, WHITE);
  screen.rect(x + 2, y + 2, width - 4, 1, RED);
  screen.rect(x + 2, y + height - 3, width - 4, 1, RED);
  return x;
}
