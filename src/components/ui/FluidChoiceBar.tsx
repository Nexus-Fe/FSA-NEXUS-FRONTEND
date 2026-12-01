"use client";

import { useRef } from "react";

/** `count`, when given and above zero, is shown after the label. */
type Choice<T extends string> = { value: T; label: string; count?: number };

export function FluidChoiceBar<T extends string>({ options, value, onChange, ariaLabel, mode = "tabs", compact = false }: {
  options: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  mode?: "tabs" | "filter";
  compact?: boolean;
}) {
  const barRef = useRef<HTMLDivElement>(null);

  return <div ref={barRef} className={`fluid-choice-bar${compact ? " fluid-choice-bar-compact" : ""}`} role={mode === "tabs" ? "tablist" : "group"} aria-label={ariaLabel} onKeyDown={(event) => {
    if (mode !== "tabs" || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const buttons = [...(barRef.current?.querySelectorAll<HTMLButtonElement>(".fluid-choice") ?? [])];
    const current = buttons.indexOf(event.target as HTMLButtonElement);
    if (current < 0 || !buttons.length) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (current + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next].focus();
    onChange(options[next].value);
  }}>
    {options.map((option) => <button key={option.value} type="button" className="fluid-choice" data-value={option.value} data-active={value === option.value} role={mode === "tabs" ? "tab" : undefined} tabIndex={mode === "tabs" && value !== option.value ? -1 : undefined} aria-selected={mode === "tabs" ? value === option.value : undefined} aria-pressed={mode === "filter" ? value === option.value : undefined} onClick={() => onChange(option.value)}>{option.label}{option.count ? <span className="fluid-choice-count">{option.count}</span> : null}</button>)}
  </div>;
}
