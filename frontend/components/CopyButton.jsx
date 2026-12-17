"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";

const COPIED_MS = 2000;

// Copies `text`, then says "Copied" for a moment. label is the accessible name, e.g. "Copy
// company code"; compact shows the icon only. A blocked clipboard leaves the text on screen.
export default function CopyButton({ text, label, compact = false }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard blocked: the text is visible to copy by hand.
    }
  }

  const look = compact ? "wk-btn--ghost wk-btn--icon wk-btn--sm" : "wk-btn--secondary";
  return (
    <button
      type="button"
      className={`wk-btn ${look}`}
      title={compact ? label : undefined}
      aria-label={copied ? "Copied" : label}
      onClick={copy}
    >
      <Icon name={copied ? "check" : "content_copy"} size={compact ? 16 : undefined} />
      {!compact && (copied ? "Copied" : "Copy")}
    </button>
  );
}
