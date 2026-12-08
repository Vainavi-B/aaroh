"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/client/api";
import type { User } from "@/lib/client/types";

const UserContext = createContext<User | null>(null);

export function useUser(): User {
  const user = useContext(UserContext);
  if (!user) throw new Error("useUser must be used inside AppShell");
  return user;
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

const links = [
  { href: "/dashboard", label: "Groups" },
  { href: "/practice", label: "Practice" },
  { href: "/musicians", label: "Find musicians" },
  { href: "/requests", label: "Requests" },
  { href: "/practice-room", label: "Practice room" },
];

/** Wraps every signed-in page: checks the session, shows the top bar. */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api<User>("/api/auth/me")
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
          router.replace("/login");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  // How many contact requests wait for your answer; refreshed on every page change.
  useEffect(() => {
    let cancelled = false;
    api<{ pending: number }>("/api/contact-requests/count")
      .then((data) => {
        if (!cancelled) setPending(data.pending);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  async function logout() {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
    }
  }

  if (!user) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted" role="status">
        Loading...
      </div>
    );
  }

  return (
    <UserContext.Provider value={user}>
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="font-display text-2xl font-semibold text-indigo-deep">
              Aaroh
            </Link>
            <nav className="flex gap-1" aria-label="Main">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive(pathname, link.href) ? "page" : undefined}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                    isActive(pathname, link.href)
                      ? "bg-saffron-soft text-saffron-dark"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {link.label}
                  {link.href === "/requests" && pending > 0 ? (
                    <span
                      className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-saffron px-1.5 text-xs font-semibold text-white"
                      aria-label={`${pending} waiting for your answer`}
                    >
                      {pending}
                    </span>
                  ) : null}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Link
              href="/profile"
              aria-current={pathname.startsWith("/profile") ? "page" : undefined}
              title="View your profile"
              className={`flex items-center gap-2 rounded-lg px-2 py-1.5 font-medium hover:bg-saffron-soft ${
                pathname.startsWith("/profile") ? "bg-saffron-soft text-saffron-dark" : "text-ink"
              }`}
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-deep text-xs font-semibold text-white"
                aria-hidden="true"
              >
                {user.name.trim().charAt(0).toUpperCase()}
              </span>
              <span className="hidden sm:inline">{user.name}</span>
            </Link>
            <button onClick={logout} className="rounded-lg px-3 py-1.5 font-medium text-indigo-deep hover:bg-saffron-soft">
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
      <footer className="mx-auto w-full max-w-5xl px-4 pb-6 text-center text-xs text-muted">
        <Link href="/privacy" className="underline">Privacy policy</Link>
      </footer>
    </UserContext.Provider>
  );
}
