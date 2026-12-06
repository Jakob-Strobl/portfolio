import type { Note, Track, Voice } from "../audio";

/**
 * The yard's tune: a trot in C, which is the key the bells, the pickups and the jingle for a full stable are all in,
 * so nothing that happens in a yard is ever out of tune with it. Each beat is a long step and a short one, as a
 * sleigh horse goes. It is thirty-two bars, a little over a minute: a tune, an answer to it, and then both again
 * with a glockenspiel and a second voice joining in.
 */
const BEAT_SECONDS = 0.5;
const BEATS_IN_BAR = 4;
/** A beat is three ticks: the long step is two of them and the short one is one. */
const TICKS_IN_BEAT = 3;
const TICK_SECONDS = BEAT_SECONDS / TICKS_IN_BEAT;
const TICKS_IN_BAR = BEATS_IN_BAR * TICKS_IN_BEAT;
export const MUSIC_BAR_SECONDS = BEAT_SECONDS * BEATS_IN_BAR;

const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The pitch of a note by its name, `A4` being the A of a tuning fork. */
export function pitchOf(name: string) {
  const parts = /^([A-G])(\d)$/.exec(name);
  if (parts == null) throw new Error(`Not a note: ${name}`);
  return 440 * 2 ** ((SEMITONES[parts[1]] - 9) / 12 + Number(parts[2]) - 4);
}

type Part = { voice: Voice; volume: number; hold: number };

/**
 * A line of music from its score: bars set apart by `|`, and in each bar notes as `E5:3`, a name and how many ticks
 * it lasts, with `-` for a rest. A bar that does not add up is a slip of the pen, and says so.
 */
function line(part: Part, score: string, bar: number): Note[] {
  return score.split("|").flatMap((written, index) => {
    let tick = 0;
    const notes: Note[] = [];
    for (const token of written.trim().split(/\s+/)) {
      const [name, length] = token.split(":");
      const ticks = Number(length);
      if (name !== "-") {
        notes.push({
          pitch: pitchOf(name),
          at: ((bar + index) * TICKS_IN_BAR + tick) * TICK_SECONDS,
          seconds: ticks * TICK_SECONDS * part.hold,
          voice: part.voice,
          volume: part.volume,
        });
      }
      tick += ticks;
    }
    if (tick !== TICKS_IN_BAR) throw new Error(`Bar ${bar + index + 1} is ${tick} ticks long: ${written.trim()}`);
    return notes;
  });
}

/** What goes under a chord: its root and its fifth for the bass, and two notes of it for the offbeats. */
const CHORDS: Record<string, { low: [string, string]; high: [string, string] }> = {
  C: { low: ["C3", "G3"], high: ["E4", "G4"] },
  Am: { low: ["A2", "E3"], high: ["E4", "A4"] },
  F: { low: ["F3", "C3"], high: ["F4", "A4"] },
  G: { low: ["G3", "D3"], high: ["D4", "G4"] },
  Dm: { low: ["D3", "A2"], high: ["F4", "A4"] },
};

const LEAD: Part = { voice: "soft", volume: 0.5, hold: 0.92 };
const SECOND: Part = { voice: "pure", volume: 0.2, hold: 0.95 };
const SPARKLE: Part = { voice: "bell", volume: 0.14, hold: 0.5 };
const BASS = { voice: "pluck", volume: 0.55 } as const;
const OFFBEAT = { voice: "soft", volume: 0.15 } as const;

/**
 * The bottom of it: a low note on the first and third beats and a soft pair of notes on the second and fourth. The
 * chords are given two to a bar; a bar that stays on one chord goes root then fifth in the bass.
 */
function under(chords: string, bar: number): Note[] {
  return chords.split("|").flatMap((written, index) => {
    const halves = written.trim().split(/\s+/);
    const [first, second = first] = halves;
    return [first, second].flatMap((name, half): Note[] => {
      const chord = CHORDS[name];
      const start = ((bar + index) * TICKS_IN_BAR + half * (TICKS_IN_BAR / 2)) * TICK_SECONDS;
      const low = half === 1 && second === first ? chord.low[1] : chord.low[0];
      return [
        { pitch: pitchOf(low), at: start, seconds: TICK_SECONDS * 2, ...BASS },
        ...chord.high.map((high): Note => ({
          pitch: pitchOf(high),
          at: start + TICKS_IN_BEAT * TICK_SECONDS,
          seconds: TICK_SECONDS * 0.8,
          ...OFFBEAT,
        })),
      ];
    });
  });
}

const TUNE = `
  E5:3 C5:2 D5:1 E5:3 G5:3 | A5:6 G5:2 E5:1 G5:3 | F5:3 D5:2 E5:1 F5:3 A5:3 | G5:6 B4:2 D5:1 G5:3 |
  E5:3 C5:2 D5:1 E5:3 G5:3 | A5:6 C6:2 A5:1 G5:3 | F5:3 A5:2 F5:1 D5:3 B4:3 | C5:9 -:3`;
const TUNE_CHORDS = "C | Am | F | G | C | Am | Dm G | C";

const ANSWER = `
  A5:6 F5:3 A5:3 | G5:6 E5:3 C5:3 | A5:6 F5:3 C6:3 | G5:9 -:3 |
  F5:2 E5:1 D5:3 F5:2 E5:1 D5:3 | E5:2 D5:1 C5:3 E5:2 D5:1 C5:3 | A4:3 C5:3 F5:3 A5:3 | G5:6 B4:2 C5:1 D5:3`;
const ANSWER_CHORDS = "F | C | F | C | Dm | Am | F | G";

/** The second time round: a glockenspiel on the first beat of each bar of the tune, an octave over it. */
const TUNE_SPARKLE = `
  E6:3 -:9 | A6:3 -:9 | F6:3 -:9 | G6:3 -:9 |
  E6:3 -:9 | A6:3 -:9 | F6:3 -:9 | C6:3 E6:3 G6:3 -:3`;
/** And a second voice a third under the long notes of the answer. */
const ANSWER_SECOND = `
  F5:6 -:6 | E5:6 -:6 | F5:6 -:6 | E5:9 -:3 |
  -:12 | -:12 | F4:3 A4:3 C5:3 F5:3 | D5:6 -:6`;

const SECTION_BARS = 8;

const NOTES: Note[] = [
  ...line(LEAD, TUNE, 0),
  ...under(TUNE_CHORDS, 0),
  ...line(LEAD, ANSWER, SECTION_BARS),
  ...under(ANSWER_CHORDS, SECTION_BARS),
  ...line(LEAD, TUNE, SECTION_BARS * 2),
  ...line(SPARKLE, TUNE_SPARKLE, SECTION_BARS * 2),
  ...under(TUNE_CHORDS, SECTION_BARS * 2),
  ...line(LEAD, ANSWER, SECTION_BARS * 3),
  ...line(SECOND, ANSWER_SECOND, SECTION_BARS * 3),
  ...under(ANSWER_CHORDS, SECTION_BARS * 3),
].sort((a, b) => a.at - b.at);

export const ROUNDUP_MUSIC: Track = {
  notes: NOTES,
  seconds: SECTION_BARS * 4 * MUSIC_BAR_SECONDS,
  bar: MUSIC_BAR_SECONDS,
};
