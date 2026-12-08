// Renders one tanpura string as a block of audio samples. Pure maths: it takes a
// frequency and returns numbers, so it can be tested without a browser.
//
// What makes a tanpura sound like a tanpura:
//   * The string rings for a very long time (we use about 8 seconds).
//   * Many harmonics are present, so the note is rich.
//   * The curved bridge (jawari) makes the string "buzz": a moment after the
//     pluck the middle harmonics swell, which gives the shimmering glow.
//   * Higher harmonics fade faster than the fundamental.
// We build this by adding up sine waves (additive synthesis), one per harmonic,
// each with its own volume curve over time.

const MAX_HARMONICS = 22;

export function renderTanpuraString(
  frequency: number,
  sampleRate: number,
  seconds = 8,
): Float32Array {
  const length = Math.floor(seconds * sampleRate);
  const out = new Float32Array(length);
  const limit = Math.min(MAX_HARMONICS, Math.floor((sampleRate * 0.45) / frequency));

  // A small fixed pseudo-random sequence for starting phases (same sound every time).
  let seed = 1234567;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let k = 1; k <= limit; k++) {
    // Loudness of this harmonic at the start, falling slowly with k.
    const base = 1 / k ** 1.05;
    // The jawari bump: harmonics 4 to 15 grow louder, peaking near the 8th.
    const inBand = k >= 4 && k <= 15;
    const boost = inBand ? 0.9 * Math.exp(-((k - 7) ** 2) / 16) : 0;
    // How long this harmonic rings (seconds): long for low harmonics.
    const tau = 6.5 / (1 + 0.16 * k);
    // A tiny stretch of the harmonic frequencies adds natural shimmer.
    const omega = (2 * Math.PI * frequency * k * (1 + 0.00009 * k)) / sampleRate;
    const phase = random() * 2 * Math.PI;
    // Instead of calling sin() and exp() for every sample (slow), each curve is
    // advanced one step at a time: a rotating point gives the sine wave, and
    // repeated multiplication gives the exponential fade.
    let sinV = Math.sin(phase);
    let cosV = Math.cos(phase);
    const cosW = Math.cos(omega);
    const sinW = Math.sin(omega);
    let envelope = base;
    const fade = Math.exp(-1 / (tau * sampleRate));
    let bloomLeft = 1; // 1 at the pluck, falling to 0: the jawari builds as it falls
    const bloomStep = Math.exp(-1 / (0.22 * sampleRate));
    const attackSamples = Math.floor(0.012 * sampleRate);

    for (let n = 0; n < length; n++) {
      const swell = inBand ? 1 + boost * (1 - bloomLeft) : 1;
      const attack = n < attackSamples ? n / attackSamples : 1; // avoids a click
      out[n] += envelope * swell * attack * sinV;

      const nextSin = sinV * cosW + cosV * sinW;
      cosV = cosV * cosW - sinV * sinW;
      sinV = nextSin;
      envelope *= fade;
      bloomLeft *= bloomStep;
      if ((n & 8191) === 8191) {
        const size = Math.hypot(sinV, cosV); // keep the rotating point on the circle
        sinV /= size;
        cosV /= size;
      }
    }
  }

  // Scale so the loudest sample is 0.85, and fade the last 0.2 s to silence.
  let peak = 0;
  for (let n = 0; n < length; n++) peak = Math.max(peak, Math.abs(out[n]));
  const gain = peak > 0 ? 0.85 / peak : 1;
  const fade = Math.floor(0.2 * sampleRate);
  for (let n = 0; n < length; n++) {
    const tail = length - n < fade ? (length - n) / fade : 1;
    out[n] *= gain * tail;
  }
  return out;
}

/**
 * Where the tone filter cuts off, in hertz. brightness 0 is warm and soft (about 900 Hz),
 * 1 is bright (about 7000 Hz). The steps are even to the ear, so it grows by a fixed
 * ratio instead of a fixed number of hertz.
 */
export function toneCutoff(brightness: number): number {
  const b = Math.min(1, Math.max(0, brightness));
  return 900 * (7000 / 900) ** b;
}
