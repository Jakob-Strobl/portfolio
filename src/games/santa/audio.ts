/**
 * The handheld's speaker. Nothing is recorded: every sound is a few notes played on one of a handful of small
 * instruments built from oscillators, with a hiss for the rest. The notes swell and die away rather than switch on
 * and off, everything goes through a filter that takes the edge off, and a short echo gives it some room, so it sounds
 * like an old handheld remembered kindly rather than like one. The speaker stays silent until the player has pressed
 * something, as browsers require.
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

export type Speaker = {
  play(cue: readonly Note[]): void;
  setMuted(muted: boolean): void;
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

const MASTER_VOLUME = 0.3;
/** Everything above this is filtered away: no hard edges. */
const WARMTH_HZ = 6800;
/** The echo: how late, how loud, and how much of it comes round again, darker each time. */
const ECHO = { seconds: 0.17, level: 0.2, feedback: 0.3, toneHz: 2200 };
const HISS_TONE_HZ = 1800;
/** A mouth: how narrow its resonance is, how much louder that is made, and how much of the plain note goes with it. */
const MOUTH = { q: 2.4, level: 3.2, plain: 0.3 };
/** How long a held note takes to let go at its end, and a silence too small to hear. */
const RELEASE_SECONDS = 0.03;
const SILENCE = 0.0001;

export function createSpeaker(): Speaker {
  let context: AudioContext | undefined;
  /** Where every note goes in: the volume, then the filter, the echo and the limiter. */
  let bus: GainNode | undefined;
  let noise: AudioBuffer | undefined;
  let muted = false;

  const wake = () => {
    if (typeof AudioContext === "undefined") return;
    try {
      if (context == null) {
        context = new AudioContext();
        bus = context.createGain();
        bus.gain.value = muted ? 0 : MASTER_VOLUME;

        const warmth = context.createBiquadFilter();
        warmth.type = "lowpass";
        warmth.frequency.value = WARMTH_HZ;
        warmth.Q.value = 0.5;
        // Keeps a pile of sounds landing at once from clipping.
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -16;
        limiter.knee.value = 24;
        limiter.ratio.value = 4;
        limiter.attack.value = 0.005;
        limiter.release.value = 0.2;
        bus.connect(warmth);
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

        noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
      }
      if (context.state === "suspended") void context.resume();
    } catch (error) {
      console.error("Could not start the game's sound", error);
    }
  };

  return {
    wake,
    setMuted(next) {
      muted = next;
      if (bus != null) bus.gain.value = muted ? 0 : MASTER_VOLUME;
    },
    play(cue) {
      if (context == null || bus == null || muted || context.state !== "running") return;
      const now = context.currentTime;
      for (const note of cue) {
        const shape = VOICES[note.voice ?? "soft"];
        const hiss = note.pitch === "noise";
        const start = now + note.at;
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
        envelope.connect(bus);

        if (note.pitch === "noise") {
          const source = context.createBufferSource();
          source.buffer = noise ?? null;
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
          continue;
        }
        let into: AudioNode = envelope;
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
          into = throat;
        }
        for (const [wave, ratio, level] of shape.partials) {
          const tone = context.createOscillator();
          tone.type = wave;
          tone.frequency.setValueAtTime(note.pitch * ratio, start);
          if (note.slideTo != null) tone.frequency.linearRampToValueAtTime(note.slideTo * ratio, end);
          const mix = context.createGain();
          mix.gain.value = level;
          tone.connect(mix);
          mix.connect(into);
          tone.start(start);
          tone.stop(stop);
        }
      }
    },
    close() {
      void context?.close().catch(() => {});
      context = undefined;
      bus = undefined;
    },
  };
}
