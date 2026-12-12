import { api } from "@/lib/apiClient";
import * as companySetup from "./companySetup";

jest.mock("@/lib/apiClient", () => ({
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn(),
  },
}));

const BODY = { name: "x" };
const NONE = { params: {} };

describe("companySetup", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    ["get", "post", "put", "delete"].forEach((verb) => {
      api[verb].mockResolvedValue({ data: { success: true, data: `${verb} result` } });
    });
  });

  it.each([
    ["getSetup", [], "get", ["/setup", NONE]],
    ["applyIndustry", ["PHARMA", { territory: true }], "put", [
      "/setup/industry", { industry: "PHARMA", features: { territory: true } }, NONE,
    ]],
    ["saveFeatures", [{ teamLevels: true }], "put", [
      "/setup/features", { features: { teamLevels: true } }, NONE,
    ]],
    ["listDesignations", [], "get", ["/setup/designations", NONE]],
    ["saveDesignation", [null, BODY], "post", ["/setup/designations", BODY, NONE]],
    ["saveDesignation", [3, BODY], "put", ["/setup/designations/3", BODY, NONE]],
    ["reorderDesignations", [[2, 1]], "put", [
      "/setup/designations/order", { ids: [2, 1] }, NONE,
    ]],
    ["deleteDesignation", [3], "delete", ["/setup/designations/3", NONE]],
    ["listClientTypes", [], "get", ["/setup/client-types", NONE]],
    ["saveClientType", [null, BODY], "post", ["/setup/client-types", BODY, NONE]],
    ["saveClientType", [4, BODY], "put", ["/setup/client-types/4", BODY, NONE]],
    ["deleteClientType", [4], "delete", ["/setup/client-types/4", NONE]],
    ["saveCategory", [4, null, BODY], "post", ["/setup/client-types/4/categories", BODY, NONE]],
    ["saveCategory", [4, 8, BODY], "put", ["/setup/categories/8", BODY, NONE]],
    ["deleteCategory", [8], "delete", ["/setup/categories/8", NONE]],
    ["getTerritorySummary", [], "get", ["/territory/summary", NONE]],
    ["listBranches", [], "get", ["/territory/branches", NONE]],
    ["saveBranch", [null, BODY], "post", ["/territory/branches", BODY, NONE]],
    ["saveBranch", [5, BODY], "put", ["/territory/branches/5", BODY, NONE]],
    ["deleteBranch", [5], "delete", ["/territory/branches/5", NONE]],
    ["listAreas", [], "get", ["/territory/areas", NONE]],
    ["listAreas", [5], "get", ["/territory/areas", { params: { branchId: 5 } }]],
    ["saveArea", [null, BODY], "post", ["/territory/areas", BODY, NONE]],
    ["saveArea", [6, BODY], "put", ["/territory/areas/6", BODY, NONE]],
    ["deleteArea", [6], "delete", ["/territory/areas/6", NONE]],
    ["getTeam", [], "get", ["/team", NONE]],
    ["takeOver", [1, 2], "post", ["/team/take-over", { fromUserId: 1, toUserId: 2 }, NONE]],
  ])("%s(%j) calls %s and returns the data", async (name, args, verb, request) => {
    // Act
    const run = { ...companySetup }[name];
    const data = await run(...args);

    // Assert
    expect(api[verb]).toHaveBeenCalledWith(...request);
    expect(data).toBe(`${verb} result`);
  });

  it("names the company for a SUPER_ADMIN in the query string", async () => {
    // Act
    await companySetup.listAreas(5, 9);
    await companySetup.saveBranch(2, BODY, 9);
    await companySetup.deleteArea(6, 9);

    // Assert
    expect(api.get).toHaveBeenCalledWith("/territory/areas", {
      params: { branchId: 5, companyId: 9 },
    });
    expect(api.put).toHaveBeenCalledWith("/territory/branches/2", BODY, {
      params: { companyId: 9 },
    });
    expect(api.delete).toHaveBeenCalledWith("/territory/areas/6", { params: { companyId: 9 } });
  });

  it("labels area types, falling back to the raw value", () => {
    // Act / Assert
    expect(companySetup.areaTypeLabel("DAY_TRIP")).toBe("Ex-HQ");
    expect(companySetup.areaTypeLabel("BOAT")).toBe("BOAT");
    expect(companySetup.CATEGORY_COLORS).toContain("teal");
  });
});
