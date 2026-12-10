// API calls for the company setup (industry, features, designations, client types) and the
// territory (HQs / branches and areas) and team structure. Each returns the response's data.
import { api } from "@/lib/apiClient";

const unwrap = (res) => res.data.data;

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

export const getSetup = async () => unwrap(await api.get("/setup"));
export const applyIndustry = async (industry, features) => unwrap(
  await api.put("/setup/industry", { industry, features }),
);
export const saveFeatures = async (features) => unwrap(
  await api.put("/setup/features", { features }),
);

export const listDesignations = async () => unwrap(await api.get("/setup/designations"));
export const saveDesignation = async (id, body) => unwrap(id
  ? await api.put(`/setup/designations/${id}`, body)
  : await api.post("/setup/designations", body));
export const reorderDesignations = async (ids) => unwrap(
  await api.put("/setup/designations/order", { ids }),
);
export const deleteDesignation = async (id) => unwrap(
  await api.delete(`/setup/designations/${id}`),
);

export const listClientTypes = async () => unwrap(await api.get("/setup/client-types"));
export const saveClientType = async (id, body) => unwrap(id
  ? await api.put(`/setup/client-types/${id}`, body)
  : await api.post("/setup/client-types", body));
export const deleteClientType = async (id) => unwrap(
  await api.delete(`/setup/client-types/${id}`),
);
export const saveCategory = async (typeId, id, body) => unwrap(id
  ? await api.put(`/setup/categories/${id}`, body)
  : await api.post(`/setup/client-types/${typeId}/categories`, body));
export const deleteCategory = async (id) => unwrap(await api.delete(`/setup/categories/${id}`));

export const getTerritorySummary = async () => unwrap(await api.get("/territory/summary"));
export const listBranches = async () => unwrap(await api.get("/territory/branches"));
export const saveBranch = async (id, body) => unwrap(id
  ? await api.put(`/territory/branches/${id}`, body)
  : await api.post("/territory/branches", body));
export const deleteBranch = async (id) => unwrap(await api.delete(`/territory/branches/${id}`));
export const listAreas = async (branchId) => unwrap(await api.get("/territory/areas", {
  params: branchId ? { branchId } : {},
}));
export const saveArea = async (id, body) => unwrap(id
  ? await api.put(`/territory/areas/${id}`, body)
  : await api.post("/territory/areas", body));
export const deleteArea = async (id) => unwrap(await api.delete(`/territory/areas/${id}`));

export const getTeam = async () => unwrap(await api.get("/team"));
export const takeOver = async (fromUserId, toUserId) => unwrap(
  await api.post("/team/take-over", { fromUserId, toUserId }),
);
