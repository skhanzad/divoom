import { useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { clamp } from "./model";
export function NumberBox({
  name,
  value,
  min = -2048,
  max = 2048,
  change,
  step = 1,
  disabled = false,
}: {
  name: string;
  value: number;
  min?: number;
  max?: number;
  change: (n: number) => void;
  step?: number;
  disabled?: boolean;
}) {
  const [draft, set] = useState<string | null>(null);
  return (
    <label className="number">
      <span>{name}</span>
      <input
        type="number"
        disabled={disabled}
        aria-label={name}
        min={min}
        max={max}
        step={step}
        value={draft ?? +value.toFixed(3)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          set(e.target.value);
          const n = e.target.valueAsNumber;
          if (Number.isFinite(n) && n >= min && n <= max)
            change(step === 1 ? Math.round(n) : n);
        }}
        onBlur={() => {
          if (draft !== null && draft !== "" && Number.isFinite(+draft))
            change(clamp(step === 1 ? Math.round(+draft) : +draft, min, max));
          set(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) close();
      }}
    >
      <section role="dialog" aria-label={title} className="dialog">
        <header>
          <strong>{title}</strong>
          <button title="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export const screens = [0, 1, 2, 3, 4];
export function ScreenPicker({
  mask,
  change,
}: {
  mask: number[];
  change: (m: number[]) => void;
}) {
  return (
    <div className="screenPicker">
      {screens.map((i) => (
        <button
          key={i}
          className={mask.includes(i) ? "active" : ""}
          onClick={() =>
            change(
              mask.includes(i) ? mask.filter((a) => a !== i) : [...mask, i],
            )
          }
        >
          {i + 1}
        </button>
      ))}
    </div>
  );
}
