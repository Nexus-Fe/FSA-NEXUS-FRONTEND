"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { validationMessage } from "@/lib/forms/validation-message";

type Hint = { text: string; top: number; left: number; maxWidth: number };

const HINT_ID = "bu-form-hint";

/**
 * Replaces the browser's own "please fill in this field" bubble (its language and look cannot be changed) with one
 * Vietnamese message under the first invalid field. The browser still does the checking and still blocks the submit.
 */
export function FormHints() {
  const [hint, setHint] = useState<Hint | null>(null);

  useEffect(() => {
    let target: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null = null;
    function clear() {
      target?.removeAttribute("aria-invalid");
      target?.removeAttribute("aria-describedby");
      target = null;
      setHint(null);
    }
    function onInvalid(event: Event) {
      const field = event.target;
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return;
      event.preventDefault();
      // The browser reports every invalid field in order; only the first one is explained.
      const first = field.form?.querySelector(":is(input, select, textarea):invalid");
      if (first && first !== field) return;
      clear();
      target = field;
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", HINT_ID);
      field.scrollIntoView({ block: "center" });
      field.focus({ preventScroll: true });
      const box = field.getBoundingClientRect();
      const width = Math.min(320, window.innerWidth - 16);
      setHint({
        text: validationMessage(field),
        top: box.bottom + window.scrollY + 4,
        left: Math.max(8, Math.min(box.left, window.innerWidth - width - 8)) + window.scrollX,
        maxWidth: width,
      });
    }
    function onEdit(event: Event) {
      if (event.target === target) clear();
    }
    document.addEventListener("invalid", onInvalid, true);
    document.addEventListener("input", onEdit, true);
    document.addEventListener("change", onEdit, true);
    document.addEventListener("focusout", onEdit, true);
    return () => {
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", onEdit, true);
      document.removeEventListener("change", onEdit, true);
      document.removeEventListener("focusout", onEdit, true);
    };
  }, []);

  if (!hint) return null;
  return createPortal(
    <p id={HINT_ID} className="bu-form-hint" role="alert" style={{ top: hint.top, left: hint.left, maxWidth: hint.maxWidth }}>{hint.text}</p>,
    document.body,
  );
}
