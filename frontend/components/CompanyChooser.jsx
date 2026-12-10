"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/apiClient";

// For a SUPER_ADMIN: which company a page works on. Lists the companies once.
export default function CompanyChooser({ value, onChange, id = "company-chooser" }) {
  const [companies, setCompanies] = useState([]);
  useEffect(() => {
    let active = true;
    api.get("/companies")
      .then((res) => active && setCompanies(res.data?.success ? res.data.data : []))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return (
    <section className="wk-card" style={{ marginBottom: 16 }}>
      <div className="wk-card-bd">
        <div className="wk-field" style={{ maxWidth: 360, margin: 0 }}>
          <label className="wk-label" htmlFor={id}>Company</label>
          <select
            id={id}
            className="wk-select"
            value={value || ""}
            onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Choose a company</option>
            {companies.map((c) => <option key={c.Id} value={c.Id}>{c.Name}</option>)}
          </select>
        </div>
      </div>
    </section>
  );
}
