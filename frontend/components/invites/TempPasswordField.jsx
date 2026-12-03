"use client";

import { useId } from "react";

const WORDS = [
  "Tide", "Mango", "River", "Cedar", "Pearl", "Comet", "Maple", "Coral", "Lotus", "Amber",
  "Falcon", "Harbor", "Meadow", "Summit", "Willow", "Saffron", "Monsoon", "Orbit", "Tulsi",
  "Jasmine", "Granite", "Lantern", "Pepper", "Quartz",
];

function randomInt(max) {
  const values = new Uint32Array(1);
  globalThis.crypto.getRandomValues(values);
  return values[0] % max;
}

// Easy to read aloud or type from a note: Word-Word-1234 (well over the 8-character minimum).
export function suggestPassword() {
  const digits = String(1000 + randomInt(9000));
  return `${WORDS[randomInt(WORDS.length)]}-${WORDS[randomInt(WORDS.length)]}-${digits}`;
}

// The temporary password an admin gives someone in person. They must change it at first
// sign-in, so the admin never knows their real password.
export default function TempPasswordField({ value, onChange, onCopied }) {
  const id = useId();

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      onCopied?.();
    } catch {
      // Clipboard blocked: the password is visible in the box to copy by hand.
    }
  }

  return (
    <div className="wk-field">
      <label htmlFor={id} className="wk-label">
        Temporary password
        <span className="wk-req" aria-hidden="true">*</span>
      </label>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          id={id}
          className="wk-input wk-mono"
          style={{ flex: 1 }}
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="wk-btn wk-btn--secondary"
          onClick={() => onChange(suggestPassword())}
        >
          <span className="material-symbols-outlined" aria-hidden="true">autorenew</span>
          New
        </button>
        <button type="button" className="wk-btn wk-btn--secondary" onClick={copy}>
          <span className="material-symbols-outlined" aria-hidden="true">content_copy</span>
          Copy
        </button>
      </div>
      <span className="wk-help">
        Give it to them in person. They must choose their own password at first sign-in.
      </span>
    </div>
  );
}
