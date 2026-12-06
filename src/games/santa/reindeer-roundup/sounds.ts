import type { Note, Voice } from "../audio";

import type { RoundupEvent } from "./sim";

/** A run of notes on one instrument, each starting as the one before ends. A pitch of 0 is a rest. */
function tune(
  voice: Voice,
  pitches: readonly number[],
  step: number,
  options: { hold?: number; volume?: number } = {},
) {
  return pitches.flatMap((pitch, index): Note[] =>
    pitch === 0
      ? []
      : [{ pitch, at: index * step, seconds: step * (options.hold ?? 0.9), voice, volume: options.volume }],
  );
}

const EIGHTH = 0.13;
/** The first line of Jingle Bells, for a full stable: on bells, with a soft line an octave down under it. */
const JINGLE_PITCHES = [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659];
const JINGLE: readonly Note[] = [
  ...tune("bell", JINGLE_PITCHES, EIGHTH, { volume: 0.7 }),
  ...tune(
    "soft",
    JINGLE_PITCHES.map((pitch) => pitch / 2),
    EIGHTH,
    { volume: 0.25 },
  ),
];

/**
 * From the boots up, and soon over: ten quick flaps of a low reed, its octave on top so that a phone's small speaker
 * has something to say, a rumble underneath, and a last low note heard through a mouth as it shuts. The one sound in
 * the game that is not meant to be nice.
 */
const BELCH_SECONDS = 0.45;
const BELCH: readonly Note[] = [
  // Ten quick flaps, each lower than the last, alternating high and low.
  ...Array.from({ length: 10 }, (_, index): Note => {
    const pitch = (index % 2 === 0 ? 86 : 64) - index * 2.4;
    return { pitch, slideTo: pitch - 6, at: index * 0.045, seconds: 0.055, voice: "reed", volume: 0.8 };
  }),
  { pitch: 168, slideTo: 104, at: 0, seconds: BELCH_SECONDS, voice: "chip", volume: 0.3 },
  { pitch: "noise", at: 0.03, seconds: 0.34, volume: 0.3, tone: 900, slideTo: 400 },
  // Something low underneath, from the stomach.
  { pitch: 46, slideTo: 38, at: 0, seconds: BELCH_SECONDS, voice: "reed", volume: 0.26, mouth: 420, mouthTo: 320 },
  // And the mouth closing on the last of it.
  { pitch: 49, slideTo: 37, at: BELCH_SECONDS, seconds: 0.2, voice: "reed", volume: 0.7, mouth: 420, mouthTo: 260 },
];

/**
 * Santa's bell is a strap of sleigh bells: three shakes, each fainter, and in each a few small bells that do not
 * quite land together.
 */
const SLEIGH_BELLS = [2093, 2637, 3136];
const SHAKE: readonly Note[] = [0, 0.085, 0.17].flatMap((at, shake) =>
  SLEIGH_BELLS.map((pitch, index): Note => ({
    pitch,
    // The second shake is the strap coming back: the same bells, the other way round.
    at: at + (shake === 1 ? 2 - index : index) * 0.012,
    seconds: 0.03,
    voice: "jingle",
    volume: 0.26 - shake * 0.05,
  })),
);

/** What each thing that happens in a run sounds like. */
export const SOUNDS: Record<RoundupEvent, readonly Note[]> = {
  bell: SHAKE,
  "bell-wait": [{ pitch: 196, at: 0, seconds: 0.05, voice: "pluck", volume: 0.4 }],
  penned: tune("bell", [523, 659, 784], 0.07, { volume: 0.5 }),
  spooked: [{ pitch: 880, slideTo: 392, at: 0, seconds: 0.22, volume: 0.45 }],
  dash: [{ pitch: 587, slideTo: 880, at: 0, seconds: 0.1, volume: 0.5 }],
  cleared: JINGLE,
  next: tune("bell", [523, 784], 0.08, { volume: 0.5 }),
  over: [262, 247, 233, 220, 196, 165].map((pitch, index): Note => ({
    pitch,
    at: index * 0.16,
    seconds: index === 5 ? 0.5 : 0.15,
    volume: 0.6,
  })),

  swap: [{ pitch: 880, at: 0, seconds: 0.04, voice: "pluck", volume: 0.45 }],
  // Something coming over the fence whistles as it falls.
  toss: [{ pitch: 932, slideTo: 440, at: 0, seconds: 0.5, voice: "pure", volume: 0.26 }],
  pickup: tune("bell", [784, 1175], 0.06, { volume: 0.45 }),
  drop: [{ pitch: 330, slideTo: 220, at: 0, seconds: 0.08, voice: "pluck", volume: 0.6 }],
  nibble: [{ pitch: "noise", at: 0, seconds: 0.045, volume: 0.9, tone: 2400 }],
  sip: [0, 0.2, 0.4, 0.6].map((at): Note => ({
    pitch: 392,
    slideTo: 330,
    at,
    seconds: 0.11,
    voice: "pure",
    volume: 0.42,
  })),
  ahh: tune("soft", [659, 784, 1047], 0.1, { hold: 1.4, volume: 0.5 }),
  heart: [
    { pitch: 1047, at: 0.45, seconds: 0.07, voice: "bell", volume: 0.5 },
    { pitch: 1319, at: 0.52, seconds: 0.14, voice: "bell", volume: 0.5 },
  ],
  hurt: [{ pitch: 311, slideTo: 196, at: 0.05, seconds: 0.22, volume: 0.6 }],
  trample: [
    { pitch: "noise", at: 0, seconds: 0.14, volume: 0.7, tone: 700 },
    { pitch: 110, slideTo: 55, at: 0, seconds: 0.18, voice: "pluck", volume: 0.9 },
  ],
  // The wind gets up: a hiss that swells and brightens.
  gust: [{ pitch: "noise", at: 0, seconds: 1.1, volume: 0.3, tone: 350, slideTo: 1500, attack: 0.45 }],
  // A snowman going over: a soft thump, and something of his rolling away.
  crash: [
    { pitch: "noise", at: 0, seconds: 0.24, volume: 0.5, tone: 1100, slideTo: 300 },
    { pitch: 196, slideTo: 82, at: 0, seconds: 0.25, voice: "pluck", volume: 0.7 },
    ...tune("bell", [523, 659], 0.1, { volume: 0.3 }).map((note) => ({ ...note, at: note.at + 0.26 })),
  ],
  feat: tune("bell", [784, 988, 1175, 1568], 0.1, { volume: 0.5 }).map((note) => ({ ...note, at: note.at + 0.1 })),
  // Paper coming off, then what was inside: the same rising three notes it always was, a step down, where they are
  // in the key of the yard's tune.
  present: [
    { pitch: "noise", at: 0, seconds: 0.09, volume: 0.35, tone: 2200, slideTo: 900 },
    ...tune("bell", [587, 784, 988], 0.07, { volume: 0.45 }).map((note) => ({ ...note, at: note.at + 0.08 })),
  ],
  // A string of lights coming on, one bulb after another.
  lights: tune("jingle", [1319, 1568, 1760, 2093, 2637], 0.06, { volume: 0.3 }),
  hat: tune("bell", [392, 523, 659, 784], 0.09, { volume: 0.5 }),
  "hat-off": [{ pitch: 392, slideTo: 262, at: 0, seconds: 0.2, volume: 0.35 }],

  cookie: [{ pitch: 1245, slideTo: 466, at: 0, seconds: 0.55, voice: "pure", volume: 0.32 }],
  land: [
    { pitch: 196, slideTo: 147, at: 0, seconds: 0.06, voice: "pluck", volume: 0.6 },
    { pitch: "noise", at: 0, seconds: 0.05, volume: 0.25, tone: 800 },
  ],
  // A deer off a ledge: up, a quick rising whistle; and down into the snow, hooves first.
  leap: [{ pitch: 523, slideTo: 1047, at: 0, seconds: 0.12, voice: "pure", volume: 0.3 }],
  alight: [
    { pitch: 147, slideTo: 98, at: 0, seconds: 0.07, voice: "pluck", volume: 0.5 },
    { pitch: "noise", at: 0, seconds: 0.07, volume: 0.3, tone: 600 },
  ],
  spot: tune("bell", [988, 1319], 0.06, { volume: 0.4 }),
  catch: tune("pluck", [659, 880], 0.05, { volume: 0.5 }),
  munch: [{ pitch: "noise", at: 0, seconds: 0.07, volume: 0.9, tone: 1800 }],
  belch: BELCH,
  // The herd leaving: a run down the scale, and hooves.
  scatter: [
    ...tune("soft", [1047, 784, 659, 523, 392, 330], 0.05, { volume: 0.5 }),
    { pitch: "noise", at: 0.05, seconds: 0.35, volume: 0.35, tone: 900 },
  ],
};
