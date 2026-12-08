// Browser-only audio for the Practice Room (Web Audio API). Nothing here runs on
// the server. The rules it follows live in ticks.ts, thalam.ts and shruti.ts.
//
// Timing approach ("look-ahead scheduling"): a JavaScript timer is not precise
// enough for music, so every 25 ms we look slightly into the future and hand the
// audio clock the exact start time of each click that falls in the next 120 ms.
// The audio hardware then plays them on time, however busy the page is.

import { renderTanpuraString, toneCutoff } from "./tanpura-synth";
import { describeTick, secondsPerTick, type Beat, type TickInfo } from "./ticks";

const LOOKAHEAD_SECONDS = 0.12;
const TIMER_MS = 25;

export type MetronomeSettings = {
  bpm: number;
  gati: number;
  pattern: Beat[];
  /** 0 to 1 */
  volume: number;
  /** Play the quieter in-between clicks when gati is above 1. */
  subClicks: boolean;
  /** False = visual only: the beats still move on screen but make no sound. */
  soundOn: boolean;
};

function newContext(): AudioContext {
  return new window.AudioContext();
}

export class MetronomeEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: number | null = null;
  private raf: number | null = null;
  private nextTime = 0;
  private tickIndex = 0;
  private queue: Array<{ time: number; info: TickInfo }> = [];

  constructor(
    private readonly getSettings: () => MetronomeSettings,
    private readonly onTick: (info: TickInfo | null) => void,
  ) {}

  isRunning(): boolean {
    return this.ctx !== null;
  }

  async start(): Promise<void> {
    if (this.ctx) return;
    this.ctx = newContext();
    await this.ctx.resume();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.nextTime = this.ctx.currentTime + 0.08;
    this.tickIndex = 0;
    this.queue = [];
    this.timer = window.setInterval(() => this.schedule(), TIMER_MS);
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Begin again from the first beat (used when the pattern or gati changes). */
  restart(): void {
    if (!this.ctx) return;
    this.queue = [];
    this.tickIndex = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
  }

  stop(clearDisplay = true): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.timer = null;
    this.raf = null;
    this.queue = [];
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
    if (clearDisplay) this.onTick(null);
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const s = this.getSettings();
    if (this.master) this.master.gain.value = s.volume;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD_SECONDS) {
      const info = describeTick(s.pattern, s.gati, this.tickIndex);
      this.click(info, this.nextTime, s);
      this.queue.push({ time: this.nextTime, info });
      this.nextTime += secondsPerTick(s.bpm, s.gati);
      this.tickIndex += 1;
    }
  }

  // Updates the screen when a scheduled click is actually due to sound.
  private frame = (): void => {
    const ctx = this.ctx;
    if (!ctx) return;
    while (this.queue.length > 0 && this.queue[0].time <= ctx.currentTime) {
      const due = this.queue.shift();
      if (due && due.info.isBeat) this.onTick(due.info);
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  private click(info: TickInfo, time: number, s: MetronomeSettings): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (!s.soundOn) return;
    if (!info.isBeat && !s.subClicks) return;

    // Higher and louder for the sama and claps, softer for waves and counts.
    let frequency = 520;
    let peak = 0.18;
    if (info.isBeat) {
      if (info.beat.accent === 2) {
        frequency = 1500;
        peak = 0.9;
      } else if (info.beat.accent === 1) {
        frequency = 1050;
        peak = 0.7;
      } else {
        frequency = 760;
        peak = 0.45;
      }
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(time);
    osc.stop(time + 0.08);
  }
}

// ---------------------------------------------------------------------------
// Shared pieces for the drone and the held notes
// ---------------------------------------------------------------------------

type Output = { ctx: AudioContext; master: GainNode; bus: GainNode };

/** A soft room: the dry sound plus a quiet, long, smooth echo (reverb). */
function createOutput(volume: number): Output {
  const ctx = newContext();
  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);

  const bus = ctx.createGain();
  const dry = ctx.createGain();
  dry.gain.value = 0.85;
  bus.connect(dry);
  dry.connect(master);

  // The echo is made from noise that fades away over 2.4 seconds.
  const length = Math.floor(ctx.sampleRate * 2.4);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  let seed = 98765;
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = ((seed / 0xffffffff) * 2 - 1) * Math.exp((-3.4 * i) / length);
    }
  }
  const reverb = ctx.createConvolver();
  reverb.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.3;
  bus.connect(reverb);
  reverb.connect(wet);
  wet.connect(master);

  return { ctx, master, bus };
}

// ---------------------------------------------------------------------------
// Tanpura
// ---------------------------------------------------------------------------

export type DroneSettings = {
  /** Frequencies of the four strings, in playing order. */
  strings: number[];
  /** Seconds between plucks. */
  pluckSeconds: number;
  /** 0 to 1 */
  volume: number;
  /** 0 = warm and soft, 1 = bright. Sets a low-pass filter, so it changes the sound at once. */
  brightness: number;
};

const RENDER_RATE = 32000; // strings are rendered at this rate; the browser resamples
const rendered = new Map<string, Float32Array>();

function stringSamples(frequency: number): Float32Array {
  const key = frequency.toFixed(3);
  let data = rendered.get(key);
  if (!data) {
    if (rendered.size > 24) rendered.clear();
    data = renderTanpuraString(frequency, RENDER_RATE, 8);
    rendered.set(key, data);
  }
  return data;
}

// Each string sits a little to the left or right, as in a room.
const STRING_PAN = [-0.3, 0.2, -0.15, 0.3];
// The low Sa is the fullest string, the first (Pa) the lightest.
const STRING_LEVEL = [0.8, 0.85, 0.85, 1];

export class DroneEngine {
  private out: Output | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private pluckIndex = 0;
  private buffers = new Map<string, AudioBuffer>();
  private tone: BiquadFilterNode | null = null;

  constructor(private readonly getSettings: () => DroneSettings) {}

  isRunning(): boolean {
    return this.out !== null;
  }

  async start(): Promise<void> {
    if (this.out) return;
    const settings = this.getSettings();
    this.out = createOutput(settings.volume);
    // A gentle low-pass filter that takes the harsh edge off the strings. All plucks go
    // through it before the reverb.
    const tone = this.out.ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.Q.value = 0.4;
    tone.frequency.value = toneCutoff(settings.brightness);
    tone.connect(this.out.bus);
    this.tone = tone;
    await this.out.ctx.resume();
    this.nextTime = this.out.ctx.currentTime + 0.15;
    this.pluckIndex = 0;
    this.buffers.clear();
    this.timer = window.setInterval(() => this.schedule(), 60);
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    const out = this.out;
    this.out = null;
    this.tone = null;
    if (out) {
      // Fade out gently instead of cutting the strings off.
      out.master.gain.setTargetAtTime(0, out.ctx.currentTime, 0.4);
      window.setTimeout(() => void out.ctx.close(), 2500);
    }
  }

  private schedule(): void {
    const out = this.out;
    if (!out) return;
    const s = this.getSettings();
    out.master.gain.value = s.volume;
    this.tone?.frequency.setTargetAtTime(toneCutoff(s.brightness), out.ctx.currentTime, 0.05);
    while (this.nextTime < out.ctx.currentTime + 0.35) {
      const index = this.pluckIndex % s.strings.length;
      this.pluck(out, s.strings[index], index, this.nextTime);
      // A short rest after the last string before the cycle begins again.
      this.nextTime += index === s.strings.length - 1 ? s.pluckSeconds * 1.6 : s.pluckSeconds;
      this.pluckIndex += 1;
    }
  }

  private bufferFor(out: Output, frequency: number): AudioBuffer {
    const key = frequency.toFixed(3);
    let buffer = this.buffers.get(key);
    if (!buffer) {
      const data = stringSamples(frequency);
      buffer = out.ctx.createBuffer(1, data.length, RENDER_RATE);
      buffer.getChannelData(0).set(data);
      this.buffers.set(key, buffer);
    }
    return buffer;
  }

  private pluck(out: Output, frequency: number, index: number, time: number): void {
    const source = out.ctx.createBufferSource();
    source.buffer = this.bufferFor(out, frequency);

    const gain = out.ctx.createGain();
    // A touch of human variation so no two plucks are identical.
    gain.gain.value = STRING_LEVEL[index % STRING_LEVEL.length] * (0.94 + Math.random() * 0.1);

    const pan = out.ctx.createStereoPanner();
    pan.pan.value = STRING_PAN[index % STRING_PAN.length];

    source.connect(gain);
    gain.connect(pan);
    pan.connect(this.tone ?? out.bus);
    source.start(time + Math.random() * 0.015);
  }
}

// ---------------------------------------------------------------------------
// Held notes: sustained piano keys and a sustained synth pad
// ---------------------------------------------------------------------------

export type KeysInstrument = "piano" | "synth";
type Voice = { release: () => void };

export class KeysEngine {
  private out: Output | null = null;
  private voices = new Map<string, Voice>();
  private instrument: KeysInstrument = "piano";

  constructor(private readonly getVolume: () => number) {}

  isRunning(): boolean {
    return this.out !== null;
  }

  async ensureStarted(): Promise<void> {
    if (this.out) return;
    this.out = createOutput(this.getVolume());
    await this.out.ctx.resume();
  }

  setVolume(volume: number): void {
    if (this.out) this.out.master.gain.value = volume;
  }

  /** Make exactly these notes sound, and keep them sounding until changed. */
  setNotes(frequencies: number[], instrument: KeysInstrument): void {
    const out = this.out;
    if (!out) return;
    if (instrument !== this.instrument) {
      for (const voice of this.voices.values()) voice.release();
      this.voices.clear();
      this.instrument = instrument;
    }
    const wanted = new Set(frequencies.map((f) => f.toFixed(3)));
    for (const [key, voice] of this.voices) {
      if (!wanted.has(key)) {
        voice.release();
        this.voices.delete(key);
      }
    }
    for (const frequency of frequencies) {
      const key = frequency.toFixed(3);
      if (this.voices.has(key)) continue;
      this.voices.set(
        key,
        instrument === "piano" ? this.pianoVoice(out, frequency) : this.synthVoice(out, frequency),
      );
    }
  }

  stopAll(): void {
    for (const voice of this.voices.values()) voice.release();
    this.voices.clear();
    const out = this.out;
    this.out = null;
    if (out) window.setTimeout(() => void out.ctx.close(), 3500);
  }

  // A piano key held down with the sustain pedal: a hammer-bright start that
  // settles to a long, steady glow. Higher partials fade to quieter levels.
  private pianoVoice(out: Output, frequency: number): Voice {
    const { ctx, bus } = out;
    const now = ctx.currentTime;
    const voiceGain = ctx.createGain();
    voiceGain.gain.value = 0.2;
    voiceGain.connect(bus);

    const oscillators: OscillatorNode[] = [];
    for (let k = 1; k <= 7; k++) {
      const partial = frequency * k * Math.sqrt(1 + 0.0004 * k * k); // strings are slightly stiff
      if (partial > ctx.sampleRate * 0.4) break;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = partial;
      const g = ctx.createGain();
      const peak = 1 / k ** 1.1;
      const settle = k === 1 ? peak * 0.6 : peak * (0.38 / Math.sqrt(k));
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.006);
      g.gain.setTargetAtTime(settle, now + 0.006, 0.5 + k * 0.05);
      osc.connect(g);
      g.connect(voiceGain);
      osc.start(now);
      oscillators.push(osc);
    }

    return {
      release: () => {
        const t = ctx.currentTime;
        voiceGain.gain.setTargetAtTime(0, t, 0.35);
        for (const osc of oscillators) osc.stop(t + 2.5);
      },
    };
  }

  // A warm pad: two slightly detuned saw waves and a soft low triangle through a
  // slowly breathing filter, fading in over half a second.
  private synthVoice(out: Output, frequency: number): Voice {
    const { ctx, bus } = out;
    const now = ctx.currentTime;
    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(0.16, now + 0.6);
    voiceGain.connect(bus);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1100;
    filter.Q.value = 0.8;
    filter.connect(voiceGain);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.22;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 320;
    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);
    lfo.start(now);

    const oscillators: OscillatorNode[] = [lfo];
    for (const [type, detune, level, multiplier] of [
      ["sawtooth", -7, 0.5, 1],
      ["sawtooth", 7, 0.5, 1],
      ["triangle", 0, 0.6, 0.5],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency * multiplier;
      osc.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      oscillators.push(osc);
    }

    return {
      release: () => {
        const t = ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(t);
        voiceGain.gain.setValueAtTime(voiceGain.gain.value, t);
        voiceGain.gain.setTargetAtTime(0, t, 0.5);
        for (const osc of oscillators) osc.stop(t + 3.5);
      },
    };
  }
}
