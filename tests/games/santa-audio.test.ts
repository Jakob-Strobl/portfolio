import {
  createSpeaker,
  DEFAULT_LEVELS,
  LEVEL_STEPS,
  levelGain,
  type Note,
  type Track,
  VOICES,
} from "../../src/games/santa/audio";
import { MUSIC_BAR_SECONDS, pitchOf, ROUNDUP_MUSIC } from "../../src/games/santa/reindeer-roundup/music";
import { SOUNDS } from "../../src/games/santa/reindeer-roundup/sounds";

type Call = [method: string, ...values: number[]];

/** Just enough of a browser's audio to see what the speaker asks of it. */
function fakeAudio() {
  const made: { kind: string; node: Record<string, unknown> }[] = [];
  const param = (value = 0) => {
    const calls: Call[] = [];
    const record =
      (method: string) =>
      (...values: number[]) =>
        void calls.push([method, ...values]);
    return {
      value,
      calls,
      setValueAtTime: record("setValueAtTime"),
      linearRampToValueAtTime: record("linearRampToValueAtTime"),
      exponentialRampToValueAtTime: record("exponentialRampToValueAtTime"),
      setTargetAtTime: record("setTargetAtTime"),
    };
  };
  const node = (kind: string, fields: Record<string, unknown> = {}) => {
    const started: number[] = [];
    const stopped: number[] = [];
    const made_ = {
      ...fields,
      started,
      stopped,
      connect: () => {},
      start: (time: number) => void started.push(time),
      stop: (time: number) => void stopped.push(time),
    };
    made.push({ kind, node: made_ });
    return made_;
  };
  const clock = { now: 10 };
  class FakeAudioContext {
    get currentTime() {
      return clock.now;
    }
    state = "running";
    sampleRate = 8000;
    destination = {};
    createGain = () => node("gain", { gain: param(1) });
    createOscillator = () => node("oscillator", { type: "sine", frequency: param(440) });
    createBiquadFilter = () => node("filter", { type: "lowpass", frequency: param(350), Q: param(1) });
    createDelay = () => node("delay", { delayTime: param(0) });
    createDynamicsCompressor = () =>
      node("compressor", {
        threshold: param(-24),
        knee: param(30),
        ratio: param(12),
        attack: param(0.003),
        release: param(0.25),
      });
    createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
    createBufferSource = () => node("hiss", { buffer: null, loop: false });
    resume = () => Promise.resolve();
    close = () => Promise.resolve();
  }
  vi.stubGlobal("AudioContext", FakeAudioContext);
  const of = (kind: string) => made.filter((entry) => entry.kind === kind).map((entry) => entry.node);
  return { made, of, clock, forget: () => void (made.length = 0) };
}

type FakeParam = { value: number; calls: Call[] };

describe("Santa handheld speaker", () => {
  afterEach(() => vi.unstubAllGlobals());

  const note: Note = { pitch: 440, at: 0.5, seconds: 0.2, voice: "bell", volume: 0.5 };

  it("stays silent until it is woken, and when it is muted", () => {
    const audio = fakeAudio();
    const speaker = createSpeaker();
    speaker.play([note]);
    expect(audio.made).toHaveLength(0);

    speaker.wake();
    // One limiter, one echo, and the filters that soften the lot.
    expect(audio.of("compressor")).toHaveLength(1);
    expect(audio.of("delay")).toHaveLength(1);
    expect(audio.of("filter").length).toBeGreaterThanOrEqual(2);
    audio.forget();

    speaker.setLevels({ ...DEFAULT_LEVELS, muted: true });
    speaker.play([note]);
    expect(audio.made).toHaveLength(0);
    // With the effects at nothing too, though the music may be playing.
    speaker.setLevels({ ...DEFAULT_LEVELS, sfx: 0 });
    speaker.play([note]);
    expect(audio.made).toHaveLength(0);
    speaker.setLevels(DEFAULT_LEVELS);
    speaker.play([note]);
    expect(audio.of("oscillator")).toHaveLength(VOICES.bell.partials.length);
  });

  it("counts its levels in even steps of loudness, from full at the top to nothing at 0", () => {
    expect(levelGain(LEVEL_STEPS)).toBe(1);
    expect(levelGain(0)).toBe(0);
    expect(levelGain(-3)).toBe(0);
    expect(levelGain(99)).toBe(1);
    for (let level = 2; level <= LEVEL_STEPS; level++) {
      // Each step up is 3 dB: the same again to the ear, every time.
      expect(20 * Math.log10(levelGain(level) / levelGain(level - 1))).toBeCloseTo(3, 6);
    }
    // The lowest step is a whisper, not silence.
    expect(levelGain(1)).toBeGreaterThan(0.03);

    // A change glides, so that it never clicks; the music and the rest each have a level of their own, and off is off.
    const audio = fakeAudio();
    const speaker = createSpeaker();
    speaker.wake();
    const glides = () =>
      audio
        .of("gain")
        .flatMap((gain) => (gain.gain as FakeParam).calls)
        .filter(([method]) => method === "setTargetAtTime");
    expect(glides()).toHaveLength(0);
    speaker.setLevels({ music: LEVEL_STEPS, sfx: 0, muted: false });
    const targets = glides().map(([, value]) => value);
    expect(targets).toHaveLength(3);
    expect(targets).toContain(0);
    expect(targets.filter((value) => value > 0)).toHaveLength(2);
    // Switched off, it is the whole speaker that goes to nothing: the effects, at full now, are no longer what is 0.
    speaker.setLevels({ music: LEVEL_STEPS, sfx: LEVEL_STEPS, muted: true });
    expect(glides()).toHaveLength(6);
    expect(glides().filter(([, value]) => value === 0)).toHaveLength(2);
  });

  it("swells a note in from nothing and lets a struck one ring on past its end", () => {
    const audio = fakeAudio();
    const speaker = createSpeaker();
    speaker.wake();
    audio.forget();
    speaker.play([note]);

    const start = 10 + note.at;
    const end = start + note.seconds;
    const tones = audio.of("oscillator");
    expect(tones.map((tone) => (tone.frequency as FakeParam).calls[0])).toEqual(
      VOICES.bell.partials.map(([, ratio]) => ["setValueAtTime", 440 * ratio, start]),
    );
    for (const tone of tones) {
      expect(tone.started).toEqual([start]);
      expect(tone.stopped).toEqual([end + VOICES.bell.ring]);
    }
    // The first gain made for a note is its envelope: from silence, up to its volume, and away.
    const [envelope] = audio.of("gain");
    const { calls } = envelope.gain as FakeParam;
    expect(calls[0][0]).toBe("setValueAtTime");
    expect(calls[0][1]).toBeLessThan(0.001);
    expect(calls[1]).toEqual(["linearRampToValueAtTime", 0.5, start + VOICES.bell.attack]);
    expect(calls.at(-1)?.[0]).toBe("exponentialRampToValueAtTime");
    // An exponential ramp can't go to nothing: a browser throws.
    expect(calls.at(-1)?.[1]).toBeGreaterThan(0);

    audio.forget();
    speaker.play([{ ...note, voice: "soft" }]);
    for (const tone of audio.of("oscillator")) expect(tone.stopped).toEqual([end]);
  });

  it("plays a hiss through a filter, brighter or duller as the note asks, and slides it", () => {
    const audio = fakeAudio();
    const speaker = createSpeaker();
    speaker.wake();
    audio.forget();
    speaker.play([{ pitch: "noise", at: 0, seconds: 1.5, tone: 400, slideTo: 1600 }]);

    expect(audio.of("oscillator")).toHaveLength(0);
    const [hiss] = audio.of("hiss");
    // Longer than the hiss that was recorded for it, so it goes round.
    expect(hiss.loop).toBe(true);
    expect(hiss.stopped).toEqual([11.5]);
    const [colour] = audio.of("filter");
    expect((colour.frequency as FakeParam).calls).toEqual([
      ["setValueAtTime", 400, 10],
      ["linearRampToValueAtTime", 1600, 11.5],
    ]);
  });

  it("gives a pitched note a mouth to be heard through, which can close as the note goes", () => {
    const audio = fakeAudio();
    const speaker = createSpeaker();
    speaker.wake();
    audio.forget();
    speaker.play([{ pitch: 70, at: 0, seconds: 0.5, voice: "reed", mouth: 780, mouthTo: 400 }]);

    const [mouth] = audio.of("filter");
    expect(mouth.type).toBe("bandpass");
    expect((mouth.frequency as FakeParam).calls).toEqual([
      ["setValueAtTime", 780, 10],
      ["linearRampToValueAtTime", 400, 10.5],
    ]);
    // The pitch itself is left alone.
    const [tone] = audio.of("oscillator");
    expect((tone.frequency as FakeParam).calls).toEqual([["setValueAtTime", 70, 10]]);

    audio.forget();
    speaker.play([{ pitch: 70, at: 0, seconds: 0.5, voice: "reed" }]);
    expect(audio.of("filter")).toHaveLength(0);
  });

  it("rings the bell softly: small bells, none of them held", () => {
    for (const each of SOUNDS.bell) {
      expect(each.voice).toBe("jingle");
      expect(each.volume ?? 1).toBeLessThanOrEqual(0.3);
    }
    expect(VOICES.jingle.ring).toBeLessThan(VOICES.bell.ring / 2);
  });

  it("can play every sound of Reindeer Roundup: short, in range, and never louder than full", () => {
    const audio = fakeAudio();
    const speaker = createSpeaker();
    speaker.wake();
    for (const [event, cue] of Object.entries(SOUNDS)) {
      expect(cue.length, event).toBeGreaterThan(0);
      for (const each of cue) {
        expect(each.seconds, event).toBeGreaterThan(0);
        expect(each.at, event).toBeGreaterThanOrEqual(0);
        expect(each.volume ?? 1, event).toBeLessThanOrEqual(1);
        expect(each.at + each.seconds, event).toBeLessThan(2.5);
        if (each.pitch === "noise") expect(each.voice, event).toBeUndefined();
        else expect(each.pitch, event).toBeGreaterThan(30);
      }
      audio.forget();
      speaker.play(cue);
      expect(audio.of("oscillator").length + audio.of("hiss").length, event).toBeGreaterThanOrEqual(cue.length);
      for (const gain of audio.of("gain")) {
        for (const [method, value] of (gain.gain as FakeParam).calls) {
          if (method === "exponentialRampToValueAtTime") expect(value, event).toBeGreaterThan(0);
        }
      }
    }
  });

  it("does nothing, and throws nothing, where there is no audio at all", () => {
    vi.stubGlobal("AudioContext", undefined);
    const speaker = createSpeaker();
    speaker.wake();
    speaker.play([note]);
    speaker.setLevels({ ...DEFAULT_LEVELS, muted: true });
    speaker.setMusic(ROUNDUP_MUSIC);
    speaker.tend();
    speaker.close();
  });
});

describe("Santa handheld music", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Four notes, one to the beat, two beats to the bar: each a different pitch, to tell them apart. */
  const track: Track = {
    notes: [300, 400, 500, 600].map((pitch, index): Note => ({ pitch, at: index * 0.5, seconds: 0.2, voice: "pure" })),
    seconds: 2,
    bar: 1,
  };
  /** The pitch and the starting time of every note written out since the last look. */
  const written = (audio: ReturnType<typeof fakeAudio>) => {
    const notes = audio
      .of("oscillator")
      .map((tone) => [(tone.frequency as FakeParam).calls[0][1], Number((tone.started as number[])[0].toFixed(2))]);
    audio.forget();
    return notes;
  };

  it("writes the tune out a little ahead of the clock, note after note, and round again", () => {
    const audio = fakeAudio();
    const speaker = createSpeaker();
    speaker.setMusic(track);
    // Nothing until someone has pressed something.
    speaker.tend();
    expect(audio.made).toHaveLength(0);
    speaker.wake();
    audio.forget();

    speaker.tend();
    // The first note, a moment from now; the second is still too far off.
    expect(written(audio)).toEqual([[300, 10.06]]);
    speaker.tend();
    expect(written(audio)).toEqual([]);
    for (audio.clock.now = 10.1; audio.clock.now < 12.45; audio.clock.now += 0.1) speaker.tend();
    expect(written(audio)).toEqual([
      [400, 10.56],
      [500, 11.06],
      [600, 11.56],
      // Round again.
      [300, 12.06],
      [400, 12.56],
    ]);
  });

  it("leaves out what a stall went past, and takes the tune up where it would have got to", () => {
    const audio = fakeAudio();
    const speaker = createSpeaker();
    speaker.wake();
    speaker.setMusic(track);
    speaker.tend();
    written(audio);
    // Seven seconds in the background: three turns and a half of the tune, none of it played late.
    audio.clock.now = 17.2;
    speaker.tend();
    expect(written(audio)).toEqual([]);
    audio.clock.now = 17.4;
    speaker.tend();
    expect(written(audio)).toEqual([[600, 17.56]]);
  });

  it("stops at once when told to, and starts again from the next bar", () => {
    const audio = fakeAudio();
    const speaker = createSpeaker();
    speaker.wake();
    audio.forget();
    speaker.setMusic(track);
    speaker.tend();
    const [first] = audio.of("oscillator");
    const gains = audio.of("gain");
    audio.forget();

    // Stopped a quarter of the way through the first bar.
    audio.clock.now = 10.3;
    speaker.setMusic(undefined);
    speaker.tend();
    // What was sounding is faded out and stopped, and nothing more is written.
    expect((first.stopped as number[]).at(-1)).toBeCloseTo(10.5, 6);
    expect(
      gains
        .flatMap((gain) => (gain.gain as FakeParam).calls)
        .some(([method, value]) => method === "setTargetAtTime" && value === 0),
    ).toBe(true);
    audio.clock.now = 11;
    speaker.tend();
    expect(written(audio)).toEqual([]);

    // Taken up again: from the top of the second bar, not from the top of the tune.
    audio.clock.now = 20;
    speaker.setMusic(track);
    speaker.tend();
    expect(written(audio)).toEqual([[500, 20.06]]);
  });

  it("writes nothing with the music at 0 or the sound off, and picks it up when it is back", () => {
    const audio = fakeAudio();
    const speaker = createSpeaker();
    speaker.wake();
    speaker.setMusic(track);
    audio.forget();
    speaker.setLevels({ ...DEFAULT_LEVELS, music: 0 });
    speaker.tend();
    expect(written(audio)).toEqual([]);
    speaker.setLevels({ ...DEFAULT_LEVELS, muted: true });
    speaker.tend();
    expect(written(audio)).toEqual([]);
    speaker.setLevels(DEFAULT_LEVELS);
    speaker.tend();
    expect(written(audio)).toEqual([[300, 10.06]]);
  });
});

describe("Reindeer Roundup music", () => {
  const { notes, seconds, bar } = ROUNDUP_MUSIC;
  const SCALE = ["C", "D", "E", "F", "G", "A", "B"];
  /** How far a pitch is from the nearest note of C major, in semitones. */
  const offKey = (pitch: number) => {
    let nearest = Infinity;
    for (let octave = 1; octave <= 7; octave++) {
      for (const name of SCALE)
        nearest = Math.min(nearest, Math.abs(12 * Math.log2(pitch / pitchOf(`${name}${octave}`))));
    }
    return nearest;
  };

  it("names its notes from the A of a tuning fork", () => {
    expect(pitchOf("A4")).toBe(440);
    expect(pitchOf("A5")).toBe(880);
    expect(pitchOf("C4")).toBeCloseTo(261.63, 2);
    expect(() => pitchOf("H4")).toThrow();
  });

  it("is thirty-two bars that go round: in order, every note inside its turn, a bass note at the top of each bar", () => {
    expect(bar).toBe(MUSIC_BAR_SECONDS);
    expect(seconds / bar).toBe(32);
    expect(notes.length).toBeGreaterThan(300);
    notes.forEach((note, index) => {
      expect(note.at).toBeGreaterThanOrEqual(index === 0 ? 0 : notes[index - 1].at);
      // Nothing is held over the join, so the end of one turn never smears the start of the next.
      expect(note.at + note.seconds).toBeLessThanOrEqual(seconds);
    });
    for (let index = 0; index < seconds / bar; index++) {
      const top = notes.filter((note) => Math.abs(note.at - index * bar) < 1e-6);
      expect(
        top.some((note) => note.voice === "pluck"),
        `bar ${index + 1}`,
      ).toBe(true);
    }
  });

  it("is in C, as every bell and jingle of the game is, so that nothing in a yard is out of tune with it", () => {
    for (const note of notes) {
      expect(note.pitch).not.toBe("noise");
      expect(offKey(note.pitch as number)).toBeLessThan(0.01);
    }
    // And so is every steady note of every sound: the glockenspiel's, the sleigh bells, the jingle for a full stable.
    for (const [event, cue] of Object.entries(SOUNDS)) {
      for (const note of cue) {
        // A slide is not a note, a belch is not music, and the few notes for a lost run play with the tune stopped.
        if (note.pitch === "noise" || note.slideTo != null || note.voice === "reed" || event === "over") continue;
        // Written in round hertz, so a few cents out at most; never a wrong note.
        expect(offKey(note.pitch), event).toBeLessThan(0.3);
      }
    }
  });

  it("carries its tune on one voice, one note at a time, and never too many notes at once for a small speaker", () => {
    const lead = notes.filter((note) => note.voice === "soft" && (note.volume ?? 1) > 0.3);
    expect(lead.length).toBeGreaterThan(120);
    lead.forEach((note, index) => {
      if (index > 0) expect(note.at).toBeGreaterThanOrEqual(lead[index - 1].at + lead[index - 1].seconds);
    });
    // Its notes are the same the second time round as the first: the tune, the answer, and both again.
    const turn = (from: number) =>
      lead
        .filter((note) => note.at >= from && note.at < from + seconds / 2)
        .map((note) => [note.pitch, Number((note.at - from).toFixed(6))]);
    expect(turn(seconds / 2)).toEqual(turn(0));
    for (const note of notes) {
      const sounding = notes.filter((other) => other.at <= note.at && other.at + other.seconds > note.at);
      expect(sounding.length).toBeLessThanOrEqual(6);
      expect(note.volume ?? 1).toBeLessThanOrEqual(0.6);
    }
  });
});
