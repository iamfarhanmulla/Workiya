"use client";

import CopyButton from "@/components/CopyButton";
import { SettingsCard } from "./FormBits";

// The company code (read-only): everyone types it with their username or email to sign in,
// so the admin shares it with new staff. Only WorKiya changes it.
export default function CompanyCodeSection({ code }) {
  return (
    <SettingsCard
      id="company-code"
      title="Company code"
      desc="Your people type this code with their username or email to sign in."
    >
      <div className="wk-card-bd">
        <div className="wk-field" style={{ maxWidth: 420 }}>
          <label className="wk-label" htmlFor="stg-company-code">Sign-in code</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              id="stg-company-code"
              className="wk-input wk-mono"
              style={{ flex: 1 }}
              readOnly
              aria-describedby="stg-company-code-hint"
              value={code}
            />
            <CopyButton text={code} label="Copy company code" />
          </div>
          <span className="wk-help" id="stg-company-code-hint">
            Share it with new staff. Ask WorKiya support if it needs to change.
          </span>
        </div>
      </div>
    </SettingsCard>
  );
}
