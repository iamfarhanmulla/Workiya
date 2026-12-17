const companies = require("../repositories/company.repository");
const newCompany = require("../services/newCompany.service");
const companyModuleService = require("../services/companyModule.service");
const AppError = require("../utils/AppError");
const { isUniqueViolation } = require("../config/dbErrors");
const logger = require("../utils/logger");
const changeAudit = require("../services/changeAudit");
const { attentionOf, statusOf } = require("../services/companyHealth");
const { PLATFORM_CODE, isPlatformCode } = require("../constants/platform");
const { ERROR_CODES } = require("../constants/errorCodes");

const NOT_FOUND = { success: false, message: "Company not found." };
const DB_ERROR = { success: false, message: "Database error." };
const DUPLICATE_KEY = { success: false, message: "A company with this key already exists." };
// The key is the company code people sign in with; the platform code is the Super Admin's.
const RESERVED_KEY = {
  success: false,
  message: `${PLATFORM_CODE} is reserved for WorKiya. Choose another company code.`,
  errorCode: ERROR_CODES.VALIDATION_FAILED,
};

function deriveKey(key, name) {
  return (key || name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// GET /api/v1/companies: every company with its switched-on modules, what needs attention
// and its status (see companyHealth).
async function getAll(req, res) {
  try {
    const [rows, modules] = await Promise.all([
      companies.list(), companyModuleService.enabledByCompany(),
    ]);
    const now = new Date();
    const data = rows.map((row) => ({
      ...row,
      Modules: modules.get(row.Id) ?? [],
      Attention: attentionOf(row, now),
      Health: statusOf(row),
    }));
    return res.json({ success: true, data });
  } catch (err) {
    logger.error({ err }, "companies getAll error");
    return res.status(500).json(DB_ERROR);
  }
}

// GET /api/v1/companies/:id
async function getById(req, res) {
  try {
    const row = await companies.findById(req.params.id);
    if (!row) return res.status(404).json(NOT_FOUND);
    return res.json({ success: true, data: row });
  } catch (err) {
    logger.error({ err }, "companies getById error");
    return res.status(500).json(DB_ERROR);
  }
}

const planCodeOf = (plan) => (typeof plan === "string" && plan.trim()
  ? plan.trim().toUpperCase() : "STARTUP");

const contextOf = (req, companyId) => ({
  companyId: Number(companyId),
  userId: req.user.id,
  ip: req.ip,
  userAgent: (req.get("user-agent") || "").slice(0, 500),
});

function insertFields(body, key, actor) {
  return {
    name: body.name,
    key,
    logoUrl: body.logoUrl || null,
    contactEmail: body.contactEmail || null,
    contactPhone: body.contactPhone || null,
    address: body.address || null,
    city: body.city || null,
    country: body.country || null,
    plan: planCodeOf(body.plan),
    actorId: actor.id,
  };
}

// POST /api/v1/companies
// body: company fields, industry (optional ready-made setup) and admin: { firstName,
// lastName?, email, phoneNumber? }, the Company Admin who is invited by email.
async function create(req, res) {
  const { name, key } = req.body;
  if (!name) return res.status(400).json({ success: false, message: "Company name is required." });
  const derivedKey = deriveKey(key, name);
  if (isPlatformCode(derivedKey)) return res.status(400).json(RESERVED_KEY);
  const ctx = { ip: req.ip, userAgent: (req.get("user-agent") || "").slice(0, 500) };

  try {
    const admin = await newCompany.checkNewCompany(req.body);
    const plan = await companyModuleService.findPlan(planCodeOf(req.body.plan));
    if (await companies.keyInUse(derivedKey)) {
      return res.status(409).json(DUPLICATE_KEY);
    }
    const id = await companies.insert(insertFields(req.body, derivedKey, req.user));
    await changeAudit.company(req, "created", id, null, { industry: req.body.industry || null });
    const result = await newCompany.setUp(req.user, ctx, id, {
      industry: req.body.industry, admin, plan: plan.code,
    });
    return res.status(201).json({
      success: true, message: newCompany.messageFor(result, admin), id, adminInvite: result.invite,
    });
  } catch (err) {
    if (err instanceof AppError) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    // The key is unique across all rows, deleted ones included, and across concurrent creates.
    if (isUniqueViolation(err)) return res.status(409).json(DUPLICATE_KEY);
    logger.error({ err }, "companies create error");
    return res.status(500).json(DB_ERROR);
  }
}

function updateFields(body, actor) {
  return {
    name: body.name ?? null,
    key: body.key ?? null,
    logoUrl: body.logoUrl ?? null,
    contactEmail: body.contactEmail ?? null,
    contactPhone: body.contactPhone ?? null,
    address: body.address ?? null,
    city: body.city ?? null,
    country: body.country ?? null,
    isActive: body.isActive,
    actorId: actor.id,
  };
}

// PUT /api/v1/companies/:id
// A new plan moves the company to it: its modules become the plan's (see companyModule).
async function update(req, res) {
  if (isPlatformCode(req.body.key)) return res.status(400).json(RESERVED_KEY);
  try {
    const current = await companies.findById(req.params.id);
    if (!current) return res.status(404).json(NOT_FOUND);
    const newPlan = req.body.plan ? planCodeOf(req.body.plan) : null;
    if (newPlan && newPlan !== current.Plan) await companyModuleService.findPlan(newPlan);
    const before = await changeAudit.companyBefore(req.params.id);
    await companies.update(req.params.id, updateFields(req.body, req.user));
    if (newPlan && newPlan !== current.Plan) {
      await companyModuleService.changePlan(contextOf(req, req.params.id), newPlan);
    }
    await changeAudit.company(req, "updated", req.params.id, before);
    return res.json({ success: true, message: "Company updated." });
  } catch (err) {
    if (err instanceof AppError) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    // Company codes are unique in any case (ux_companies_key / ux_companies_key_lower).
    if (isUniqueViolation(err)) return res.status(409).json(DUPLICATE_KEY);
    logger.error({ err }, "companies update error");
    return res.status(500).json(DB_ERROR);
  }
}

// PATCH /api/v1/companies/:id/status
async function toggleStatus(req, res) {
  const { isActive } = req.body;
  if (isActive === undefined) {
    return res.status(400).json({ success: false, message: "isActive is required." });
  }
  try {
    const before = await changeAudit.companyBefore(req.params.id);
    await companies.setActive(req.params.id, Boolean(isActive), req.user.id);
    await changeAudit.company(req, "status", req.params.id, before);
    return res.json({
      success: true,
      message: isActive ? "Company activated." : "Company deactivated.",
    });
  } catch (err) {
    logger.error({ err }, "companies toggleStatus error");
    return res.status(500).json(DB_ERROR);
  }
}

// DELETE /api/v1/companies/:id  (soft delete)
async function remove(req, res) {
  try {
    const before = await changeAudit.companyBefore(req.params.id);
    await companies.softDelete(req.params.id, req.user.id);
    await changeAudit.company(req, "deleted", req.params.id, before);
    return res.json({ success: true, message: "Company deleted." });
  } catch (err) {
    logger.error({ err }, "companies remove error");
    return res.status(500).json(DB_ERROR);
  }
}

module.exports = {
  getAll, getById, create, update, toggleStatus, remove,
};
