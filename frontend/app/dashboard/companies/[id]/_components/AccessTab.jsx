"use client";

import { useState } from "react";
import ModulesTab from "@/app/dashboard/permissions/_components/ModulesTab";
import RoleAccessTab from "@/app/dashboard/permissions/_components/RoleAccessTab";
import useRecordList from "@/hooks/useRecordList";

// The company's modules and what each role may do in them (the Permissions page, for one company).
export default function AccessTab({ companyId, modules, notify }) {
  const [part, setPart] = useState("modules");
  const companies = useRecordList("/companies", { optional: true });
  return (
    <>
      <div className="wk-seg" role="group" aria-label="Modules or role access">
        <button type="button" aria-pressed={part === "modules"} onClick={() => setPart("modules")}>
          Modules
        </button>
        <button type="button" aria-pressed={part === "roles"} onClick={() => setPart("roles")}>
          Role access
        </button>
      </div>
      {part === "modules"
        ? <ModulesTab data={modules} />
        : <RoleAccessTab companyId={companyId} companies={companies.items} notify={notify} />}
    </>
  );
}
