import { dressDeer, MEDAL, STAR } from "../cast";
import {
  DARK,
  GOLD,
  INK,
  LIGHT,
  RED,
  type Screen,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  SNOW,
  textWidth,
  WHITE,
} from "../screen";

import { FEATS } from "./feats";
import { DEER_KINDS } from "./kinds";
import { lookOf } from "./render";
import type { RoundupSave } from "./save";
import type { Medal } from "./sim";

const LEFT = 8;
const RIGHT = SCREEN_WIDTH - 8;
const HEADER = 13;
const FOOTER = 11;

/**
 * The achievements page: everything there is to do, done or not, then the herd book, then the records: the best
 * score, how far any run has got, and the medals. It is taller than the screen, so it scrolls. Returns how far down
 * it can scroll.
 */
export function drawRecords(screen: Screen, save: RoundupSave, scroll: number, today?: string) {
  screen.shift(0, 0);
  screen.clear(SNOW);

  let y = HEADER + 2;
  const row = (label: string, value: string) => {
    screen.text(label, LEFT, y, DARK);
    screen.text(value, RIGHT - textWidth(value), y, INK);
    y += 9;
  };
  const heading = (label: string, count: string) => {
    y += 3;
    screen.text(label, LEFT, y, RED);
    screen.text(count, RIGHT - textWidth(count), y, RED);
    screen.rect(LEFT, y + 7, RIGHT - LEFT, 1, RED);
    y += 12;
  };

  screen.shift(0, -Math.round(scroll));
  // What has been done has its star and says how; a secret keeps how to itself until it is done.
  const earned = FEATS.filter(({ id }) => save.feats.includes(id));
  heading("EARNED", `${earned.length}/${FEATS.length}`);
  for (const feat of FEATS) {
    const done = save.feats.includes(feat.id);
    if (done) screen.draw(STAR, LEFT, y + 1);
    else screen.rect(LEFT + 1, y + 2, 1, 1, DARK);
    screen.text(feat.name, LEFT + 7, y, done ? INK : DARK);
    screen.text(feat.secret && !done ? "???" : feat.how, LEFT + 7, y + 7, done ? DARK : LIGHT);
    y += 17;
  }

  // The herd book: every kind there is, in outline until one has been walked in.
  const known = DEER_KINDS.filter(({ id }) => save.herd.includes(id));
  heading("HERD BOOK", `${known.length}/${DEER_KINDS.length}`);
  DEER_KINDS.forEach((kind, index) => {
    const x = LEFT + 3 + (index % 7) * 20;
    const top = y + Math.floor(index / 7) * 21;
    const image = dressDeer(lookOf(kind)).sideStill;
    if (save.herd.includes(kind.id)) screen.draw(image, x, top);
    else screen.draw(image, x, top, { tint: LIGHT });
  });
  y += 2 * 21 + 1;

  heading("RECORDS", "");
  row("BEST SCORE", String(save.best));
  row("FURTHEST LEVEL", String(save.furthest));
  // Today's daily yard, if it has been played today.
  row("DAILY YARD TODAY", save.daily != null && save.daily.day === today ? String(save.daily.best) : "-");
  // The medals, each with how many levels have earned it.
  const medals = Object.values(save.medals);
  screen.text("MEDALS", LEFT, y + 2, DARK);
  (["gold", "silver", "bronze"] as const).forEach((medal: Medal, index) => {
    const x = 70 + index * 28;
    screen.draw(MEDAL[medal], x, y - 1);
    screen.text(String(medals.filter((got) => got === medal).length), x + 10, y + 2, INK);
  });
  y += 13;
  const height = y + 5;

  // The page's name stays at the top, and how to leave it at the bottom.
  screen.shift(0, 0);
  const middle = SCREEN_WIDTH / 2;
  screen.rect(0, 0, SCREEN_WIDTH, HEADER, INK);
  screen.text("ACHIEVEMENTS", middle, 4, WHITE, { align: "center" });
  screen.rect(0, SCREEN_HEIGHT - FOOTER, SCREEN_WIDTH, FOOTER, INK);
  screen.text("UP/DOWN = SCROLL", LEFT, SCREEN_HEIGHT - 8, WHITE);
  const back = "BELL = BACK";
  screen.text(back, RIGHT - textWidth(back), SCREEN_HEIGHT - 8, GOLD);
  return Math.max(0, height - (SCREEN_HEIGHT - FOOTER));
}
