const territoryService = require("../services/territory.service");
const { companyOf, contextOf } = require("./setup.controller");
const { ok } = require("../utils/apiResponse");

const idOf = (req) => req.validated.params.id;

module.exports = {
  async summary(req, res) {
    return ok(res, await territoryService.summary(companyOf(req)));
  },
  async listBranches(req, res) {
    return ok(res, await territoryService.listBranches(companyOf(req)));
  },
  async createBranch(req, res) {
    const dto = await territoryService.createBranch(contextOf(req), req.body);
    return ok(res, dto, "Saved.", 201);
  },
  async updateBranch(req, res) {
    const dto = await territoryService.updateBranch(contextOf(req), idOf(req), req.body);
    return ok(res, dto, "Saved.");
  },
  async deleteBranch(req, res) {
    await territoryService.removeBranch(contextOf(req), idOf(req));
    return ok(res, null, "Deleted.");
  },
  async listAreas(req, res) {
    const { branchId } = req.validated.query;
    return ok(res, await territoryService.listAreas(companyOf(req), { branchId }));
  },
  async createArea(req, res) {
    const result = await territoryService.createArea(contextOf(req), req.body);
    return ok(res, result, "Area saved.", 201);
  },
  async updateArea(req, res) {
    const result = await territoryService.updateArea(contextOf(req), idOf(req), req.body);
    return ok(res, result, "Area saved.");
  },
  async deleteArea(req, res) {
    await territoryService.removeArea(contextOf(req), idOf(req));
    return ok(res, null, "Area deleted.");
  },
};
