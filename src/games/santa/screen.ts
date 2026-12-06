/**
 * The handheld's screen: 160 by 144 pixels, each one of a dozen colours. Everything a mission draws lands here as a
 * colour number, so the same picture can be put on a canvas in the browser or written to a video file without one.
 *
 * The colours are the whole series' paint box: every mission draws from these twelve and no others, which is what
 * makes five small games look like one. The first four are an old handheld's greens; the rest are the holiday laid
 * over them at the same soft pitch.
 */
export const SCREEN_WIDTH = 160;
export const SCREEN_HEIGHT = 144;

/** Colour numbers. The first four run lightest to darkest, and are every mission's ground, shade and outline. */
export const SNOW = 0;
export const LIGHT = 1;
export const DARK = 2;
export const INK = 3;
/** Santa's suit, ribbon, berries. */
export const RED = 4;
export const MAROON = 5;
/** Bells, stars, straw, biscuit. */
export const GOLD = 6;
/** Reindeer, timber. */
export const BROWN = 7;
export const UMBER = 8;
/** Faces, and the pale underside of things. */
export const PEACH = 9;
/** Beards, fur trim, fresh snow on top of things: whiter than the ground it lies on. */
export const WHITE = 10;
/** Shadow on snow, ice, breath. */
export const ICE = 11;
export type Shade = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

/** The colours as RGB, in number order. */
export const SCREEN_PALETTE: readonly (readonly [number, number, number])[] = [
  [224, 248, 208],
  [136, 192, 112],
  [52, 104, 86],
  [8, 24, 32],
  [208, 70, 64],
  [134, 40, 58],
  [240, 198, 92],
  [170, 112, 72],
  [98, 60, 48],
  [248, 208, 168],
  [250, 253, 244],
  [158, 210, 216],
];

/**
 * A picture cut from rows of text. `.` is see-through; the letters are colours: `n` snow, `l` light green, `d` dark
 * green, `k` ink, `r` red, `m` maroon, `y` gold, `b` brown, `u` umber, `p` peach, `w` white, `i` ice.
 */
export type Sprite = { width: number; height: number; pixels: Uint8Array };

const TRANSPARENT = 255;
const SHADE_OF: Record<string, number> = {
  n: SNOW,
  l: LIGHT,
  d: DARK,
  k: INK,
  r: RED,
  m: MAROON,
  y: GOLD,
  b: BROWN,
  u: UMBER,
  p: PEACH,
  w: WHITE,
  i: ICE,
};

export function sprite(rows: readonly string[]): Sprite {
  const width = Math.max(...rows.map((row) => row.length));
  const pixels = new Uint8Array(width * rows.length).fill(TRANSPARENT);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) pixels[y * width + x] = SHADE_OF[row[x]] ?? TRANSPARENT;
  });
  return { width, height: rows.length, pixels };
}

/** Glyphs five pixels tall, most of them three wide. `#` is a pixel of the text's colour. */
const GLYPHS: Record<string, readonly string[]> = {
  A: [".#.", "#.#", "###", "#.#", "#.#"],
  B: ["##.", "#.#", "##.", "#.#", "##."],
  C: [".##", "#..", "#..", "#..", ".##"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
  E: ["###", "#..", "##.", "#..", "###"],
  F: ["###", "#..", "##.", "#..", "#.."],
  G: [".##", "#..", "#.#", "#.#", ".##"],
  H: ["#.#", "#.#", "###", "#.#", "#.#"],
  I: ["###", ".#.", ".#.", ".#.", "###"],
  J: ["..#", "..#", "..#", "#.#", ".#."],
  K: ["#.#", "#.#", "##.", "#.#", "#.#"],
  L: ["#..", "#..", "#..", "#..", "###"],
  M: ["#...#", "##.##", "#.#.#", "#...#", "#...#"],
  N: ["#..#", "##.#", "#.##", "#..#", "#..#"],
  O: ["###", "#.#", "#.#", "#.#", "###"],
  P: ["###", "#.#", "###", "#..", "#.."],
  Q: [".#.", "#.#", "#.#", "###", "..#"],
  R: ["##.", "#.#", "##.", "#.#", "#.#"],
  S: [".##", "#..", ".#.", "..#", "##."],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  U: ["#.#", "#.#", "#.#", "#.#", "###"],
  V: ["#.#", "#.#", "#.#", "#.#", ".#."],
  W: ["#...#", "#...#", "#.#.#", "##.##", "#...#"],
  X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."],
  Z: ["###", "..#", ".#.", "#..", "###"],
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["##.", "..#", ".#.", "#..", "###"],
  "3": ["##.", "..#", ".#.", "..#", "##."],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "##.", "..#", "##."],
  "6": [".##", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", ".#.", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "##."],
  " ": ["..", "..", "..", "..", ".."],
  ":": [".", "#", ".", "#", "."],
  "!": ["#", "#", "#", ".", "#"],
  ".": [".", ".", ".", ".", "#"],
  ",": ["..", "..", "..", ".#", "#."],
  "'": ["#", "#", ".", ".", "."],
  "?": ["##.", "..#", ".#.", "...", ".#."],
  "/": ["..#", "..#", ".#.", "#..", "#.."],
  "-": ["...", "...", "###", "...", "..."],
  "=": ["...", "###", "...", "###", "..."],
  "+": ["...", ".#.", "###", ".#.", "..."],
  "<": ["..#", ".#.", "#..", ".#.", "..#"],
  ">": ["#..", ".#.", "..#", ".#.", "#.."],
};

export const GLYPH_HEIGHT = 5;

export function textWidth(text: string, scale = 1) {
  let width = 0;
  for (const char of text) width += ((GLYPHS[char] ?? GLYPHS["?"])[0].length + 1) * scale;
  return Math.max(0, width - scale);
}

export type Screen = {
  pixels: Uint8Array;
  /**
   * Moves everything drawn from now on by this many pixels, until it is called again: a mission draws its world in
   * world positions with the screen shifted by where its camera is, then shifts back to draw what stays put.
   */
  shift(x: number, y: number): void;
  clear(shade: Shade): void;
  set(x: number, y: number, shade: Shade): void;
  rect(x: number, y: number, width: number, height: number, shade: Shade): void;
  /** Every other pixel, checkerboard: a colour between two neighbours, or a see-through shadow. */
  dither(x: number, y: number, width: number, height: number, shade: Shade): void;
  /** `flip` mirrors it left to right; `tint` paints every pixel of it in one colour, for a silhouette. */
  draw(image: Sprite, x: number, y: number, options?: { flip?: boolean; tint?: Shade }): void;
  /** A circle's outline; `dash` leaves gaps, so it reads as a ripple rather than a wall. */
  ring(x: number, y: number, radius: number, shade: Shade, dash?: number): void;
  text(text: string, x: number, y: number, shade: Shade, options?: { scale?: number; align?: "left" | "center" }): void;
};

export function createScreen(): Screen {
  const pixels = new Uint8Array(SCREEN_WIDTH * SCREEN_HEIGHT);
  let shiftX = 0;
  let shiftY = 0;

  const set = (x: number, y: number, shade: Shade) => {
    x = Math.round(x) + shiftX;
    y = Math.round(y) + shiftY;
    if (x < 0 || y < 0 || x >= SCREEN_WIDTH || y >= SCREEN_HEIGHT) return;
    pixels[y * SCREEN_WIDTH + x] = shade;
  };

  const rect = (x: number, y: number, width: number, height: number, shade: Shade) => {
    const left = Math.max(0, Math.round(x) + shiftX);
    const top = Math.max(0, Math.round(y) + shiftY);
    const right = Math.min(SCREEN_WIDTH, Math.round(x) + shiftX + width);
    const bottom = Math.min(SCREEN_HEIGHT, Math.round(y) + shiftY + height);
    // Wholly off one side. On the top row its end would be below zero, which `fill` counts back from the far end.
    if (right <= left) return;
    for (let row = top; row < bottom; row++) pixels.fill(shade, row * SCREEN_WIDTH + left, row * SCREEN_WIDTH + right);
  };

  return {
    pixels,
    set,
    rect,
    shift(x, y) {
      shiftX = Math.round(x);
      shiftY = Math.round(y);
    },
    clear: (shade) => void pixels.fill(shade),
    dither(x, y, width, height, shade) {
      const left = Math.round(x);
      const top = Math.round(y);
      for (let row = top; row < top + height; row++) {
        for (let column = left; column < left + width; column++) {
          if ((row + column) % 2 === 0) set(column, row, shade);
        }
      }
    },
    draw(image, x, y, options) {
      const left = Math.round(x) + shiftX;
      const top = Math.round(y) + shiftY;
      for (let row = 0; row < image.height; row++) {
        const screenY = top + row;
        if (screenY < 0 || screenY >= SCREEN_HEIGHT) continue;
        for (let column = 0; column < image.width; column++) {
          const shade = image.pixels[row * image.width + (options?.flip ? image.width - 1 - column : column)];
          if (shade === TRANSPARENT) continue;
          const screenX = left + column;
          if (screenX < 0 || screenX >= SCREEN_WIDTH) continue;
          pixels[screenY * SCREEN_WIDTH + screenX] = options?.tint ?? shade;
        }
      }
    },
    ring(x, y, radius, shade, dash = 0) {
      const steps = Math.max(8, Math.ceil(radius * 6.3));
      for (let step = 0; step < steps; step++) {
        if (dash > 0 && Math.floor(step / dash) % 2 === 1) continue;
        const angle = (step / steps) * Math.PI * 2;
        set(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, shade);
      }
    },
    text(text, x, y, shade, options) {
      const scale = options?.scale ?? 1;
      let cursor = Math.round(options?.align === "center" ? x - textWidth(text, scale) / 2 : x);
      for (const char of text) {
        const glyph = GLYPHS[char] ?? GLYPHS["?"];
        glyph.forEach((row, glyphY) => {
          for (let glyphX = 0; glyphX < row.length; glyphX++) {
            if (row[glyphX] === "#") rect(cursor + glyphX * scale, Math.round(y) + glyphY * scale, scale, scale, shade);
          }
        });
        cursor += (glyph[0].length + 1) * scale;
      }
    },
  };
}

/** Writes the screen into RGBA bytes, one pixel per pixel, for a canvas's `ImageData`. */
export function paintScreen(screen: Screen, rgba: Uint8ClampedArray) {
  for (let index = 0; index < screen.pixels.length; index++) {
    const colour = SCREEN_PALETTE[screen.pixels[index]];
    const offset = index * 4;
    rgba[offset] = colour[0];
    rgba[offset + 1] = colour[1];
    rgba[offset + 2] = colour[2];
    rgba[offset + 3] = 255;
  }
}
