"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { inputClass } from "@/components/ui";
import { normalizeTags } from "@/lib/profile/tags";

/** A small list editor: type a value, press Enter or comma, remove with the x. */
export function TagInput({
  label,
  hint,
  values,
  onChange,
  suggestions,
  max = 6,
}: {
  label: string;
  hint?: string;
  values: string[];
  onChange: (next: string[]) => void;
  suggestions: string[];
  max?: number;
}) {
  const [draft, setDraft] = useState("");
  const listId = useId();
  const inputId = useId();

  function commit() {
    if (draft.trim() === "") return;
    onChange(normalizeTags([...values, draft], max));
    setDraft("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commit();
    } else if (event.key === "Backspace" && draft === "" && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  }

  return (
    <div className="text-sm">
      <label htmlFor={inputId} className="mb-1 block font-medium text-ink">
        {label}
      </label>
      {values.length > 0 ? (
        <ul className="mb-2 flex flex-wrap gap-2" aria-label={`${label} chosen`}>
          {values.map((value) => (
            <li
              key={value}
              className="flex items-center gap-1 rounded-full bg-saffron-soft px-3 py-1 text-saffron-dark"
            >
              {value}
              <button
                type="button"
                onClick={() => onChange(values.filter((v) => v !== value))}
                aria-label={`Remove ${value}`}
                className="rounded-full px-1 leading-none hover:bg-saffron/20"
              >
                x
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        id={inputId}
        className={inputClass}
        list={listId}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={commit}
        placeholder={values.length >= max ? `Up to ${max}` : "Type and press Enter"}
        disabled={values.length >= max}
        maxLength={40}
      />
      <datalist id={listId}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </div>
  );
}
