"use client";

import { useState } from "react";

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to the textarea copy path when clipboard permission is denied.
  }
  const area = document.createElement("textarea");
  area.value = value;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.left = "-9999px";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(area);
  return ok;
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const copiedLabel = label.replace(/^Copy\b/, "Copied");
  return (
    <button
      type="button"
      className="secondary"
      aria-live="polite"
      onClick={async () => {
        const ok = await copyText(value);
        setCopied(ok);
        setFailed(!ok);
        window.setTimeout(() => {
          setCopied(false);
          setFailed(false);
        }, 1500);
      }}
    >
      {copied ? copiedLabel : failed ? "Copy failed. Select the text and copy it." : label}
    </button>
  );
}
