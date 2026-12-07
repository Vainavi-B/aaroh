"use client";

import { isFolded, moveSeconds, poseFor } from "@/lib/practice-room/hands";
import type { Beat } from "@/lib/practice-room/ticks";

// Fingers from the index finger (left) to the little finger (right).
const FINGERS = [
  { x: -31, length: 40 },
  { x: -13, length: 47 },
  { x: 5, length: 42 },
  { x: 23, length: 32 },
];

/**
 * The right hand above the left palm, showing the gesture of the current beat.
 * `beatKey` changes on every beat, which restarts the movement animation.
 */
export function ThalamHands({
  beat,
  beatKey,
  bpm,
}: {
  beat: Beat | null;
  beatKey: number;
  bpm: number;
}) {
  const pose = poseFor(beat);
  const seconds = moveSeconds(bpm);
  const folded = pose.kind === "finger" ? pose.folded : 0;
  const back = pose.kind === "wave"; // the back of the hand is shown while waving

  const resting = pose.kind === "idle" || pose.kind === "rest";
  // A resting hand keeps the same key, so several rests in a row do not restart the movement.
  const handKey = resting ? "rest" : beatKey;
  const animation = resting
    ? "hand-rest 0.25s ease-out both"
    : `hand-${pose.kind} ${seconds}s cubic-bezier(0.3, 0.7, 0.4, 1) both`;

  return (
    <div className="mx-auto mt-4 w-full max-w-xs" aria-hidden="true">
      <style>{`
        @keyframes hand-clap {
          0% { transform: translateY(-42px); }
          100% { transform: translateY(0); }
        }
        @keyframes hand-rest {
          0% { transform: translateY(-12px); }
          100% { transform: translateY(-34px); }
        }
        @keyframes hand-finger {
          0% { transform: translateY(-18px); }
          100% { transform: translateY(-4px); }
        }
        @keyframes hand-wave {
          0% { transform: translateY(-30px) rotate(0deg); }
          45% { transform: translateY(-30px) rotate(-38deg); }
          100% { transform: translateY(-30px) rotate(0deg); }
        }
        @keyframes hand-flash {
          0% { opacity: 0.9; transform: scale(0.4); }
          100% { opacity: 0; transform: scale(1.6); }
        }
        @media (prefers-reduced-motion: reduce) {
          .thalam-hand, .thalam-flash { animation: none !important; }
        }
      `}</style>
      <svg viewBox="0 0 320 200" className="h-auto w-full">
        {/* left palm, facing up */}
        <rect x="80" y="174" width="160" height="20" rx="10" className="fill-white stroke-indigo-deep" strokeWidth="2" />
        <text x="160" y="188" textAnchor="middle" className="fill-muted" fontSize="9">
          left palm
        </text>

        {/* clap flash where the hands meet */}
        {pose.kind === "clap" ? (
          <circle
            key={`flash-${beatKey}`}
            className="thalam-flash fill-saffron"
            cx="160"
            cy="172"
            r="26"
            style={{
              transformOrigin: "160px 172px",
              transformBox: "view-box",
              animation: `hand-flash ${Math.max(seconds * 2, 0.25)}s ease-out both`,
            }}
          />
        ) : null}

        {/* right hand: its origin is the wrist */}
        <g transform="translate(160 172)">
          <g
            key={handKey}
            className="thalam-hand"
            style={{ animation }}
          >
            {/* thumb */}
            <rect
              x="-54"
              y="-40"
              width="26"
              height="13"
              rx="6.5"
              transform="rotate(-28 -41 -34)"
              className={back ? "fill-line stroke-indigo-deep" : "fill-saffron-soft stroke-indigo-deep"}
              strokeWidth="2"
            />
            {/* palm */}
            <rect
              x="-34"
              y="-56"
              width="68"
              height="56"
              rx="15"
              className={back ? "fill-line stroke-indigo-deep" : "fill-saffron-soft stroke-indigo-deep"}
              strokeWidth="2"
            />
            {/* fingers */}
            {FINGERS.map((f, i) => {
              const down = isFolded(i, folded);
              return (
                <rect
                  key={i}
                  x={f.x}
                  y={down ? -62 : -56 - f.length + 8}
                  width="13"
                  height={down ? 16 : f.length}
                  rx="6.5"
                  className={
                    down
                      ? "fill-saffron stroke-indigo-deep"
                      : back
                        ? "fill-line stroke-indigo-deep"
                        : "fill-saffron-soft stroke-indigo-deep"
                  }
                  strokeWidth="2"
                />
              );
            })}
          </g>
        </g>
      </svg>
    </div>
  );
}
