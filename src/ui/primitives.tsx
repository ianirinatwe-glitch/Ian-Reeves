/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useId, useRef, useState } from "react";

export function Panel({
  title,
  hint,
  actions,
  children,
  className = "",
  id,
}: {
  title?: string;
  hint?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section className={`ow-panel ${className}`} id={id}>
      {(title || actions) && (
        <header className="ow-panel-head">
          {title && <h2>{title}</h2>}
          {hint && <span className="ow-hint">{hint}</span>}
          {actions && <div style={{ marginLeft: hint ? 0 : "auto" }}>{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  unit,
  note,
  hero,
  compact,
}: {
  label: string;
  value: string;
  unit?: string;
  note?: string;
  hero?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={`ow-stat${hero ? " is-hero" : ""}`}>
      <div className="ow-stat-label">{label}</div>
      <div className="ow-stat-value" style={compact ? { fontSize: 20 } : undefined}>
        {value}
        {unit && <small>{unit}</small>}
      </div>
      {note && <div className="ow-stat-note">{note}</div>}
    </div>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "warn" | "bad"; children: React.ReactNode }) {
  return (
    <span className={`ow-badge ${tone === "neutral" ? "" : tone}`}>
      <span className="ow-dot" />
      {children}
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (i + (e.key === "ArrowRight" ? 1 : -1) + options.length) % options.length;
    onChange(options[next].id);
    refs.current[next]?.focus();
  };
  return (
    <div className="ow-seg" role="tablist" aria-label={label}>
      {options.map((o, i) => (
        <button
          key={o.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="tab"
          aria-selected={o.id === value}
          tabIndex={o.id === value ? 0 : -1}
          onClick={() => onChange(o.id)}
          onKeyDown={(e) => onKey(e, i)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  const id = useId();
  return (
    <div className="ow-switch">
      <div id={id}>
        {label}
        {description && <small>{description}</small>}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={id} className="ow-toggle" onClick={() => onChange(!checked)} />
    </div>
  );
}

/**
 * Numeric input that lets the user type freely (including empty / partial values) and only
 * commits a valid, clamped number on blur or Enter. Invalid text shows an inline error and
 * never reaches the simulation.
 */
export function NumberField({
  label,
  value,
  onChange,
  unit,
  min,
  max,
  step = 1,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [error, setError] = useState("");
  const focused = useRef(false);

  // Reflect outside changes (presets, loaded projects) unless the user is typing.
  useEffect(() => {
    if (!focused.current) {
      setText(String(value));
      setError("");
    }
  }, [value]);

  const commit = () => {
    const n = Number(text.trim().replace(",", "."));
    if (text.trim() === "" || !Number.isFinite(n)) {
      setError("Enter a number");
      return;
    }
    if (min !== undefined && n < min) {
      setError(`Minimum is ${min}`);
      return;
    }
    if (max !== undefined && n > max) {
      setError(`Maximum is ${max}`);
      return;
    }
    setError("");
    if (n !== value) onChange(n);
    setText(String(n));
  };

  return (
    <div className="ow-field">
      <label htmlFor={id}>
        {label}
        {hint && <b>{hint}</b>}
      </label>
      <div className="ow-input-wrap">
        <input
          id={id}
          className="ow-input"
          inputMode="decimal"
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          onFocus={() => (focused.current = true)}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            focused.current = false;
            commit();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const cur = Number(text);
              const base = Number.isFinite(cur) ? cur : value;
              let next = base + (e.key === "ArrowUp" ? step : -step);
              if (min !== undefined) next = Math.max(min, next);
              if (max !== undefined) next = Math.min(max, next);
              next = Number(next.toFixed(6));
              setText(String(next));
              setError("");
              onChange(next);
            }
          }}
        />
        {unit && <span className="ow-input-unit">{unit}</span>}
      </div>
      {error && (
        <span className="ow-err" id={`${id}-err`} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export interface Toast {
  id: number;
  message: string;
  tone: "info" | "warn" | "error";
}

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(0);

  const notify = useCallback((message: string, tone: Toast["tone"] = "info") => {
    const id = ++counter.current;
    setToasts((t) => [...t.slice(-2), { id, message, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "info" ? 3800 : 6500);
  }, []);
  return { toasts, notify };
}

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="ow-toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="ow-toast" data-tone={t.tone}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

/** Closes on outside click or Escape. */
export function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}
