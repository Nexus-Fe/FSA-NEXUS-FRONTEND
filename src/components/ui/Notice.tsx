import type { HTMLAttributes, ReactNode } from "react";

export type NoticeTone = "info" | "success" | "warning" | "danger";

/**
 * An in-page message. The tone says what kind of message it is; `role` says whether it is announced
 * ("alert" for a failure, "status" for progress). The icon and colours come from the buyer theme.
 */
export function Notice({
  as: Tag = "p",
  tone = "info",
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLElement> & { as?: "p" | "div"; tone?: NoticeTone; children: ReactNode }) {
  return (
    <Tag {...rest} className={["notice", `notice-${tone}`, className].filter(Boolean).join(" ")}>
      {children}
    </Tag>
  );
}
