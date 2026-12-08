// Scales for the held-notes (piano and synth) section. Pure data and maths.
//
// A scale is a list of semitone offsets above Sa. The Carnatic swara names are
// shown with each note. Notes use equal temperament, like a piano or keyboard.

export type Scale = { id: string; name: string; note: string; offsets: number[] };

export const SCALES: Scale[] = [
  { id: "shankarabharanam", name: "Shankarabharanam", note: "Western major", offsets: [0, 2, 4, 5, 7, 9, 11] },
  { id: "kharaharapriya", name: "Kharaharapriya", note: "Western Dorian", offsets: [0, 2, 3, 5, 7, 9, 10] },
  { id: "natabhairavi", name: "Natabhairavi", note: "Western natural minor", offsets: [0, 2, 3, 5, 7, 8, 10] },
  { id: "kalyani", name: "Kalyani", note: "Western Lydian", offsets: [0, 2, 4, 6, 7, 9, 11] },
  { id: "harikambhoji", name: "Harikambhoji", note: "Western Mixolydian", offsets: [0, 2, 4, 5, 7, 9, 10] },
  { id: "mayamalavagowla", name: "Mayamalavagowla", note: "Hindustani Bhairav", offsets: [0, 1, 4, 5, 7, 8, 11] },
  { id: "mohanam", name: "Mohanam", note: "Major pentatonic", offsets: [0, 2, 4, 7, 9] },
  { id: "hamsadhwani", name: "Hamsadhwani", note: "Five notes: S R2 G3 P N3", offsets: [0, 2, 4, 7, 11] },
  { id: "madhyamavathi", name: "Madhyamavathi", note: "Five notes: S R2 M1 P N2", offsets: [0, 2, 5, 7, 10] },
];

export function scaleById(id: string): Scale {
  return SCALES.find((s) => s.id === id) ?? SCALES[0];
}

// Carnatic swara name for each semitone above Sa (12 is the upper Sa).
const SWARA: Record<number, string> = {
  0: "S", 1: "R1", 2: "R2", 3: "G2", 4: "G3", 5: "M1",
  6: "M2", 7: "P", 8: "D1", 9: "D2", 10: "N2", 11: "N3", 12: "S'",
};

export function swaraLabel(offset: number): string {
  return SWARA[offset] ?? String(offset);
}

/** The offsets shown as keys: the scale notes plus the upper Sa. */
export function keysFor(scale: Scale): number[] {
  return [...scale.offsets, 12];
}

/**
 * The Ma of this scale, as semitones above Sa: M1 is 5, M2 is 6. A scale has one or the
 * other, or neither (Mohanam and Hamsadhwani have no Ma), in which case this is null.
 */
export function madhyamaOf(scale: Scale): number | null {
  if (scale.offsets.includes(5)) return 5;
  if (scale.offsets.includes(6)) return 6;
  return null;
}

/** Frequency of the note `offset` semitones above Sa (equal temperament). */
export function noteFrequency(saHz: number, offset: number): number {
  return saHz * 2 ** (offset / 12);
}
