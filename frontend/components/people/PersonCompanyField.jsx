"use client";

import { SelectField } from "@/components/FormFields";
import { useCurrentUser } from "@/hooks/useCurrentUser";

// What a person form forgets when its company or role changes: who they report to (and,
// on a new company, the old company's designation, HQ and areas).
export function changeOf(key, value) {
  if (key === "companyId") {
    return {
      companyId: value, managerId: "", designationId: "", branchId: "", areaIds: [],
    };
  }
  if (key === "roleId") return { roleId: value, managerId: "" };
  return { [key]: value };
}

// A SUPER_ADMIN chooses the company first; everyone else adds to their own (shown, locked).
export function useChoosesCompany() {
  return useCurrentUser()?.roleCode === "SUPER_ADMIN";
}

const labelOf = (c) => (c.City ? `${c.Name} — ${c.City}` : c.Name);

// The first field of a person form. companies: from /users/companies (an admin gets only
// their own company).
export default function PersonCompanyField({
  id, companies, value, onChange,
}) {
  const chooses = useChoosesCompany();
  const options = companies.map((c) => ({ value: c.Id, label: labelOf(c) }));
  if (!chooses) {
    return (
      <SelectField
        id={id}
        label="Company"
        options={options.slice(0, 1)}
        value={options[0]?.value ?? ""}
        onChange={() => {}}
        disabled
      />
    );
  }
  return (
    <SelectField
      id={id}
      label="Company"
      required
      placeholder="Select company…"
      options={options}
      value={value}
      onChange={onChange}
    />
  );
}
