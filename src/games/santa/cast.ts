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

/** How a reindeer is dressed: its coat, a blanket over its back in a colour, and whether its nose is red. */
export type DeerLook = {
  coat?: "plain" | "gold" | "frost" | "candy" | "ginger";
  /** A colour letter (see `sprite`) for a blanket, on a deer with a name. */
  blanket?: string;
  nose?: boolean;
};

type View = "side" | "front" | "back";

/** Where the blanket lies in each view: columns, then rows. The back view keeps its white tail showing. */
const BLANKET: Record<View, { columns: [number, number]; rows: [number, number] }> = {
  side: { columns: [4, 8], rows: [8, 10] },
  front: { columns: [4, 11], rows: [11, 11] },
  back: { columns: [4, 11], rows: [8, 9] },
};

/** Repaints a plain deer's body rows for a look. Legs, outline and eyes are left as they are. */
function dress(rows: readonly string[], view: View, look: DeerLook) {
  const blanket = BLANKET[view];
  return rows.map((row, y) =>
    [...row]
      .map((letter, x) => {
        const covered =
          look.blanket != null &&
          letter === "b" &&
          x >= blanket.columns[0] &&
          x <= blanket.columns[1] &&
          y >= blanket.rows[0] &&
          y <= blanket.rows[1];
        if (covered) return look.blanket;
        // The nose is the one pale pixel on the muzzle: at the tip of it from the side, two across from the front.
        const onMuzzle = view === "side" ? y === 6 && x === 14 : view === "front" && y === 8;
        if (look.nose && letter === "p" && onMuzzle) return "r";
        switch (look.coat) {
          case "gold":
            return letter === "b" ? "y" : letter === "p" ? "w" : letter === "u" ? "b" : letter;
          case "frost":
            return letter === "b" ? "i" : letter === "p" ? "w" : letter === "r" ? "d" : letter;
          case "candy":
            // Striped on the slant, with a green collar so the red reads as stripes.
            return letter === "b"
              ? (x + y) % 4 < 2
                ? "r"
                : "w"
              : letter === "p"
                ? "w"
                : letter === "r"
                  ? "d"
                  : letter;
          case "ginger":
            // Biscuit with dots of icing, an icing collar, and no pale belly.
            return letter === "b" && (x + 2 * y) % 6 === 0
              ? "w"
              : letter === "p"
                ? "b"
                : letter === "r"
                  ? "w"
                  : letter === "u"
                    ? "b"
                    : letter;
          default:
            return letter;
        }
      })
      .join(""),
  );
}

function deerFrames(look: DeerLook) {
  const side = dress(DEER_SIDE_BODY, "side", look);
  const front = dress(DEER_FRONT_BODY, "front", look);
  const back = dress(DEER_BACK_BODY, "back", look);
  return {
    side: [sprite([...side, ...DEER_SIDE_LEGS.stride]), sprite([...side, ...DEER_SIDE_LEGS.gather])],
    sideStill: sprite([...side, ...DEER_SIDE_LEGS.stand]),
    front: [sprite([...front, ...DEER_LEGS.left]), sprite([...front, ...DEER_LEGS.right])],
    frontStill: sprite([...front, ...DEER_LEGS.both]),
    back: [sprite([...back, ...DEER_LEGS.left]), sprite([...back, ...DEER_LEGS.right])],
    backStill: sprite([...back, ...DEER_LEGS.both]),
  };
}

export const DEER = deerFrames({});

const DRESSED = new Map<string, typeof DEER>();

/** The frames of a deer in a look: drawn once, then kept. */
export function dressDeer(look: DeerLook) {
  const key = `${look.coat ?? "plain"}/${look.blanket ?? ""}/${look.nose === true}`;
  let frames = DRESSED.get(key);
  if (frames == null) DRESSED.set(key, (frames = deerFrames(look)));
  return frames;
}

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

/** The same pine before anyone has dressed it: no star, no baubles. A string of lights goes on it in play. */
export const TREE_BARE = sprite([
  ".......kk.......",
  "......kddk......",
  ".....kwwddk.....",
  "....kwdddddk....",
  "...kwddddddkk...",
  "....kddddddk....",
  "...kwwddddddk...",
  "..kwwddddddddk..",
  ".kwddddddddddk..",
  "..kkddddddddkk..",
  "..kwwddddddddk..",
  ".kwwdddddddddkk.",
  "kwddddddddddddkk",
  ".kkkddddddddkkk.",
  "....kkkbkkkk....",
  "......kbbk......",
  "......kbbk......",
  ".....kkkkkk.....",
]);
/** Where the bulbs of a string of lights sit on a tree, from its top left corner. */
export const TREE_BULBS = [
  [7, 3],
  [5, 5],
  [9, 6],
  [4, 8],
  [8, 8],
  [11, 9],
  [5, 11],
  [9, 11],
  [3, 12],
  [12, 12],
] as const;

/** Santa's sleigh, parked by the first stable with a sack in the back. */
export const SLEIGH = sprite([
  "...............kkkk.....",
  "..............kbbbbk....",
  "...kk........kbbubbbk...",
  "..krrk.......kbubbbbk...",
  ".krrrk....kkkkkkkkkkkk..",
  ".krrrkkkkkrrrrrrrrrrrrk.",
  ".krrrrrrrrrrrrrrrrrrrrk.",
  ".kmryyyyyyyyyyyyyyyyrmk.",
  "..kmrrrrrrrrrrrrrrrrmk..",
  "...kkkkkkkkkkkkkkkkkk...",
  "y.....k..........k.....y",
  "yy....k..........k....yy",
  ".yyyyyyyyyyyyyyyyyyyyyy.",
]);

/** A wrapped present: a box in one colour, a ribbon and bow in another. */
function gift(box: string, ribbon: string) {
  return sprite(
    ["..RR.RR..", "...RRR...", "kkkkkkkkk", "kBBBRBBBk", "kRRRRRRRk", "kBBBRBBBk", "kBBBRBBBk", "kkkkkkkkk"].map(
      (row) => row.replaceAll("B", box).replaceAll("R", ribbon),
    ),
  );
}
/** The one that comes over the fence, and the others in the heap beside a stable. */
export const PRESENT = gift("r", "y");
export const PRESENTS = [gift("d", "w"), gift("i", "r"), PRESENT];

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

/** The snowman's hat, and what is left of the snowman once a deer has been through it. */
export const TOP_HAT = sprite(["..kkkkkk..", "..kkkkkk..", "..krrrrk..", "kkkkkkkkkk"]);
export const SNOW_HEAP = sprite([
  "......ww........",
  "...wwwwwwk.yy...",
  "..wwwwwwwwwi....",
  ".wwkwwwwwwwii...",
  "kwwwwwwkwwwiik..",
  ".kkkkkkkkkkkk...",
]);

/** A startled "!" in a bubble, and the sweat of a man who has just lost his reindeer. */
export const ALARM = sprite([".kkk.", "kwrwk", "kwrwk", "kwrwk", "kwwwk", "kwrwk", ".kkk."]);
export const SWEAT = sprite([".k.", ".k.", "kik", "kik", ".k."]);
/** Small marks for a status strip, drawn in one colour with `tint`. */
export const BELL_ICON = sprite(["..k..", ".kkk.", ".kkk.", "kkkkk", "..k.."]);
export const DEER_ICON = sprite(["k.k.k.k", ".kk.kk.", "..kkk..", "..kkk..", "...k..."]);
export const CARROT_ICON = sprite(["...kk", "..kk.", ".kkk.", "kkk..", "kk..."]);
export const MILK_ICON = sprite([".kkk.", "kkkkk", "kkkkk", "kkkkk", ".kkk."]);
/** A string of lights: three bulbs on a wire. */
export const LIGHTS_ICON = sprite(["kkkkk", "k.k.k", "k.k.k", ".....", "....."]);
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

/** An arrow for the screen's edge, toward something it has scrolled away from. `right`, flipped, points left. */
function arrows(fill: string) {
  const paint = (rows: string[]) => sprite(rows.map((row) => row.replaceAll("X", fill)));
  return {
    down: paint(["kkkkkkk", "kXXXXXk", ".kXXXk.", "..kXk..", "...k..."]),
    up: paint(["...k...", "..kXk..", ".kXXXk.", "kXXXXXk", "kkkkkkk"]),
    right: paint(["kk...", "kXk..", "kXXk.", "kXXXk", "kXXk.", "kXk..", "kk..."]),
  };
}
/** Red for a loose deer, gold for a gate with room behind it. */
export const DEER_MARK = arrows("r");
export const GATE_MARK = arrows("y");
