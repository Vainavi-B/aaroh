import type { ButtonHTMLAttributes, ReactNode } from "react";

export const inputClass =
  "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-indigo-deep";

const variants = {
  primary: "bg-saffron text-white hover:bg-saffron-dark disabled:bg-saffron/50",
  secondary: "border border-line bg-white text-ink hover:bg-saffron-soft disabled:opacity-50",
  danger: "bg-danger text-white hover:opacity-90 disabled:opacity-50",
  ghost: "text-indigo-deep hover:bg-saffron-soft disabled:opacity-50",
} as const;

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed ${variants[variant]} ${className}`}
    />
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-line bg-card p-5 shadow-sm ${className}`}>
      {children}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-ink">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function Notice({
  kind = "error",
  children,
}: {
  kind?: "error" | "success" | "info";
  children: ReactNode;
}) {
  const style =
    kind === "error"
      ? "bg-danger-soft text-danger border-danger/30"
      : kind === "success"
        ? "bg-leaf-soft text-leaf border-leaf/30"
        : "bg-saffron-soft text-saffron-dark border-saffron/30";
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`rounded-lg border px-3 py-2 text-sm ${style}`}>
      {children}
    </div>
  );
}

export function StreakBadge({ value, label = "day streak" }: { value: number; label?: string }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`flex h-14 w-14 items-center justify-center rounded-full font-display text-2xl font-semibold ${
          value > 0 ? "bg-saffron text-white" : "bg-line text-muted"
        }`}
        aria-hidden="true"
      >
        {value}
      </div>
      <div className="text-sm leading-tight text-muted">
        <span className="sr-only">{value} </span>
        {label}
      </div>
    </div>
  );
}
