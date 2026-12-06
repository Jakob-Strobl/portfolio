/**
 * Films a run of Reindeer Roundup for the devlog, without a browser or a screen recorder: the game's own rules are
 * stepped frame by frame with an autopilot at the pad, and every frame goes to ffmpeg as it is drawn. Every take has
 * the same camera, sixty frames a second and no dropped frames; the same seed gives the same take again.
 *
 *   bun scripts/capture-reindeer-roundup.ts clean  OUT.mp4 [--seed 41] [--level 1] [--scale 6]
 *   bun scripts/capture-reindeer-roundup.ts cookie OUT.mp4 [--seed 41] [--level 1] [--scale 6]
 *
 * `clean` is one level herded to a full stable, the bell used once or twice out in the yard, and no cookies. `cookie`
 * opens on a run nearly won, two deer in and the third by the gate: a cookie lands at Santa's feet, he eats it, and
 * the belch empties the stable; then the autopilot takes the pad and rounds them all up again. There is no sound: the
 * game's speaker only exists in a browser.
 */
import { spawn } from "node:child_process";

import { herd } from "../src/games/santa/reindeer-roundup/bot";
import { drawRoundup } from "../src/games/santa/reindeer-roundup/render";
import { createRoundup, NO_INPUT, type Roundup, stepRoundup } from "../src/games/santa/reindeer-roundup/sim";
import { createScreen, SCREEN_HEIGHT, SCREEN_PALETTE, SCREEN_WIDTH } from "../src/games/santa/screen";

const FRAMES_PER_SECOND = 60;
/** A still moment before the first step, and time on the ending, for the edit to cut into. */
const LEAD_IN_SECONDS = 0.75;
const HOLD_SECONDS = 3;
/** Give up on a run that hasn't ended by now. */
const LIMIT_SECONDS = 120;

const [take, out, ...flags] = process.argv.slice(2);
const flag = (name: string, fallback: number) => {
  const index = flags.indexOf(`--${name}`);
  return index < 0 ? fallback : Number(flags[index + 1]);
};
if ((take !== "clean" && take !== "cookie") || out == null) {
  console.error(
    "usage: bun scripts/capture-reindeer-roundup.ts clean|cookie OUT.mp4 [--seed 41] [--level 1] [--scale 6]",
  );
  process.exit(1);
}
const seed = flag("seed", 41);
const scale = flag("scale", 6);

const encoder = spawn(
  "ffmpeg",
  [
    "-y",
    "-loglevel",
    "error",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-s",
    `${SCREEN_WIDTH}x${SCREEN_HEIGHT}`,
    "-r",
    String(FRAMES_PER_SECOND),
    "-i",
    "-",
    // Every pixel a clean square, however much it is blown up.
    "-vf",
    `scale=iw*${scale}:ih*${scale}:flags=neighbor`,
    "-c:v",
    "libx264",
    "-crf",
    "10",
    "-preset",
    "slow",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    out,
  ],
  { stdio: ["pipe", "inherit", "inherit"] },
);

const screen = createScreen();
const frame = Buffer.alloc(SCREEN_WIDTH * SCREEN_HEIGHT * 3);
let frames = 0;

async function film(state: Roundup) {
  drawRoundup(screen, state, { action: "BELL" });
  for (let index = 0; index < screen.pixels.length; index++) {
    const [red, green, blue] = SCREEN_PALETTE[screen.pixels[index]];
    frame[index * 3] = red;
    frame[index * 3 + 1] = green;
    frame[index * 3 + 2] = blue;
  }
  frames++;
  // Wait for ffmpeg when it falls behind, rather than queueing frames without end.
  if (!encoder.stdin.write(frame)) await new Promise((resolve) => encoder.stdin.once("drain", resolve));
}

const level = flag("level", 1);
const state = createRoundup(
  take === "cookie" ? { seed, level, cookie: "always", stage: "gate" } : { seed, level, cookie: "never" },
);
for (let step = 0; step < LEAD_IN_SECONDS * FRAMES_PER_SECOND; step++) await film(state);

while (state.mode === "play" && state.tick < LIMIT_SECONDS * FRAMES_PER_SECOND) {
  // In the cookie take Santa stands where he is until he has eaten it; after that he has a herd to fetch.
  const input = take === "clean" ? herd(state, { bell: true }) : state.eaten === 0 ? NO_INPUT : herd(state);
  stepRoundup(state, input);
  await film(state);
}
for (let step = 0; step < HOLD_SECONDS * FRAMES_PER_SECOND; step++) {
  stepRoundup(state, NO_INPUT);
  await film(state);
}

encoder.stdin.end();
const code: number = await new Promise((resolve) => encoder.on("close", resolve));
if (code !== 0) {
  console.error(`ffmpeg exited with ${code}`);
  process.exit(1);
}
console.log(
  `${out}: ${take} take, seed ${seed}, level ${state.level.number} ${state.mode} after ${state.time.toFixed(1)}s, ` +
    `${state.eaten} cookies eaten, ${state.escapes} escapes, ` +
    `${(frames / FRAMES_PER_SECOND).toFixed(1)}s at ${SCREEN_WIDTH * scale}x${SCREEN_HEIGHT * scale}`,
);
if (state.mode !== "cleared") {
  console.error("This seed's run never filled the stable: try another --seed.");
  process.exit(1);
}
