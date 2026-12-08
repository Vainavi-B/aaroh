"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, errorMessage } from "@/lib/client/api";
import { Button, Card, Field, inputClass, Notice } from "@/components/ui";

export function AuthForm({
  mode,
  notice = "",
}: {
  mode: "login" | "signup";
  notice?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api(isSignup ? "/api/auth/signup" : "/api/auth/login", {
        body: isSignup ? { name, email, password } : { email, password },
      });
      router.push("/dashboard");
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-6 block text-center font-display text-4xl font-semibold text-indigo-deep">
          Aaroh
        </Link>
        <Card>
          <h1 className="mb-4 font-display text-2xl font-semibold">
            {isSignup ? "Create your account" : "Welcome back"}
          </h1>
          <form onSubmit={submit} className="space-y-4">
            {isSignup ? (
              <Field label="Your name">
                <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoComplete="name" />
              </Field>
            ) : null}
            <Field label="Email">
              <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </Field>
            <Field label="Password" hint={isSignup ? "At least 8 characters." : undefined}>
              <input
                className={inputClass}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete={isSignup ? "new-password" : "current-password"}
              />
            </Field>
            {error ? <Notice>{error}</Notice> : null}
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Please wait..." : isSignup ? "Sign up" : "Log in"}
            </Button>
          </form>
          <div className="my-4 flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-current opacity-20" />
            or
            <span className="h-px flex-1 bg-current opacity-20" />
          </div>
          <a
            href="/api/auth/google/start"
            className="block w-full rounded-lg border border-current/20 px-4 py-2 text-center text-sm font-medium hover:bg-black/5"
          >
            Continue with Google
          </a>
        </Card>
        <p className="mt-4 text-center text-sm text-muted">
          {isSignup ? "Already have an account? " : "New to Aaroh? "}
          <Link href={isSignup ? "/login" : "/signup"} className="font-medium text-indigo-deep underline">
            {isSignup ? "Log in" : "Sign up"}
          </Link>
        </p>
        <p className="mt-2 text-center text-xs text-muted">
          <Link href="/privacy" className="underline">Privacy policy</Link>
        </p>
      </div>
    </div>
  );
}
