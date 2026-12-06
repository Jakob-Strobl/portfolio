/**
 * The handheld's speaker: square waves and a little noise, nothing recorded. A cue is a short list of notes; the
 * speaker stays silent until the player has pressed something, as browsers require.
 */
export type Note = {
  /** Pitch in hertz, or `noise` for a hiss. */
  pitch: number | "noise";
  /** When it starts, in seconds after the cue. */
  at: number;
  seconds: number;
  /** Slides to this pitch by the end of the note. */
  slideTo?: number;
  volume?: number;
  wave?: OscillatorType;
};

export type Speaker = {
  play(cue: readonly Note[]): void;
  setMuted(muted: boolean): void;
  /** Call from a key press or tap: the first one switches the speaker on. */
  wake(): void;
  close(): void;
};

const MASTER_VOLUME = 0.16;

export function createSpeaker(): Speaker {
  let context: AudioContext | undefined;
  let master: GainNode | undefined;
  let noise: AudioBuffer | undefined;
  let muted = false;

  const wake = () => {
    if (typeof AudioContext === "undefined") return;
    try {
      if (context == null) {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = muted ? 0 : MASTER_VOLUME;
        master.connect(context.destination);
        noise = context.createBuffer(1, context.sampleRate * 0.5, context.sampleRate);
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
      if (master != null) master.gain.value = muted ? 0 : MASTER_VOLUME;
    },
    play(cue) {
      if (context == null || master == null || muted || context.state !== "running") return;
      const now = context.currentTime;
      for (const note of cue) {
        const start = now + note.at;
        const end = start + note.seconds;
        const gain = context.createGain();
        const volume = note.volume ?? 1;
        gain.gain.setValueAtTime(volume, start);
        gain.gain.setValueAtTime(volume, Math.max(start, end - 0.02));
        gain.gain.linearRampToValueAtTime(0, end);
        gain.connect(master);
        let source: AudioScheduledSourceNode;
        if (note.pitch === "noise") {
          const hiss = context.createBufferSource();
          hiss.buffer = noise ?? null;
          source = hiss;
        } else {
          const tone = context.createOscillator();
          tone.type = note.wave ?? "square";
          tone.frequency.setValueAtTime(note.pitch, start);
          if (note.slideTo != null) tone.frequency.linearRampToValueAtTime(note.slideTo, end);
          source = tone;
        }
        source.connect(gain);
        source.start(start);
        source.stop(end);
      }
    },
    close() {
      void context?.close().catch(() => {});
      context = undefined;
      master = undefined;
    },
  };
}
