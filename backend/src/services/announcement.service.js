// Announcements from WorKiya: banners shown to chosen companies and roles between optional
// dates. The Super Admin writes them; everyone else sees theirs and can close them.
const announcementRepository = require("../repositories/announcement.repository");
const auditService = require("./audit.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { ROLES } = require("../constants/roles");

const ENTITY = "Announcement";
const notFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, "Announcement not found.");

// Empty lists mean "everyone".
function fieldsOf(body) {
  const list = (value) => (Array.isArray(value) && value.length > 0 ? value : null);
  return {
    title: body.title.trim(),
    body: body.body.trim(),
    level: body.level,
    companyIds: list(body.companyIds),
    roleCodes: list(body.roleCodes),
    startsAt: body.startsAt ?? null,
    endsAt: body.endsAt ?? null,
    isActive: body.isActive ?? true,
  };
}

function audit(ctx, eventType, entityId, oldValue, newValue) {
  return auditService.log({
    eventType,
    entityType: ENTITY,
    entityId,
    performedBy: ctx.userId,
    oldValue,
    newValue,
    ipAddress: ctx.ip,
    userAgent: ctx.userAgent,
  });
}

const list = () => announcementRepository.list();

async function create(ctx, body) {
  const fields = fieldsOf(body);
  const id = await announcementRepository.insert(fields, ctx.userId);
  await audit(ctx, AUDIT_EVENTS.ANNOUNCEMENT_CREATED, id, null, fields);
  return announcementRepository.findById(id);
}

async function update(ctx, id, body) {
  const before = await announcementRepository.findById(id);
  if (!before) throw notFound();
  const fields = fieldsOf(body);
  await announcementRepository.update(id, fields, ctx.userId);
  await audit(ctx, AUDIT_EVENTS.ANNOUNCEMENT_UPDATED, id, before, fields);
  return announcementRepository.findById(id);
}

async function remove(ctx, id) {
  const before = await announcementRepository.findById(id);
  if (!before || !(await announcementRepository.softDelete(id, ctx.userId))) throw notFound();
  await audit(ctx, AUDIT_EVENTS.ANNOUNCEMENT_DELETED, id, before, null);
}

// The Super Admin is never the audience (they write them).
async function currentFor(user) {
  if (!user || user.roleCode === ROLES.SUPER_ADMIN) return [];
  return announcementRepository.currentFor(user);
}

const dismiss = (user, id) => announcementRepository.dismiss(id, user.id);

module.exports = {
  list, create, update, remove, currentFor, dismiss,
};
