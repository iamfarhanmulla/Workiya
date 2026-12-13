// What happens when WorKiya (the SUPER_ADMIN) adds a company: its industry setup and its
// first Company Admin, who gets an invite email to set a password. Every company has an admin.
const inviteRepository = require("../repositories/invite.repository");
const companySetupService = require("./companySetup.service");
const companyModuleService = require("./companyModule.service");
const inviteService = require("./invite.service");
const AppError = require("../utils/AppError");
const logger = require("../utils/logger");
const { ROLES } = require("../constants/roles");
const { ERROR_CODES } = require("../constants/errorCodes");
const { INDUSTRY_TEMPLATES } = require("../constants/industryTemplates");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const invalid = (message) => new AppError(400, ERROR_CODES.VALIDATION_FAILED, message);

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

// Checks the form before anything is saved. Returns the admin's cleaned details.
// body: { industry?, admin: { firstName, lastName?, email, phoneNumber? } }.
async function checkNewCompany(body) {
  if (body.industry && !INDUSTRY_TEMPLATES[body.industry]) throw invalid("Unknown industry.");
  const admin = body.admin || {};
  const details = {
    firstName: clean(admin.firstName),
    lastName: clean(admin.lastName),
    email: clean(admin.email).toLowerCase(),
    phoneNumber: clean(admin.phoneNumber),
  };
  if (!details.firstName) throw invalid("Enter the company admin's first name.");
  if (!EMAIL_PATTERN.test(details.email)) throw invalid("Enter the company admin's email.");
  const owner = await inviteRepository.findEmailOwner(details.email);
  if (owner) {
    throw new AppError(409, ERROR_CODES.CONFLICT, "Someone already uses the admin's email.");
  }
  return details;
}

// features: the plan's limits (Territory / Team levels off when the plan lacks them).
async function applyIndustry(actor, ctx, companyId, industry, features) {
  if (!industry) return null;
  try {
    await companySetupService.applyIndustry(
      { ...ctx, companyId, userId: actor.id },
      { industry, features },
    );
    return true;
  } catch (err) {
    logger.error({ err, companyId }, "New company: industry setup failed");
    return false;
  }
}

async function inviteAdmin(actor, ctx, companyId, admin) {
  try {
    const { id, emailSent } = await inviteService.invite(
      actor,
      { ...admin, role: ROLES.ADMIN, companyId },
      ctx,
    );
    return { added: true, id, emailSent };
  } catch (err) {
    logger.error({ err, companyId }, "New company: admin invite failed");
    return { added: false, problem: err instanceof AppError ? err.message : null };
  }
}

// The company starts with its plan's modules. Returns the feature limits for the industry
// setup; if this fails the company follows its plan anyway (no rows = the plan decides).
async function startModules(actor, ctx, companyId, plan) {
  try {
    return await companyModuleService.startFromPlan({ ...ctx, companyId, userId: actor.id }, plan);
  } catch (err) {
    logger.error({ err, companyId }, "New company: modules could not be saved");
    return {};
  }
}

// The company row exists: set it up. Nothing here undoes the company; what could not be done
// is reported so the SUPER_ADMIN can finish it by hand.
async function setUp(actor, ctx, companyId, { industry, admin, plan = "STARTUP" }) {
  const limits = await startModules(actor, ctx, companyId, plan);
  const industryApplied = await applyIndustry(actor, ctx, companyId, industry, limits);
  const invite = await inviteAdmin(actor, ctx, companyId, admin);
  return { industryApplied, invite };
}

// One message for the form.
function messageFor({ industryApplied, invite }, admin) {
  const parts = [industryApplied ? "Company created with the industry setup." : "Company created."];
  if (industryApplied === false) {
    parts.push("The industry setup could not be applied; "
      + "apply it in Settings → Industry & features.");
  }
  if (invite.added && invite.emailSent) {
    parts.push(`An invite to set a password was sent to ${admin.email}.`);
  } else if (invite.added) {
    parts.push("The admin was added, but the invite email could not be sent; "
      + "use Resend in the Users list.");
  } else {
    const why = invite.problem ? ` (${invite.problem})` : "";
    parts.push(`The company admin could not be added${why}; add them from the Users page.`);
  }
  return parts.join(" ");
}

module.exports = { checkNewCompany, setUp, messageFor };
