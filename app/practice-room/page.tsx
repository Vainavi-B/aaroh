"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Button, Card } from "@/components/ui";
import {
  DroneEngine,
  KeysEngine,
  MetronomeEngine,
  type DroneSettings,
  type MetronomeSettings,
} from "@/lib/practice-room/engine";
import { ThalamHands } from "@/components/thalam-hands";
import { SCALES, keysFor, madhyamaOf, noteFrequency, scaleById, swaraLabel } from "@/lib/practice-room/scales";
import {
  NOTE_NAMES,
  saFrequency,
  tanpuraStrings,
  type OctaveRange,
  type SecondString,
} from "@/lib/practice-room/shruti";
import { THALAMS, thalamById } from "@/lib/practice-room/thalam";
import {
  GATIS,
  MAX_BPM,
  MIN_BPM,
  bpmFromTaps,
  clampBpm,
  plainPattern,
  type TickInfo,
} from "@/lib/practice-room/ticks";

export default function PracticeRoomPage() {
  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-3xl font-semibold">Practice room</h1>
          <p className="mt-1 text-sm text-muted">
            A metronome with Carnatic thalams, and a shruti drone. Everything runs in your browser, so no
            sound is sent anywhere. Want your practice to count toward a streak?{" "}
            <Link href="/practice" className="font-medium text-indigo-deep underline">
              Start the practice timer
            </Link>{" "}
            in another tab and keep this one open.
          </p>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <MetronomePanel />
          <DronePanel />
        </div>
      </div>
    </AppShell>
  );
}

const gatiNames: Record<number, string> = {
  1: "1 (plain)",
  2: "2 (double)",
  3: "3 (tisra)",
  4: "4 (chatusra)",
  5: "5 (khanda)",
  7: "7 (misra)",
};

function MetronomePanel() {
  const [mode, setMode] = useState<"thalam" | "plain">("thalam");
  const [thalamId, setThalamId] = useState("aadi");
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [bpm, setBpm] = useState(60);
  const [gati, setGati] = useState(1);
  const [volume, setVolume] = useState(0.7);
  const [subClicks, setSubClicks] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [running, setRunning] = useState(false);
  const [current, setCurrent] = useState<TickInfo | null>(null);
  const [taps, setTaps] = useState<number[]>([]);

  const pattern = useMemo(
    () => (mode === "thalam" ? thalamById(thalamId).beats : plainPattern(beatsPerBar)),
    [mode, thalamId, beatsPerBar],
  );
  const settings = useMemo<MetronomeSettings>(
    () => ({ bpm, gati, pattern, volume, subClicks, soundOn }),
    [bpm, gati, pattern, volume, subClicks, soundOn],
  );

  // The engine reads the newest settings on every scheduling step.
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const engineRef = useRef<MetronomeEngine | null>(null);

  // A different pattern or gati means starting again from the first beat.
  useEffect(() => {
    engineRef.current?.restart();
  }, [pattern, gati]);

  // Stop the sound when leaving the page.
  useEffect(() => {
    return () => engineRef.current?.stop(false);
  }, []);

  async function toggle() {
    if (!engineRef.current) {
      engineRef.current = new MetronomeEngine(() => settingsRef.current, setCurrent);
    }
    if (running) {
      engineRef.current.stop();
      setRunning(false);
    } else {
      await engineRef.current.start();
      setRunning(true);
    }
  }

  function tap() {
    const next = [...taps, Date.now()].slice(-8);
    setTaps(next);
    const tempo = bpmFromTaps(next);
    if (tempo !== null) setBpm(tempo);
  }

  const thalam = thalamById(thalamId);

  return (
    <Card className="space-y-5">
      <h2 className="font-display text-xl font-semibold">Metronome and thalam</h2>

      <div className="flex items-center justify-between gap-4 rounded-xl border border-line px-4 py-3">
        <div className="text-sm">
          <div className="font-medium">{soundOn ? "With sound" : "Without sound (visual only)"}</div>
          <div className="text-xs text-muted">
            {soundOn
              ? "You hear the clap, wave and finger counts."
              : "Silent: only the beats moving on screen, so you can keep your own tala."}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={soundOn}
          aria-label="Play the beat sounds"
          onClick={() => setSoundOn((on) => !on)}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
            soundOn ? "bg-saffron" : "bg-line"
          }`}
        >
          <span
            className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
              soundOn ? "left-[1.375rem]" : "left-0.5"
            }`}
          />
        </button>
      </div>

      <div role="group" aria-label="Mode" className="inline-flex rounded-lg border border-line p-1 text-sm">
        {(["thalam", "plain"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            aria-pressed={mode === m}
            className={`rounded-md px-4 py-1.5 font-medium ${
              mode === m ? "bg-saffron text-white" : "text-muted hover:text-ink"
            }`}
          >
            {m === "thalam" ? "Thalam" : "Plain metronome"}
          </button>
        ))}
      </div>

      {mode === "thalam" ? (
        <div>
          <div role="group" aria-label="Thalam" className="flex flex-wrap gap-2">
            {THALAMS.map((t) => (
              <button
                key={t.id}
                onClick={() => setThalamId(t.id)}
                aria-pressed={thalamId === t.id}
                className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
                  thalamId === t.id
                    ? "border-indigo-deep bg-indigo-deep text-white"
                    : "border-line bg-white text-ink hover:bg-saffron-soft"
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">
            {thalam.structure} Hand gestures follow the common convention; your teacher may differ.
          </p>
        </div>
      ) : (
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Beats per bar</span>
          <select
            className="rounded-lg border border-line bg-white px-3 py-2"
            value={beatsPerBar}
            onChange={(e) => setBeatsPerBar(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}

      <div
        className="rounded-2xl bg-saffron-soft px-4 py-6 text-center"
        aria-live="off"
      >
        <div className="font-display text-4xl font-semibold text-indigo-deep">
          {current ? current.beat.label : running ? "..." : "Ready"}
        </div>
        <div className="mt-1 text-xs text-muted">
          {current ? `Beat ${current.beatIndex + 1} of ${pattern.length} | cycle ${current.cycle + 1}` : "Press start"}
        </div>
        {mode === "thalam" ? (
          <ThalamHands beat={current ? current.beat : null} beatKey={current ? current.tickIndex : -1} bpm={bpm} />
        ) : null}
        <ol className="mt-4 flex flex-wrap justify-center gap-2" aria-label="Beats in the cycle">
          {pattern.map((beat, index) => {
            const active = current?.beatIndex === index;
            return (
              <li
                key={index}
                aria-current={active ? "step" : undefined}
                className={`flex h-12 w-12 flex-col items-center justify-center rounded-xl border text-xs font-medium transition-colors ${
                  active
                    ? "border-saffron bg-saffron text-white"
                    : beat.accent > 0
                      ? "border-indigo-deep/40 bg-white text-indigo-deep"
                      : "border-line bg-white text-muted"
                }`}
              >
                <span className="text-sm leading-none">{index + 1}</span>
                <span className="mt-0.5 leading-none">
                  {beat.gesture === "clap" ? "clap" : beat.gesture === "wave" ? "wave" : beat.gesture === "rest" ? "rest" : beat.gesture === "finger" ? beat.label.slice(-1) : ""}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <div>
        <div className="flex items-center justify-between text-sm">
          <label htmlFor="bpm" className="font-medium">
            Tempo
          </label>
          <span className="font-display text-2xl font-semibold text-indigo-deep">{bpm} bpm</span>
        </div>
        <input
          id="bpm"
          type="range"
          min={MIN_BPM}
          max={MAX_BPM}
          value={bpm}
          onChange={(e) => setBpm(clampBpm(Number(e.target.value)))}
          className="w-full accent-saffron"
        />
        <div className="mt-2 flex gap-2">
          <Button variant="secondary" onClick={() => setBpm((b) => clampBpm(b - 1))} aria-label="Slower by 1">
            -1
          </Button>
          <Button variant="secondary" onClick={() => setBpm((b) => clampBpm(b + 1))} aria-label="Faster by 1">
            +1
          </Button>
          <Button variant="secondary" onClick={tap}>
            Tap tempo
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Clicks per beat (gati)</span>
          <select
            className="w-full rounded-lg border border-line bg-white px-3 py-2"
            value={gati}
            onChange={(e) => setGati(Number(e.target.value))}
          >
            {GATIS.map((g) => (
              <option key={g} value={g}>
                {gatiNames[g]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            disabled={!soundOn}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="w-full accent-saffron disabled:opacity-40"
          />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={subClicks}
          disabled={!soundOn}
          onChange={(e) => setSubClicks(e.target.checked)}
          className="h-4 w-4 accent-saffron"
        />
        Play the quiet in-between clicks
      </label>

      <Button onClick={toggle} variant={running ? "danger" : "primary"} className="w-full py-3 text-base">
        {running ? "Stop" : "Start"}
      </Button>
    </Card>
  );
}

const ranges: Array<{ id: OctaveRange; label: string }> = [
  { id: "low", label: "Low" },
  { id: "mid", label: "Middle" },
  { id: "high", label: "High" },
];

const seconds: Array<{ id: SecondString; label: string }> = [
  { id: "pa", label: "Pa" },
  { id: "ma", label: "Ma" },
  { id: "ni", label: "Ni" },
];

type Sound = "tanpura" | "piano" | "synth";

const sounds: Array<{ id: Sound; label: string; text: string }> = [
  { id: "tanpura", label: "Tanpura", text: "Four plucked strings that ring into each other, with the tanpura buzz." },
  { id: "piano", label: "Sustained piano", text: "Piano keys held down as if with the sustain pedal." },
  { id: "synth", label: "Sustained synth", text: "A soft, warm pad that fades in and holds." },
];

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (id: T) => void;
}) {
  return (
    <div>
      <div className="mb-1 text-sm font-medium">{label}</div>
      <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-lg border border-line p-1 text-sm">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => onChange(o.id)}
            aria-pressed={value === o.id}
            className={`rounded-md px-3 py-1.5 font-medium ${
              value === o.id ? "bg-saffron text-white" : "text-muted hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function DronePanel() {
  const [sound, setSound] = useState<Sound>("tanpura");
  const [semitone, setSemitone] = useState(2); // D
  const [range, setRange] = useState<OctaveRange>("mid");
  const [second, setSecond] = useState<SecondString>("pa");
  const [pluckSeconds, setPluckSeconds] = useState(1.1);
  const [brightness, setBrightness] = useState(0.35);
  const [volume, setVolume] = useState(0.7);
  const [running, setRunning] = useState(false);
  const [scaleId, setScaleId] = useState("shankarabharanam");
  const [held, setHeld] = useState<number[]>([]); // semitones above Sa

  const saHz = saFrequency(semitone, range);
  const scale = scaleById(scaleId);

  const settings = useMemo<DroneSettings>(
    () => ({ strings: tanpuraStrings(saHz, second), pluckSeconds, volume, brightness }),
    [saHz, second, pluckSeconds, volume, brightness],
  );
  const settingsRef = useRef(settings);
  const volumeRef = useRef(volume);
  useEffect(() => {
    settingsRef.current = settings;
    volumeRef.current = volume;
  }, [settings, volume]);

  const droneRef = useRef<DroneEngine | null>(null);
  const keysRef = useRef<KeysEngine | null>(null);

  // Whenever the held notes, the Sa or the instrument change, update what sounds.
  useEffect(() => {
    if (sound === "tanpura") return;
    keysRef.current?.setNotes(
      held.map((offset) => noteFrequency(saHz, offset)),
      sound === "synth" ? "synth" : "piano",
    );
  }, [held, saHz, sound]);

  useEffect(() => {
    keysRef.current?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    return () => {
      droneRef.current?.stop();
      keysRef.current?.stopAll();
    };
  }, []);

  function chooseSound(next: Sound) {
    if (next === sound) return;
    droneRef.current?.stop();
    droneRef.current = null;
    keysRef.current?.stopAll();
    keysRef.current = null;
    setRunning(false);
    setHeld([]);
    setSound(next);
  }

  async function toggleTanpura() {
    if (!droneRef.current) {
      droneRef.current = new DroneEngine(() => settingsRef.current);
    }
    if (running) {
      droneRef.current.stop();
      droneRef.current = null;
      setRunning(false);
    } else {
      await droneRef.current.start();
      setRunning(true);
    }
  }

  async function ensureKeys() {
    if (!keysRef.current) {
      keysRef.current = new KeysEngine(() => volumeRef.current);
    }
    await keysRef.current.ensureStarted();
  }

  async function toggleKey(offset: number) {
    await ensureKeys();
    setHeld((current) =>
      current.includes(offset)
        ? current.filter((o) => o !== offset)
        : [...current, offset].sort((a, b) => a - b),
    );
  }

  async function preset(offsets: number[]) {
    await ensureKeys();
    setHeld(offsets);
  }

  function releaseAll() {
    keysRef.current?.stopAll();
    keysRef.current = null;
    setHeld([]);
  }

  const keys = keysFor(scale);
  const ma = madhyamaOf(scale);
  const isKeys = sound !== "tanpura";

  return (
    <Card className="space-y-5">
      <h2 className="font-display text-xl font-semibold">Shruti and sustained notes</h2>

      <div>
        <div className="mb-1 text-sm font-medium">Sound</div>
        <div role="group" aria-label="Sound" className="grid gap-2 sm:grid-cols-3">
          {sounds.map((o) => (
            <button
              key={o.id}
              onClick={() => chooseSound(o.id)}
              aria-pressed={sound === o.id}
              className={`rounded-xl border p-3 text-left ${
                sound === o.id ? "border-indigo-deep bg-indigo-deep text-white" : "border-line bg-white hover:bg-saffron-soft"
              }`}
            >
              <div className="text-sm font-semibold">{o.label}</div>
              <div className={`mt-0.5 text-xs ${sound === o.id ? "text-white/80" : "text-muted"}`}>{o.text}</div>
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-1 text-sm font-medium">Sa (your tonic)</div>
        <div role="group" aria-label="Sa" className="grid grid-cols-6 gap-2">
          {NOTE_NAMES.map((name, index) => (
            <button
              key={name}
              onClick={() => setSemitone(index)}
              aria-pressed={semitone === index}
              className={`rounded-lg border py-2 text-sm font-medium ${
                semitone === index
                  ? "border-indigo-deep bg-indigo-deep text-white"
                  : "border-line bg-white hover:bg-saffron-soft"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <Segmented label="Range" value={range} options={ranges} onChange={setRange} />
        {!isKeys ? <Segmented label="First string" value={second} options={seconds} onChange={setSecond} /> : null}
      </div>

      <div className="rounded-xl bg-saffron-soft px-4 py-3 text-sm">
        <span className="font-medium">
          Sa = {NOTE_NAMES[semitone]} ({saHz.toFixed(1)} Hz)
        </span>
        {!isKeys ? (
          <span className="ml-3 text-muted">strings: {settings.strings.map((f) => f.toFixed(0)).join(" / ")} Hz</span>
        ) : null}
      </div>

      {isKeys ? (
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Scale</span>
            <select
              className="w-full rounded-lg border border-line bg-white px-3 py-2"
              value={scaleId}
              onChange={(e) => {
                const next = e.target.value;
                setScaleId(next);
                // Let go of held notes that are not keys in the new scale, so no note keeps
                // sounding without a lit key.
                const allowed = keysFor(scaleById(next));
                setHeld((current) => current.filter((offset) => allowed.includes(offset)));
              }}
            >
              {SCALES.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name} ({sc.note})
                </option>
              ))}
            </select>
          </label>

          <div>
            <div className="mb-1 text-sm font-medium">Keys: press to hold a note, press again to release</div>
            <div role="group" aria-label="Scale keys" className="flex flex-wrap gap-2">
              {keys.map((offset) => {
                const on = held.includes(offset);
                return (
                  <button
                    key={offset}
                    onClick={() => void toggleKey(offset)}
                    aria-pressed={on}
                    className={`flex h-16 w-14 flex-col items-center justify-center rounded-xl border text-sm font-semibold transition-colors ${
                      on
                        ? "border-saffron bg-saffron text-white"
                        : "border-line bg-white text-ink hover:bg-saffron-soft"
                    }`}
                  >
                    <span>{swaraLabel(offset)}</span>
                    <span className={`text-xs font-normal ${on ? "text-white/90" : "text-muted"}`}>
                      {NOTE_NAMES[(semitone + offset) % 12]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void preset([0, 7])}>
              Sa + Pa
            </Button>
            <Button
              variant="secondary"
              disabled={ma === null}
              title={ma === null ? "This scale has no Ma" : undefined}
              onClick={() => {
                if (ma !== null) void preset([0, ma]);
              }}
            >
              Sa + {ma === null ? "Ma" : swaraLabel(ma)}
            </Button>
            <Button variant="secondary" onClick={() => void preset([0, 7, 12])}>
              Sa + Pa + Sa&apos;
            </Button>
            <Button variant="secondary" onClick={() => void preset(keys)}>
              Whole scale
            </Button>
            <Button variant="danger" onClick={releaseAll} disabled={held.length === 0}>
              Release all
            </Button>
          </div>
          <p className="text-xs text-muted">
            Notes keep sounding until you release them. Changing Sa moves the held notes with it. Notes use equal
            temperament, like a keyboard.
          </p>
        </div>
      ) : (
        <>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Tone ({brightness < 0.34 ? "warm" : brightness < 0.67 ? "balanced" : "bright"})</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={brightness}
            onChange={(e) => setBrightness(Number(e.target.value))}
            className="w-full accent-saffron"
          />
          <span className="mt-1 block text-xs text-muted">Slide left if it sounds rough or buzzy, right for more shimmer. It changes while playing.</span>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Speed ({pluckSeconds.toFixed(1)} s per string)</span>
          <input
            type="range"
            min={0.6}
            max={2}
            step={0.1}
            value={pluckSeconds}
            onChange={(e) => setPluckSeconds(Number(e.target.value))}
            className="w-full accent-saffron"
          />
        </label>
        </>
      )}

      <label className="block text-sm">
        <span className="mb-1 block font-medium">Volume</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="w-full accent-saffron"
        />
      </label>

      {!isKeys ? (
        <>
          <Button onClick={toggleTanpura} variant={running ? "danger" : "primary"} className="w-full py-3 text-base">
            {running ? "Stop tanpura" : "Start tanpura"}
          </Button>
          <p className="text-xs text-muted">
            The strings are plucked in the order Pa, Sa, Sa, low Sa and ring into each other, with a short rest
            before the cycle repeats. Use headphones or a good speaker for the low strings.
          </p>
        </>
      ) : null}
    </Card>
  );
}
