import { sprite } from "./screen";

/**
 * The cast and props every mission shares, drawn in text (see `sprite` for the letters). Santa, his reindeer and the
 * things of his yard look the same wherever they turn up, so a new mission starts from these and adds only what is its
 * own. Bodies are 16 pixels wide and stand on their bottom row.
 */

const SANTA_FRONT_HEAD = [
  ".......kk.......",
  "......kwwk......",
  ".....krrrrk.....",
  "....krrrrrrk....",
  "...kwwwwwwwwk...",
  "...kppppppppk...",
  "...kpkppppkpk...",
];
const SANTA_FRONT_BODY = [
  "..krkwwwwwwkrk..",
  "..krrkwwwwkrrk..",
  "..kwrrrrrrrrwk..",
  "...kkkkyykkkk...",
  "...krrrrrrrrk...",
];
const FEET = {
  both: ["...kkkk..kkkk...", "...kkk....kkk..."],
  left: ["...kkkk..kkkk...", "...kkk.........."],
  right: ["...kkkk..kkkk...", "..........kkk..."],
};

function santaFront(mouth: readonly [string, string], feet: readonly string[] = FEET.both) {
  return sprite([...SANTA_FRONT_HEAD, ...mouth, ...SANTA_FRONT_BODY, ...feet]);
}

const MOUTH_SHUT = ["...kwpprrppwk...", "...kwwwwwwwwk..."] as const;
const MOUTH_OPEN = ["...kwpprrppwk...", "...kwwwkkwwwk..."] as const;
const MOUTH_WIDE = ["...kwpkrrkpwk...", "...kwwkkkkwwk..."] as const;

const SANTA_BACK = [
  ".......kk.......",
  "......kwwk......",
  ".....krrrrk.....",
  "....krrrrrrk....",
  "...kwwwwwwwwk...",
  "...kwwwwwwwwk...",
  "...krwwwwwwrk...",
  "...krrrrrrrrk...",
  "...krrrrrrrrk...",
  "..krkrrrrrrkrk..",
  "..krrkrrrrkrrk..",
  "..kwrrrrrrrrwk..",
  "...kkkkkkkkkk...",
  "...krrrrrrrrk...",
];

const SANTA_SIDE = [
  "......kk........",
  ".....kwwk.......",
  "......krrrk.....",
  ".....krrrrrk....",
  "....kwwwwwwwk...",
  "....kppppppk....",
  "....kpppkpkk....",
  "....kwpppprrk...",
  "....kwwwwwwk....",
  "....krwwwwwk....",
  "...krrkwwwk.....",
  "...krrrwwrk.....",
  "...kkkkkkyk.....",
  "...krrrrrrk.....",
];
const SIDE_FEET = {
  both: ["...kkkkkkkkk....", "....kkk.kkkk...."],
  apart: ["..kkkk.kkkkk....", "..kkk....kkkk..."],
  together: ["....kkkkkk......", "....kkkkkkk....."],
};

export const SANTA = {
  front: [santaFront(MOUTH_SHUT, FEET.left), santaFront(MOUTH_SHUT, FEET.right)],
  frontStill: santaFront(MOUTH_SHUT),
  chew: [santaFront(MOUTH_OPEN), santaFront(MOUTH_SHUT)],
  belch: santaFront(MOUTH_WIDE),
  back: [sprite([...SANTA_BACK, ...FEET.left]), sprite([...SANTA_BACK, ...FEET.right])],
  backStill: sprite([...SANTA_BACK, ...FEET.both]),
  side: [sprite([...SANTA_SIDE, ...SIDE_FEET.apart]), sprite([...SANTA_SIDE, ...SIDE_FEET.together])],
  sideStill: sprite([...SANTA_SIDE, ...SIDE_FEET.both]),
};

/** A reindeer in harness: a red collar with a bell on it. */
const DEER_SIDE_BODY = [
  ".........u.u.u..",
  ".........uuuuu..",
  "..........u.u...",
  "..........kkkk..",
  ".........kbbbbk.",
  ".........kbkbbkk",
  ".........kbbbbpk",
  "..kkkkkkkkrrrkk.",
  ".kbbbbbbbbbybk..",
  "kwbbbbbbbbbbbk..",
  ".kbbbbbbbbbbk...",
  ".kbppppppppk....",
  "..kkkkkkkkkk....",
];
const DEER_SIDE_LEGS = {
  stand: ["..kk.k...kk.k...", "..k..k...k..k...", "..k..k...k..k..."],
  stride: ["..kk.k...kk.k...", ".k...k..k...k...", "k.....kk.....k.."],
  gather: ["...kkk...kkk....", "...k.k...k.k....", "....k.....k....."],
};

const DEER_FRONT_BODY = [
  "..u.u......u.u..",
  "..uuu......uuu..",
  "...u........u...",
  "...uu.kkkk.uu...",
  "....kkbbbbkk....",
  "...kkbbbbbbkk...",
  "....kbkbbkbk....",
  "....kbbbbbbk....",
  ".....kbppbk.....",
  "....kkrrrrkk....",
  "...kbbkyykbbk...",
  "...kbbbbbbbbk...",
  "...kbppppppbk...",
  "...kkkkkkkkkk...",
];
const DEER_BACK_BODY = [
  "..u.u......u.u..",
  "..uuu......uuu..",
  "...u........u...",
  "...uu.kkkk.uu...",
  "....kkbbbbkk....",
  "...kkbbbbbbkk...",
  "....kbbbbbbk....",
  "....krrrrrrk....",
  "...kbbbbbbbbk...",
  "...kbbbbbbbbk...",
  "...kbbbwwbbbk...",
  "...kbbbwwbbbk...",
  "...kbbbbbbbbk...",
  "...kkkkkkkkkk...",
];
const DEER_LEGS = {
  both: ["....kk....kk....", "....kk....kk...."],
  left: ["....kk....kk....", "....kk.........."],
  right: ["....kk....kk....", "..........kk...."],
};

export const DEER = {
  side: [sprite([...DEER_SIDE_BODY, ...DEER_SIDE_LEGS.stride]), sprite([...DEER_SIDE_BODY, ...DEER_SIDE_LEGS.gather])],
  sideStill: sprite([...DEER_SIDE_BODY, ...DEER_SIDE_LEGS.stand]),
  front: [sprite([...DEER_FRONT_BODY, ...DEER_LEGS.left]), sprite([...DEER_FRONT_BODY, ...DEER_LEGS.right])],
  frontStill: sprite([...DEER_FRONT_BODY, ...DEER_LEGS.both]),
  back: [sprite([...DEER_BACK_BODY, ...DEER_LEGS.left]), sprite([...DEER_BACK_BODY, ...DEER_LEGS.right])],
  backStill: sprite([...DEER_BACK_BODY, ...DEER_LEGS.both]),
};

/** Santa after a deer has gone over him, and the print he leaves in the snow when he gets up. */
export const SANTA_FLAT = sprite([
  "..kkkkkkkkkkkk..",
  ".kwrrrppppwwrrk.",
  "kwwrrrpkpkwwyrrk",
  "kwwrrrppppwwrrrk",
  ".kkkkkkkkkkkkkk.",
]);
export const IMPRINT = sprite([
  "....iiii....",
  "...iiiiii...",
  "i...iiii...i",
  "iii.iiii.iii",
  ".iiiiiiiiii.",
  "...iiiiii...",
  "...iiiiii...",
  "...ii..ii...",
  "..iii..iii..",
]);

/** A carrot, and a glass of milk that has somehow not spilled. */
export const CARROT = sprite([
  "....l.d.",
  ".....dd.",
  "....kyk.",
  "...kyyk.",
  "..kyybk.",
  ".kyyk...",
  ".kbk....",
  "..k.....",
]);
export const MILK = sprite([".kkkk.", "kiiiik", "kwwwwk", "kwwwwk", "kwwwwk", "kwwwwk", ".kwwk.", ".kkkk."]);
export const HEART = sprite([".kk.kk.", "krrkrrk", "krrrrrk", ".krrrk.", "..krk..", "...k..."]);
export const STAR = sprite([".y.", "yyy", ".y."]);

/** The cookie whole, then after each bite. */
export const COOKIE = [
  sprite(["..kkk..", ".kyyyk.", "kyuyyyk", "kyyyyuk", "kyyuyyk", ".kyyyk.", "..kkk.."]),
  sprite(["..kk...", ".kyyk..", "kyuyyk.", "kyyyyuk", "kyyuyyk", ".kyyyk.", "..kkk.."]),
  sprite([".......", ".kk....", "kyuk...", "kyyykk.", "kyyuyyk", ".kyyyk.", "..kkk.."]),
  sprite([".......", ".......", ".......", ".kk....", "kyukk..", ".kyyyk.", "..kkk.."]),
];

/** A pine dressed for the season: a star, a few baubles, snow on its boughs. */
export const TREE = sprite([
  ".......yy.......",
  "......kyyk......",
  ".....kwwddk.....",
  "....kwddrddk....",
  "...kwddddddkk...",
  "....kddydddk....",
  "...kwwddddddk...",
  "..kwwddddrdddk..",
  ".kwdddyddddddk..",
  "..kkddddddddkk..",
  "..kwwdddddrdkk..",
  ".kwwdrdddddddkk.",
  "kwdddddddyddddkk",
  ".kkkddddddddkkk.",
  "....kkkbkkkk....",
  "......kbbk......",
  "......kbbk......",
  ".....kkkkkk.....",
]);

export const SNOWMAN = sprite([
  ".....kkkkk......",
  ".....krrrk......",
  "....kkkkkkk.....",
  "....kwwwwwk.....",
  "....kwkwkwk.....",
  "....kwwwyyyk....",
  ".....kwwwk......",
  "...kkrrrrrkk....",
  "..kwwwrkwwwwk...",
  ".kuwwwrwwwwiuk..",
  "u.kwwwwkwwwik.u.",
  "..kwwwwwwwwik...",
  "..kwwwwkwwiik...",
  "...kwwwwiiik....",
  "....kkkkkkk.....",
]);

/** A startled "!" in a bubble, and the sweat of a man who has just lost his reindeer. */
export const ALARM = sprite([".kkk.", "kwrwk", "kwrwk", "kwrwk", "kwwwk", "kwrwk", ".kkk."]);
export const SWEAT = sprite([".k.", ".k.", "kik", "kik", ".k."]);
/** Small marks for a status strip, drawn in one colour with `tint`. */
export const BELL_ICON = sprite(["..k..", ".kkk.", ".kkk.", "kkkkk", "..k.."]);
export const DEER_ICON = sprite(["k.k.k.k", ".kk.kk.", "..kkk..", "..kkk..", "...k..."]);
export const CARROT_ICON = sprite(["...kk", "..kk.", ".kkk.", "kkk..", "kk..."]);
export const MILK_ICON = sprite([".kkk.", "kkkkk", "kkkkk", "kkkkk", ".kkk."]);
export const HEART_ICON = sprite(["kk.kk", "kkkkk", "kkkkk", ".kkk.", "..k.."]);

/** A medal on its ribbon, in each of the three metals. */
function medal(metal: string) {
  return sprite(
    [".rr.rr.", ".rr.rr.", "..r.r..", "..kkk..", ".kXXXk.", "kXXwXXk", "kXXXXXk", ".kXXXk.", "..kkk.."].map((row) =>
      row.replaceAll("X", metal),
    ),
  );
}
export const MEDAL = { gold: medal("y"), silver: medal("i"), bronze: medal("b") };

/** Points down the yard at a deer the screen has scrolled away from; flipped by hand to point up at the gate. */
export const MARK_DOWN = sprite(["kkkkkkk", "krrrrrk", ".krrrk.", "..krk..", "...k..."]);
export const MARK_UP = sprite(["...k...", "..kyk..", ".kyyyk.", "kyyyyyk", "kkkkkkk"]);
