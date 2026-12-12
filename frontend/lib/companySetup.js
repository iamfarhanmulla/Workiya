// API calls for the company setup (industry, features, designations, client types) and the
// territory (HQs / branches and areas) and team structure. Each returns the response's data.
// companyId (last argument, optional): only a SUPER_ADMIN names the company to work on; the
// API pins everyone else to their own company.
import { api } from "@/lib/apiClient";

const unwrap = (res) => res.data.data;

// Request config carrying ?companyId (plus other query params) when a company is named.
function cfg(companyId, params = {}) {
  return { params: companyId ? { ...params, companyId } : params };
}

export const AREA_TYPES = Object.freeze([
  { value: "LOCAL", label: "HQ", hint: "Inside the head-office city" },
  { value: "DAY_TRIP", label: "Ex-HQ", hint: "Day trip outside it" },
  { value: "OVERNIGHT", label: "Out-station", hint: "Needs a night stay" },
]);

export const CATEGORY_COLORS = Object.freeze([
  "purple", "amber", "indigo", "teal", "green", "red", "slate",
]);

export const areaTypeLabel = (value) => AREA_TYPES.find((t) => t.value === value)?.label
  || value;

const get = async (url, companyId, params) => unwrap(await api.get(url, cfg(companyId, params)));
const put = async (url, body, companyId) => unwrap(await api.put(url, body, cfg(companyId)));
const post = async (url, body, companyId) => unwrap(await api.post(url, body, cfg(companyId)));
const del = async (url, companyId) => unwrap(await api.delete(url, cfg(companyId)));
const save = (id, url, body, companyId) => (id
  ? put(`${url}/${id}`, body, companyId) : post(url, body, companyId));

export const getSetup = (companyId) => get("/setup", companyId);
export const applyIndustry = (industry, features, companyId) => put(
  "/setup/industry",
  { industry, features },
  companyId,
);
export const saveFeatures = (features, companyId) => put(
  "/setup/features",
  { features },
  companyId,
);

export const listDesignations = (companyId) => get("/setup/designations", companyId);
export const saveDesignation = (id, body, companyId) => save(
  id,
  "/setup/designations",
  body,
  companyId,
);
export const reorderDesignations = (ids, companyId) => put(
  "/setup/designations/order",
  { ids },
  companyId,
);
export const deleteDesignation = (id, companyId) => del(`/setup/designations/${id}`, companyId);

export const listClientTypes = (companyId) => get("/setup/client-types", companyId);
export const saveClientType = (id, body, companyId) => save(
  id,
  "/setup/client-types",
  body,
  companyId,
);
export const deleteClientType = (id, companyId) => del(`/setup/client-types/${id}`, companyId);
export const saveCategory = (typeId, id, body, companyId) => (id
  ? put(`/setup/categories/${id}`, body, companyId)
  : post(`/setup/client-types/${typeId}/categories`, body, companyId));
export const deleteCategory = (id, companyId) => del(`/setup/categories/${id}`, companyId);

export const getTerritorySummary = (companyId) => get("/territory/summary", companyId);
export const listBranches = (companyId) => get("/territory/branches", companyId);
export const saveBranch = (id, body, companyId) => save(
  id,
  "/territory/branches",
  body,
  companyId,
);
export const deleteBranch = (id, companyId) => del(`/territory/branches/${id}`, companyId);
export const listAreas = (branchId, companyId) => get(
  "/territory/areas",
  companyId,
  branchId ? { branchId } : {},
);
export const saveArea = (id, body, companyId) => save(id, "/territory/areas", body, companyId);
export const deleteArea = (id, companyId) => del(`/territory/areas/${id}`, companyId);

export const getTeam = (companyId) => get("/team", companyId);
// Who a person may report to. role: "EMPLOYEE" | "MANAGER"; personId: the person being edited.
export const getReportsTo = (role, personId, companyId) => get(
  "/team/reports-to",
  companyId,
  personId ? { role, personId } : { role },
);
export const takeOver = (fromUserId, toUserId, companyId) => post(
  "/team/take-over",
  { fromUserId, toUserId },
  companyId,
);
