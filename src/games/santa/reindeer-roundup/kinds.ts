/**
 * The reindeer of Reindeer Roundup. Most of a herd is plain; the rest are the eight of the old poem, each with one of
 * four tempers, a red-nosed one the others follow, and a few rare coats worth a good deal more. A kind is how a deer
 * behaves and what it is worth; how it looks is the renderer's business, from `coat`, `blanket` and `nose`.
 */

export type Coat = "plain" | "gold" | "frost" | "candy" | "ginger";

/** How a kind differs from a plain deer. Numbers multiply the plain deer's; 1 is no different. */
export type Traits = {
  /** How far off Santa starts to bother it. */
  fear: number;
  /** How fast it moves off when he does. */
  trot: number;
  /** How fast and far the bell sends it. */
  bell: number;
  /** How much it wanders about when left alone. */
  restless: number;
  /** How far it veers from side to side while it is being walked, in radians. A plain deer goes straight. */
  weave: number;
  /** It drifts toward the nearest other deer rather than stand alone. */
  flock: boolean;
  /** Every loose deer nearby drifts toward it. */
  lead: boolean;
  /** It turns as slowly on snow as any deer does on ice. */
  glide: boolean;
  /** It goes for cookies on the snow and eats them. */
  sweetTooth: boolean;
};

const PLAIN: Traits = {
  fear: 1,
  trot: 1,
  bell: 1,
  restless: 1,
  weave: 0,
  flock: false,
  lead: false,
  glide: false,
  sweetTooth: false,
};

export type Temper = "calm" | "swift" | "lively" | "fond" | "stubborn";

const TEMPERS: Record<Temper, Partial<Traits>> = {
  calm: {},
  /** Quick off the mark, and the bell sends it a long way. */
  swift: { trot: 1.25, bell: 1.35 },
  /** Never still, and never in a straight line. */
  lively: { restless: 2.5, weave: 0.55 },
  /** Would rather be with the others. */
  fond: { flock: true },
  /** Lets Santa get close before it budges, and then not fast; the bell, though, it takes badly. */
  stubborn: { fear: 0.6, trot: 0.8, bell: 1.5 },
};

export type DeerKind = {
  id: string;
  /** What the screen calls it, in capitals. */
  name: string;
  points: number;
  coat: Coat;
  /** A named deer wears a blanket in its temper's colour. */
  temper: Temper;
  nose: boolean;
  traits: Traits;
};

function kind(
  id: string,
  name: string,
  points: number,
  options: { coat?: Coat; temper?: Temper; nose?: boolean; traits?: Partial<Traits> } = {},
): DeerKind {
  const temper = options.temper ?? "calm";
  return {
    id,
    name,
    points,
    coat: options.coat ?? "plain",
    temper,
    nose: options.nose === true,
    traits: { ...PLAIN, ...TEMPERS[temper], ...options.traits },
  };
}

/** The eight with names, two to a temper. */
export const NAMED_KINDS: readonly DeerKind[] = [
  kind("dasher", "DASHER", 150, { temper: "swift" }),
  kind("dancer", "DANCER", 150, { temper: "lively" }),
  kind("prancer", "PRANCER", 150, { temper: "lively" }),
  kind("vixen", "VIXEN", 150, { temper: "fond" }),
  kind("comet", "COMET", 150, { temper: "swift" }),
  kind("cupid", "CUPID", 150, { temper: "fond" }),
  kind("donner", "DONNER", 150, { temper: "stubborn" }),
  kind("blitzen", "BLITZEN", 150, { temper: "stubborn" }),
];

/** The rare coats, with how often each turns up against the others. */
export const COAT_KINDS: readonly (DeerKind & { odds: number })[] = [
  { ...kind("candy", "CANDY CANE", 300, { coat: "candy", traits: { weave: 0.7, restless: 2 } }), odds: 3 },
  { ...kind("ginger", "GINGERBREAD", 300, { coat: "ginger", traits: { sweetTooth: true } }), odds: 3 },
  { ...kind("frost", "FROST", 400, { coat: "frost", traits: { glide: true } }), odds: 2 },
  // Skittish, quick, and worth it.
  { ...kind("gold", "GOLDEN", 1000, { coat: "gold", traits: { fear: 1.35, trot: 1.2 } }), odds: 1 },
];

export const PLAIN_KIND = kind("plain", "REINDEER", 100);
export const RED_NOSE_KIND = kind("red-nose", "RED NOSE", 500, { nose: true, traits: { lead: true } });

/** Every kind there is, in the order a list of them reads best. */
export const DEER_KINDS: readonly DeerKind[] = [PLAIN_KIND, ...NAMED_KINDS, RED_NOSE_KIND, ...COAT_KINDS];

const BY_ID = new Map(DEER_KINDS.map((entry) => [entry.id, entry]));

export function deerKind(id: string) {
  return BY_ID.get(id) ?? PLAIN_KIND;
}

/**
 * Picks a level's herd. The first yard is all plain deer; the second has one with a name; a rare coat can turn up from
 * the third, the golden one from the fourth, and the red-nosed one arrives on the fifth and now and then after.
 */
export function pickHerd(random: () => number, number: number, count: number): string[] {
  const herd: string[] = [];
  // In an order of its own each level, so every name comes round.
  const names = NAMED_KINDS.map(({ id }) => id);
  for (let index = names.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [names[index], names[other]] = [names[other], names[index]];
  }
  const coats = COAT_KINDS.filter(({ id }) => id !== "gold" || number >= 4);
  const pickCoat = () => {
    let pick = random() * coats.reduce((sum, coat) => sum + coat.odds, 0);
    return coats.find((coat) => (pick -= coat.odds) < 0) ?? coats[0];
  };

  if (number === 5 || (number > 5 && random() < 0.2)) herd.push(RED_NOSE_KIND.id);
  if (number === 2) herd.push(names.pop()!);
  if (number === 3) herd.push(coats[Math.floor(random() * 2)].id);
  const coatOdds = number >= 3 ? Math.min(0.06 + number * 0.012, 0.2) : 0;
  const nameOdds = number >= 2 ? 0.5 : 0;
  while (herd.length < count) {
    const roll = random();
    const coat = roll < coatOdds ? pickCoat() : undefined;
    // One golden deer to a yard is plenty.
    if (coat != null && !(coat.id === "gold" && herd.includes("gold"))) herd.push(coat.id);
    else if (roll < coatOdds + nameOdds && names.length > 0) herd.push(names.pop()!);
    else herd.push(PLAIN_KIND.id);
  }
  return herd.slice(0, count);
}
