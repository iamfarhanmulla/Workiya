const companySetupService = require("../services/companySetup.service");
const companyModuleService = require("../services/companyModule.service");
const designationService = require("../services/designation.service");
const clientTypeService = require("../services/clientType.service");
const { requireCompanyId } = require("../services/companyContext");
const { ok } = require("../utils/apiResponse");

// Only SUPER_ADMIN may name a company: ?companyId on reads, body or query on writes.
function companyOf(req) {
  const query = (req.validated && req.validated.query) || req.query;
  const bodyCompanyId = req.body ? req.body.companyId : undefined;
  return requireCompanyId(req.user, bodyCompanyId ?? query.companyId);
}

function contextOf(req) {
  return {
    companyId: companyOf(req),
    userId: req.user.id,
    ip: req.ip,
    userAgent: (req.get("user-agent") || "").slice(0, 500),
  };
}

const idOf = (req) => req.validated.params.id;

module.exports = {
  // Includes the keys of the modules the company can use and, for a Manager or Employee, their
  // own Role access (null: never limited), so the app shows only what they can use.
  async getSetup(req, res) {
    const companyId = companyOf(req);
    const [setup, modules] = await Promise.all([
      companySetupService.getSetup(companyId), companyModuleService.enabledKeys(companyId),
    ]);
    return ok(res, { ...setup, modules, access: req.user.access ?? null });
  },
  async applyIndustry(req, res) {
    const result = await companySetupService.applyIndustry(contextOf(req), req.body);
    return ok(res, result, "Industry setup applied.");
  },
  async saveFeatures(req, res) {
    const setup = await companySetupService.saveFeatures(contextOf(req), req.body.features);
    return ok(res, setup, "Features saved.");
  },

  async listDesignations(req, res) {
    return ok(res, await designationService.list(companyOf(req)));
  },
  async createDesignation(req, res) {
    const dto = await designationService.create(contextOf(req), req.body);
    return ok(res, dto, "Designation added.", 201);
  },
  async updateDesignation(req, res) {
    const dto = await designationService.update(contextOf(req), idOf(req), req.body);
    return ok(res, dto, "Designation saved.");
  },
  async reorderDesignations(req, res) {
    const list = await designationService.reorder(contextOf(req), req.body.ids);
    return ok(res, list, "Order saved.");
  },
  async deleteDesignation(req, res) {
    await designationService.remove(contextOf(req), idOf(req));
    return ok(res, null, "Designation deleted.");
  },

  async listClientTypes(req, res) {
    return ok(res, await clientTypeService.list(companyOf(req)));
  },
  async createClientType(req, res) {
    const dto = await clientTypeService.createType(contextOf(req), req.body);
    return ok(res, dto, "Client type added.", 201);
  },
  async updateClientType(req, res) {
    const dto = await clientTypeService.updateType(contextOf(req), idOf(req), req.body);
    return ok(res, dto, "Client type saved.");
  },
  async deleteClientType(req, res) {
    await clientTypeService.removeType(contextOf(req), idOf(req));
    return ok(res, null, "Client type deleted.");
  },
  async createCategory(req, res) {
    const dto = await clientTypeService.createCategory(contextOf(req), idOf(req), req.body);
    return ok(res, dto, "Category added.", 201);
  },
  async updateCategory(req, res) {
    const dto = await clientTypeService.updateCategory(contextOf(req), idOf(req), req.body);
    return ok(res, dto, "Category saved.");
  },
  async deleteCategory(req, res) {
    await clientTypeService.removeCategory(contextOf(req), idOf(req));
    return ok(res, null, "Category deleted.");
  },

  companyOf,
  contextOf,
};
