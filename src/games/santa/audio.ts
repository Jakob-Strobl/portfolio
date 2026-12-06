/**
 * The handheld's speaker. Nothing is recorded: every sound is a few notes played on one of a handful of small
 * instruments built from oscillators, with a hiss for the rest. The notes swell and die away rather than switch on
 * and off, everything goes through a filter that takes the edge off, and a short echo gives it some room, so it sounds
 * like an old handheld remembered kindly rather than like one. The speaker stays silent until the player has pressed
 * something, as browsers require. Music is a list of notes too, written out a little ahead of the clock as it goes.
 */

/**
 * The instruments. `soft` is the plain one: a rounded tone that holds for the length of its note. `pure` is a bare
 * whistle. `bell` and `pluck` are struck and ring on after their note: a glockenspiel and a low wooden thump. `jingle`
 * is struck too: one small bell of a sleigh's harness, tinny and soon gone. `reed` is the rude one, for a belch.
 * `chip` is the old square wave, kept for an accent here and there.
 */
export type Voice = "soft" | "pure" | "bell" | "jingle" | "pluck" | "reed" | "chip";

export type Note = {
  /** Pitch in hertz, or `noise` for a hiss. */
  pitch: number | "noise";
  /** When it starts, in seconds after the cue. */
  at: number;
  seconds: number;
  /** Slides to this pitch by the end of the note. For a hiss, slides its `tone` there. */
  slideTo?: number;
  volume?: number;
  /** Which instrument plays it. Left out, `soft`. */
  voice?: Voice;
  /** How bright a hiss is: the pitch above which it is filtered away, in hertz. Low is a thud, high is a rustle. */
  tone?: number;
  /** Seconds to swell from nothing, if not the instrument's own. */
  attack?: number;
  /**
   * A mouth to hear a pitched note through: a resonance at this many hertz, as a vowel has, which slides to `mouthTo`
   * by the end of the note. A low reed with a mouth that closes is most of a belch.
   */
  mouth?: number;
  mouthTo?: number;
};

/** A tune that goes round: the handheld's music. */
export type Track = {
  /** Every note of one turn of it, in the order they start. */
  notes: readonly Note[];
  /** How long one turn is, and one bar of it. Music taken up again starts on a bar. */
  seconds: number;
  bar: number;
};

/** How loud the music and everything else are, each from 0 (off) to `LEVEL_STEPS`, and whether the lot is off. */
export type Levels = { music: number; sfx: number; muted: boolean };
export const LEVEL_STEPS = 10;
export const DEFAULT_LEVELS: Levels = { music: 8, sfx: 8, muted: false };

/** Each step of a level is this many decibels: ears count in ratios, so every step sounds about as big as the last. */
const LEVEL_STEP_DB = 3;

/** What a level does to the signal: nothing at the top, a whisper (27 dB down) at 1, and silence at 0. */
export function levelGain(level: number) {
  if (!(level > 0)) return 0;
  return 10 ** ((-(LEVEL_STEPS - Math.min(LEVEL_STEPS, level)) * LEVEL_STEP_DB) / 20);
}

export type Speaker = {
  play(cue: readonly Note[]): void;
  setLevels(levels: Levels): void;
  /** The music to have playing, or none. It starts, stops and changes on the next `tend`. */
  setMusic(track: Track | undefined): void;
  /** Call every frame: writes out the next quarter of a second of the music. */
  tend(): void;
  /** Call from a key press or tap: the first one switches the speaker on. */
  wake(): void;
  close(): void;
};

type Shape = {
  /** The tones that make it up: a wave, its pitch as a multiple of the note's, and how loud it is in the mix. */
  partials: readonly (readonly [wave: OscillatorType, ratio: number, level: number])[];
  attack: number;
  /** A struck instrument starts dying away at once and rings on this many seconds past its note. 0 holds the note. */
  ring: number;
};

export const VOICES: Record<Voice, Shape> = {
  soft: {
    partials: [
      ["triangle", 1, 1],
      ["sine", 2, 0.2],
    ],
    attack: 0.012,
    ring: 0,
  },
  pure: { partials: [["sine", 1, 1]], attack: 0.015, ring: 0 },
  // The uneven overtones are what make it a bell, and the trace of square wave is the handheld showing through.
  bell: {
    partials: [
      ["sine", 1, 1],
      ["sine", 2.76, 0.35],
      ["sine", 5.4, 0.12],
      ["square", 1, 0.06],
    ],
    attack: 0.003,
    ring: 0.45,
  },
  // Overtones that fit no scale, and gone in a moment: a bell the size of a walnut.
  jingle: {
    partials: [
      ["sine", 1, 1],
      ["sine", 1.34, 0.55],
      ["sine", 1.79, 0.3],
      ["triangle", 2.37, 0.1],
    ],
    attack: 0.002,
    ring: 0.12,
  },
  pluck: {
    partials: [
      ["triangle", 1, 1],
      ["sine", 0.5, 0.35],
    ],
    attack: 0.004,
    ring: 0.18,
  },
  reed: { partials: [["sawtooth", 1, 1]], attack: 0.008, ring: 0 },
  chip: { partials: [["square", 1, 0.5]], attack: 0.004, ring: 0 },
};

/** How loud the whole handheld is, and how far under everything else its music sits when both are set the same. */
const MASTER_VOLUME = 0.44;
const MUSIC_TRIM = 0.28;
/** Everything above this is filtered away: no hard edges. And below this: a small speaker cannot say it anyway. */
const WARMTH_HZ = 6800;
const RUMBLE_HZ = 55;
/** The music is duller again than the rest, so a bell rung over it is still the brightest thing there. */
const MUSIC_TONE_HZ = 3400;
/** The echo: how late, how loud, and how much of it comes round again, darker each time. */
const ECHO = { seconds: 0.17, level: 0.2, feedback: 0.3, toneHz: 2200 };
const HISS_TONE_HZ = 1800;
/** A mouth: how narrow its resonance is, how much louder that is made, and how much of the plain note goes with it. */
const MOUTH = { q: 2.4, level: 3.2, plain: 0.3 };
/** How long a held note takes to let go at its end, and a silence too small to hear. */
const RELEASE_SECONDS = 0.03;
const SILENCE = 0.0001;
/** A level changes over this long, so that it never clicks. */
const LEVEL_GLIDE_SECONDS = 0.02;
/** How far ahead the music is written out, how soon after it is asked for it starts, and how fast it dies away. */
const MUSIC_AHEAD_SECONDS = 0.25;
const MUSIC_LEAD_SECONDS = 0.06;
const MUSIC_FADE_SECONDS = 0.04;

/** Where sound goes in: one way for the music and one for everything else, each with its own level. */
export type Output = { sfx: GainNode; music: GainNode; master: GainNode; noise: AudioBuffer };

/**
 * The handheld's whole speaker on an audio context, a browser's or one that renders to a file: the two ways in, then
 * the volume, the filters at either end, the echo, and a limiter that only works when a pile of sounds lands at once.
 */
export function buildOutput(context: BaseAudioContext): Output {
  const master = context.createGain();
  master.gain.value = MASTER_VOLUME;
  const sfx = context.createGain();
  sfx.connect(master);
  const music = context.createGain();
  const musicTone = context.createBiquadFilter();
  musicTone.type = "lowpass";
  musicTone.frequency.value = MUSIC_TONE_HZ;
  musicTone.Q.value = 0.5;
  music.connect(musicTone);
  musicTone.connect(master);

  const rumble = context.createBiquadFilter();
  rumble.type = "highpass";
  rumble.frequency.value = RUMBLE_HZ;
  rumble.Q.value = 0.7;
  const warmth = context.createBiquadFilter();
  warmth.type = "lowpass";
  warmth.frequency.value = WARMTH_HZ;
  warmth.Q.value = 0.5;
  // Out of the way until the loudest sounds pile up, and then it holds them under full.
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 8;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.12;
  master.connect(rumble);
  rumble.connect(warmth);
  warmth.connect(limiter);
  limiter.connect(context.destination);

  const echo = context.createDelay(1);
  echo.delayTime.value = ECHO.seconds;
  const echoLevel = context.createGain();
  echoLevel.gain.value = ECHO.level;
  const again = context.createGain();
  again.gain.value = ECHO.feedback;
  const dull = context.createBiquadFilter();
  dull.type = "lowpass";
  dull.frequency.value = ECHO.toneHz;
  warmth.connect(echo);
  echo.connect(echoLevel);
  echoLevel.connect(limiter);
  echo.connect(again);
  again.connect(dull);
  dull.connect(echo);

  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
  return { sfx, music, master, noise };
}

/** Sets an output's levels: at once, or gliding there from a moment on its clock, so that a change never clicks. */
export function setOutputLevels(output: Output, levels: Levels, from?: number) {
  const set = (gain: AudioParam, value: number) => {
    if (from == null) gain.value = value;
    else gain.setTargetAtTime(value, from, LEVEL_GLIDE_SECONDS);
  };
  set(output.master.gain, levels.muted ? 0 : MASTER_VOLUME);
  set(output.sfx.gain, levelGain(levels.sfx));
  set(output.music.gain, levelGain(levels.music) * MUSIC_TRIM);
}

/** Writes notes out, to start `at` seconds on the context's clock. Returns what will make their sound. */
export function scheduleNotes(
  context: BaseAudioContext,
  noise: AudioBuffer,
  into: AudioNode,
  notes: readonly Note[],
  at: number,
) {
  const sources: AudioScheduledSourceNode[] = [];
  for (const note of notes) {
    const shape = VOICES[note.voice ?? "soft"];
    const hiss = note.pitch === "noise";
    const start = at + note.at;
    const end = start + note.seconds;
    const attack = Math.min(note.attack ?? (hiss ? 0.005 : shape.attack), note.seconds);
    const peak = note.volume ?? 1;
    const ring = hiss ? 0 : shape.ring;

    // The note's shape in time: up from nothing, then either held and let go, or dying away from the start.
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(SILENCE, start);
    envelope.gain.linearRampToValueAtTime(peak, start + attack);
    let stop: number;
    if (ring > 0) {
      stop = end + ring;
      envelope.gain.exponentialRampToValueAtTime(SILENCE, stop);
    } else {
      const release = Math.min(RELEASE_SECONDS, note.seconds - attack);
      stop = end;
      envelope.gain.setValueAtTime(peak, end - release);
      envelope.gain.linearRampToValueAtTime(SILENCE, end);
    }
    envelope.connect(into);

    if (note.pitch === "noise") {
      const source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const colour = context.createBiquadFilter();
      colour.type = "lowpass";
      colour.Q.value = 0.7;
      colour.frequency.setValueAtTime(note.tone ?? HISS_TONE_HZ, start);
      if (note.slideTo != null) colour.frequency.linearRampToValueAtTime(note.slideTo, end);
      source.connect(colour);
      colour.connect(envelope);
      source.start(start);
      source.stop(stop);
      sources.push(source);
      continue;
    }
    let voice: AudioNode = envelope;
    if (note.mouth != null) {
      const throat = context.createGain();
      const mouth = context.createBiquadFilter();
      mouth.type = "bandpass";
      mouth.Q.value = MOUTH.q;
      mouth.frequency.setValueAtTime(note.mouth, start);
      if (note.mouthTo != null) mouth.frequency.linearRampToValueAtTime(note.mouthTo, end);
      const voiced = context.createGain();
      voiced.gain.value = MOUTH.level;
      const plain = context.createGain();
      plain.gain.value = MOUTH.plain;
      throat.connect(mouth);
      mouth.connect(voiced);
      voiced.connect(envelope);
      throat.connect(plain);
      plain.connect(envelope);
      voice = throat;
    }
    for (const [wave, ratio, level] of shape.partials) {
      const tone = context.createOscillator();
      tone.type = wave;
      tone.frequency.setValueAtTime(note.pitch * ratio, start);
      if (note.slideTo != null) tone.frequency.linearRampToValueAtTime(note.slideTo * ratio, end);
      const mix = context.createGain();
      mix.gain.value = level;
      tone.connect(mix);
      mix.connect(voice);
      tone.start(start);
      tone.stop(stop);
      sources.push(tone);
    }
  }
  return sources;
}

/** Music in the middle of being played: where on the clock its first bar began, and how far it has been written out. */
type Playing = {
  track: Track;
  /** Its own way in, so that it can be faded out without touching whatever music comes next. */
  gate: GainNode;
  origin: number;
  lap: number;
  index: number;
  sources: { node: AudioScheduledSourceNode; until: number }[];
};

export function createSpeaker(): Speaker {
  let context: AudioContext | undefined;
  let output: Output | undefined;
  let levels = DEFAULT_LEVELS;
  let wanted: Track | undefined;
  let playing: Playing | undefined;
  /** How far round each tune was when it was last stopped. */
  const left = new Map<Track, number>();

  const applyLevels = (glide: boolean) => {
    if (context != null && output != null) setOutputLevels(output, levels, glide ? context.currentTime : undefined);
  };

  const wake = () => {
    if (typeof AudioContext === "undefined") return;
    try {
      if (context == null) {
        context = new AudioContext();
        output = buildOutput(context);
        applyLevels(false);
      }
      if (context.state === "suspended") void context.resume();
    } catch (error) {
      console.error("Could not start the game's sound", error);
    }
  };

  const stopMusic = () => {
    if (context == null || playing == null) return;
    const now = context.currentTime;
    const { track, gate, origin, sources } = playing;
    playing = undefined;
    left.set(track, (((now - origin) % track.seconds) + track.seconds) % track.seconds);
    gate.gain.setTargetAtTime(0, now, MUSIC_FADE_SECONDS);
    for (const { node } of sources) {
      try {
        node.stop(now + MUSIC_FADE_SECONDS * 5);
      } catch {
        // One that has already rung out.
      }
    }
  };

  const startMusic = (track: Track) => {
    if (context == null || output == null) return;
    // From the top the first time, and after that from the bar after the one it was stopped in.
    const was = left.get(track);
    const from = was == null ? 0 : (Math.ceil(was / track.bar - 1e-6) * track.bar) % track.seconds;
    const gate = context.createGain();
    gate.connect(output.music);
    const first = track.notes.findIndex((note) => note.at >= from - 1e-6);
    playing = {
      track,
      gate,
      origin: context.currentTime + MUSIC_LEAD_SECONDS - from,
      lap: first < 0 ? 1 : 0,
      index: Math.max(0, first),
      sources: [],
    };
  };

  return {
    wake,
    setLevels(next) {
      levels = { ...next };
      applyLevels(true);
    },
    setMusic(track) {
      wanted = track;
    },
    tend() {
      if (context == null || output == null || context.state !== "running") return;
      const audible = !levels.muted && levels.music > 0 && (wanted?.notes.length ?? 0) > 0;
      const next = audible ? wanted : undefined;
      if (playing?.track !== next) {
        stopMusic();
        if (next != null) startMusic(next);
      }
      if (playing == null) return;
      const now = context.currentTime;
      const { track } = playing;
      const timeOf = () =>
        (playing?.origin ?? 0) + (playing?.lap ?? 0) * track.seconds + track.notes[playing?.index ?? 0].at;
      // After a long stall (a tab left in the background) it takes the tune up where it would have got to.
      if (now - timeOf() > 0.5) {
        const round = (now - playing.origin) / track.seconds;
        const within = (round - Math.floor(round)) * track.seconds;
        const first = track.notes.findIndex((note) => note.at >= within);
        playing.lap = Math.floor(round) + (first < 0 ? 1 : 0);
        playing.index = Math.max(0, first);
      }
      for (let written = 0; written < 64; written++) {
        const note = track.notes[playing.index];
        const time = timeOf();
        if (time > now + MUSIC_AHEAD_SECONDS) break;
        // A note whose moment has passed is left out, not played late.
        if (time >= now - 0.01) {
          const until = time + note.seconds + 1;
          for (const node of scheduleNotes(context, output.noise, playing.gate, [{ ...note, at: 0 }], time)) {
            playing.sources.push({ node, until });
          }
        }
        playing.index++;
        if (playing.index >= track.notes.length) {
          playing.index = 0;
          playing.lap++;
        }
      }
      playing.sources = playing.sources.filter(({ until }) => until > now);
    },
    play(cue) {
      if (context == null || output == null || context.state !== "running") return;
      if (levels.muted || levels.sfx <= 0) return;
      scheduleNotes(context, output.noise, output.sfx, cue, context.currentTime);
    },
    close() {
      void context?.close().catch(() => {});
      context = undefined;
      output = undefined;
      playing = undefined;
    },
  };
}
