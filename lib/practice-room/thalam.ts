// The four thalams offered in the Practice Room, as lists of beats.
//
// Hand gestures: a clap, a wave (turning the hand over), finger counts
// (little finger, ring finger, middle finger) and a rest (the hand stays still). Teachers and traditions differ
// in small details, so the screen says these are the common convention.

import type { Beat } from "./ticks";

const clap = (accent: 1 | 2 = 1): Beat => ({ gesture: "clap", label: "Clap", accent });
const wave = (): Beat => ({ gesture: "wave", label: "Wave", accent: 0 });
const rest = (): Beat => ({ gesture: "rest", label: "Rest", accent: 0 });
const finger = (n: number): Beat => ({ gesture: "finger", label: `Finger ${n}`, accent: 0 });

export type Thalam = {
  id: "aadi" | "rupakam" | "khanda-chapu" | "misra-chapu";
  name: string;
  /** Plain-words description of how the cycle is built. */
  structure: string;
  beats: Beat[];
};

export const THALAMS: Thalam[] = [
  {
    id: "aadi",
    name: "Aadi",
    structure: "8 beats: a laghu of 4 (clap, then 3 finger counts) and two drutams (clap, wave).",
    beats: [clap(2), finger(1), finger(2), finger(3), clap(), wave(), clap(), wave()],
  },
  {
    id: "rupakam",
    name: "Rupakam",
    structure: "3 beats: clap, clap, wave.",
    beats: [clap(2), clap(), wave()],
  },
  {
    id: "khanda-chapu",
    name: "Khanda Chapu",
    structure: "5 beats grouped 2 + 3: clap, rest, clap, clap, rest.",
    beats: [clap(2), rest(), clap(), clap(), rest()],
  },
  {
    id: "misra-chapu",
    name: "Misra Chapu",
    structure: "7 beats grouped 3 + 2 + 2: clap, wave, wave, clap, rest, clap, rest.",
    beats: [clap(2), wave(), wave(), clap(), rest(), clap(), rest()],
  },
];

export function thalamById(id: string): Thalam {
  return THALAMS.find((t) => t.id === id) ?? THALAMS[0];
}
