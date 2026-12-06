import { createSpeaker, type Note, VOICES } from "../../src/games/santa/audio";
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
  class FakeAudioContext {
    currentTime = 10;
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
  return { made, of, forget: () => void (made.length = 0) };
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

    speaker.setMuted(true);
    speaker.play([note]);
    expect(audio.made).toHaveLength(0);
    speaker.setMuted(false);
    speaker.play([note]);
    expect(audio.of("oscillator")).toHaveLength(VOICES.bell.partials.length);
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
    speaker.setMuted(true);
    speaker.close();
  });
});
