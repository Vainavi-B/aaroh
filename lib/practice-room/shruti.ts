// Pitches for the shruti (tanpura-style) drone. Pure maths, no audio.
//
// Sa is chosen as one of 12 semitones in an octave range. The other strings
// are tuned in just intonation (simple whole-number ratios), as on a tanpura.

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

export type OctaveRange = "low" | "mid" | "high";
export type SecondString = "pa" | "ma" | "ni";

// The MIDI number of C in each range (36 = C2, 48 = C3, 60 = C4).
const RANGE_BASE: Record<OctaveRange, number> = { low: 36, mid: 48, high: 60 };

// The first string sits in the lower octave, so its ratio to Sa is below 1.
export const SECOND_RATIO: Record<SecondString, number> = {
  pa: 3 / 4,
  ma: 2 / 3,
  ni: 15 / 16,
};

/** Frequency in Hz of Sa. `semitone` is 0 (C) to 11 (B). */
export function saFrequency(semitone: number, range: OctaveRange): number {
  const s = Math.min(11, Math.max(0, Math.round(semitone)));
  const midi = RANGE_BASE[range] + s;
  return 440 * 2 ** ((midi - 69) / 12);
}

/** The four plucked strings, in playing order: Pa (or Ma/Ni), Sa, Sa, low Sa. */
export function tanpuraStrings(saHz: number, second: SecondString): number[] {
  return [saHz * SECOND_RATIO[second], saHz, saHz, saHz / 2];
}
