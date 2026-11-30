"use client";

import { useState } from "react";

export function CopyableId({
  id,
  length = 8,
  showFull = false,
}: {
  id: string;
  length?: number;
  showFull?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  if (!id) return <span>—</span>;

  const copy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      title={`Bấm để sao chép mã đầy đủ: ${id}`}
      className={copied ? "copyable-id is-copied" : "copyable-id"}
    >
      <span>{copied ? "Đã sao chép" : showFull ? id : `${id.slice(0, length)}…`}</span>
    </button>
  );
}
