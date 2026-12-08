import Link from "next/link";

const steps = [
  {
    title: "Make a group",
    text: "Invite your band, your class or your practice buddies with a short code.",
  },
  {
    title: "Practise every day",
    text: "Start the timer, play, stop. The server keeps the clock, so the count is honest.",
  },
  {
    title: "Keep the streak",
    text: "If anyone in the group misses a day, the group streak resets. Earn points for freezes to cover a bad day.",
  },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5">
        <span className="font-display text-2xl font-semibold text-indigo-deep">Aaroh</span>
        <nav className="flex items-center gap-2 text-sm font-medium" aria-label="Account">
          <Link href="/login" className="rounded-lg px-3 py-1.5 text-indigo-deep hover:bg-saffron-soft">
            Log in
          </Link>
          <Link href="/signup" className="rounded-lg bg-saffron px-4 py-2 text-white hover:bg-saffron-dark">
            Sign up
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4">
        <section className="py-16 sm:py-24">
          <p className="mb-3 text-sm font-medium uppercase tracking-widest text-saffron-dark">
            For musicians who mean it
          </p>
          <h1 className="max-w-2xl font-display text-5xl font-semibold leading-tight text-ink sm:text-6xl">
            Practise together. Keep the streak.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
            Aaroh is a daily practice tracker for groups. Everyone logs their riyaaz, the group
            streak grows, and nobody wants to be the one who breaks it.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="rounded-lg bg-saffron px-6 py-3 font-medium text-white hover:bg-saffron-dark">
              Start a group
            </Link>
            <Link href="/login" className="rounded-lg border border-line bg-white px-6 py-3 font-medium text-ink hover:bg-saffron-soft">
              I already have an account
            </Link>
          </div>
        </section>

        <section className="grid gap-4 pb-20 sm:grid-cols-3" aria-label="How it works">
          {steps.map((step, index) => (
            <div key={step.title} className="rounded-2xl border border-line bg-card p-6">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-full bg-indigo-deep font-display text-lg text-white">
                {index + 1}
              </div>
              <h2 className="mb-1 font-display text-xl font-semibold">{step.title}</h2>
              <p className="text-sm leading-6 text-muted">{step.text}</p>
            </div>
          ))}
        </section>
      </main>
      <footer className="mx-auto w-full max-w-5xl px-4 py-6 text-center text-sm text-muted">
        <Link href="/privacy" className="underline">Privacy policy</Link>
      </footer>
    </div>
  );
}
