// What the hands should be doing for a beat. Pure: no drawing, no browser.
//
// The picture shows the right hand moving over the left palm:
//   clap   the right hand comes down and meets the left palm
//   finger the right hand taps down and folds fingers, little finger first
//   wave   the right hand lifts and swings outward (the back of the hand shows)
//   rest   a beat where the hand stays still above the palm
//   idle   resting above the palm, nothing is happening (before start)

import type { Beat } from "./ticks";

export type HandPose =
  | { kind: "idle" }
  | { kind: "rest" }
  | { kind: "clap" }
  | { kind: "wave" }
  | { kind: "finger"; folded: number };

/** How many fingers are folded for a finger beat, taken from its label ("Finger 2" is 2). */
export function foldedFor(beat: Beat): number {
  const match = /(\d+)\s*$/.exec(beat.label);
  const n = match ? Number(match[1]) : 1;
  return Math.min(4, Math.max(1, n));
}

export function poseFor(beat: Beat | null): HandPose {
  if (!beat) return { kind: "idle" };
  if (beat.gesture === "clap") return { kind: "clap" };
  if (beat.gesture === "rest") return { kind: "rest" };
  if (beat.gesture === "wave") return { kind: "wave" };
  if (beat.gesture === "finger") return { kind: "finger", folded: foldedFor(beat) };
  return { kind: "idle" };
}

/** Is finger number `index` folded? Index 0 is the index finger, 3 the little finger. */
export function isFolded(index: number, folded: number): boolean {
  return 3 - index < folded;
}

/** How long the hand movement lasts: about half a beat, never too slow or too fast. */
export function moveSeconds(bpm: number): number {
  const beat = 60 / Math.max(1, bpm);
  return Math.min(0.28, Math.max(0.08, beat * 0.5));
}
