import Link from "next/link";

export const metadata = { title: "Privacy policy · Aaroh" };

const sections = [
  {
    title: "What Aaroh collects",
    body: [
      "Account details: your name, your email address and a password hash. Your password itself is never stored.",
      "If you sign in with Google, Aaroh receives only your name and verified email address. It does not read your Gmail, contacts, calendar or any other Google data.",
      "Profile details you choose to add: instruments, genres, locality, years of training, whether you are open to teaching, and a short bio. You decide whether your profile is public or private.",
      "Practice activity: sessions you start and stop, group memberships, streaks and points.",
      "Contact requests: the short message you send and, when a request is approved, the contact details the other person chooses to share with you.",
    ],
  },
  {
    title: "How it is used",
    body: [
      "To run the app: signing you in, keeping streaks and points, and letting other musicians find public profiles and send contact requests.",
      "Contact details are shown only to the person who asked, and only after you approve the request. Aaroh does not sell your data, show advertising or share it with third parties.",
    ],
  },
  {
    title: "Cookies",
    body: [
      "Aaroh uses one session cookie to keep you logged in, and a short-lived cookie while you sign in with Google. There are no advertising or tracking cookies.",
    ],
  },
  {
    title: "Where data is stored",
    body: [
      "Data is stored in a PostgreSQL database hosted by Supabase, and the app is hosted by Vercel.",
    ],
  },
  {
    title: "Your choices",
    body: [
      "You can make your profile private at any time. To have your account and data deleted, open an issue on the project page below and it will be removed.",
    ],
  },
  {
    title: "About this project",
    body: [
      "Aaroh is a student capstone project, not a commercial service. This policy may change as the project changes.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
      <Link href="/" className="font-display text-2xl font-semibold text-indigo-deep">
        Aaroh
      </Link>
      <h1 className="mt-6 font-display text-4xl font-semibold text-ink">Privacy policy</h1>
      <p className="mt-2 text-sm text-muted">Last updated 9 December 2026</p>

      {sections.map((section) => (
        <section key={section.title} className="mt-8">
          <h2 className="font-display text-2xl font-semibold text-ink">{section.title}</h2>
          <div className="mt-2 space-y-3 text-ink">
            {section.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </section>
      ))}

      <p className="mt-10 text-sm text-muted">
        Questions or deletion requests:{" "}
        <a
          href="https://github.com/Vainavi-B/aaroh/issues"
          className="underline"
        >
          github.com/Vainavi-B/aaroh/issues
        </a>
      </p>
    </div>
  );
}
