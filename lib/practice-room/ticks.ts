// Timing rules for the metronome. Pure: no audio, no browser.
//
// Terms used here:
//   beat  = one count of the cycle (one clap, wave or finger count)
//   gati  = how many even clicks fit inside ONE beat (Carnatic "nade"):
//           1 plain, 2 double, 3 tisra, 4 chatusra, 5 khanda, 7 misra
//   tick  = one click; ticksPerBeat = gati

export type Gesture = "clap" | "wave" | "finger" | "rest" | "count";

export type Beat = {
  gesture: Gesture;
  /** Short text shown on screen, for example "Clap" or "Finger 2". */
  label: string;
  /** 2 = first beat of the whole cycle (sama), 1 = a clap, 0 = a softer beat. */
  accent: 0 | 1 | 2;
};

export const MIN_BPM = 30;
export const MAX_BPM = 240;
export const GATIS = [1, 2, 3, 4, 5, 7] as const;

export function clampBpm(bpm: number): number {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
}

export function secondsPerTick(bpm: number, gati: number): number {
  return 60 / (bpm * gati);
}

export type TickInfo = {
  tickIndex: number;
  beatIndex: number;
  subIndex: number;
  isBeat: boolean;
  beat: Beat;
  /** How many full cycles have been completed before this tick. */
  cycle: number;
};

/** What the tick with this running number means, for a repeating pattern. */
export function describeTick(
  pattern: Beat[],
  gati: number,
  tickIndex: number,
): TickInfo {
  const beatNumber = Math.floor(tickIndex / gati);
  const beatIndex = beatNumber % pattern.length;
  return {
    tickIndex,
    beatIndex,
    subIndex: tickIndex % gati,
    isBeat: tickIndex % gati === 0,
    beat: pattern[beatIndex],
    cycle: Math.floor(beatNumber / pattern.length),
  };
}

/** An ordinary metronome bar: beats 1..n with an accent on the first. */
export function plainPattern(beatsPerBar: number): Beat[] {
  const n = Math.min(12, Math.max(1, Math.round(beatsPerBar)));
  return Array.from({ length: n }, (_, i) => ({
    gesture: "count" as const,
    label: String(i + 1),
    accent: i === 0 ? (2 as const) : (0 as const),
  }));
}

/**
 * Tempo from tap times (milliseconds). Only the latest run of taps counts:
 * a pause of more than 2 seconds starts a new run. Needs at least 2 taps.
 */
export function bpmFromTaps(taps: number[]): number | null {
  const run: number[] = [];
  for (let i = taps.length - 1; i >= 0; i--) {
    if (run.length > 0 && run[0] - taps[i] > 2000) break;
    run.unshift(taps[i]);
    if (run.length === 6) break;
  }
  if (run.length < 2) return null;
  const average = (run[run.length - 1] - run[0]) / (run.length - 1);
  return average > 0 ? clampBpm(60000 / average) : null;
}
