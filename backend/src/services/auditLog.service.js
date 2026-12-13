// Reading the audit log (the Super Admin's Audit log screen). Writing stays in audit.service;
// the table itself is append-only, so nothing here can change an entry.
const auditLogRepository = require("../repositories/auditLog.repository");
const auditService = require("./audit.service");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { AUDIT_CATEGORIES, categoryOf, eventsOf } = require("../constants/auditCategories");

const PAGE_SIZE = 15;
const EXPORT_LIMIT = 10000;

// "50%_off" must match those characters, not act as wildcards.
const likePattern = (text) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

// query: { companyId?, category?, eventType?, from?, to?, search? } (already validated).
function filtersOf(query) {
  const search = query.search?.trim() || null;
  let eventTypes = null;
  if (query.eventType) eventTypes = [query.eventType];
  else if (query.category) eventTypes = eventsOf(query.category);
  return {
    companyId: query.companyId ?? null,
    eventTypes,
    from: query.from ?? null,
    to: query.to ?? null,
    search,
    like: search ? likePattern(search) : null,
  };
}

// Who did it. Without a person: a sign-in attempt by someone not signed in, or the system
// (nightly jobs).
function actorOf(row) {
  if (row.actorId !== null && row.actorId !== undefined) {
    return { id: row.actorId, name: row.actorName ?? `User ${row.actorId}`, role: row.actorRole };
  }
  const name = row.eventType.startsWith("AUTH_") ? "Not signed in" : "System";
  return { id: null, name, role: null };
}

function toDto(row) {
  return {
    id: Number(row.id),
    performedAt: row.performedAt,
    eventType: row.eventType,
    category: categoryOf(row.eventType),
    entityType: row.entityType,
    entityId: row.entityId,
    targetName: row.targetName ?? null,
    company: row.companyId ? { id: row.companyId, name: row.companyName } : null,
    actor: actorOf(row),
    oldValue: row.oldValue ?? null,
    newValue: row.newValue ?? null,
    ipAddress: row.ipAddress ?? null,
    userAgent: row.userAgent ?? null,
  };
}

async function list(query) {
  const page = query.page ?? 1;
  const rows = await auditLogRepository.search(filtersOf(query), {
    limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE,
  });
  return {
    items: rows.map(toDto),
    total: rows[0]?.total ?? 0,
    page,
    pageSize: PAGE_SIZE,
  };
}

// The event filter: each category with its event types.
function eventChoices() {
  return AUDIT_CATEGORIES.map((c) => ({ ...c, events: eventsOf(c.key) }));
}

// A spreadsheet cell: quoted, and text that a spreadsheet would run as a formula
// (= + - @, tab, carriage return) is prefixed with ' so it stays text.
function cell(value) {
  if (value === null || value === undefined) return "";
  let text = typeof value === "string" ? value : JSON.stringify(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const CSV_HEADER = ["When (UTC)", "Who", "Role", "Company", "Event", "Record", "Record id",
  "Before", "After", "IP address"];

function csvLine(item) {
  return [
    new Date(item.performedAt).toISOString(), item.actor.name, item.actor.role,
    item.company?.name, item.eventType, item.entityType, item.entityId,
    item.oldValue, item.newValue, item.ipAddress,
  ].map(cell).join(",");
}

// Up to 10,000 matching entries as CSV (with a BOM so Excel reads UTF-8). The export itself
// is logged. ctx: { userId, ip, userAgent }.
async function exportCsv(ctx, query) {
  const filters = filtersOf(query);
  const rows = await auditLogRepository.search(filters, { limit: EXPORT_LIMIT, offset: 0 });
  const items = rows.map(toDto);
  await auditService.log({
    eventType: AUDIT_EVENTS.AUDIT_LOG_EXPORTED,
    entityType: "AuditLog",
    companyId: filters.companyId,
    performedBy: ctx.userId,
    newValue: { rows: items.length, filters: { ...query } },
    ipAddress: ctx.ip,
    userAgent: ctx.userAgent,
  });
  const csv = [CSV_HEADER.map(cell).join(","), ...items.map(csvLine)].join("\r\n");
  return { csv: `\uFEFF${csv}\r\n`, rows: items.length };
}

module.exports = {
  list, eventChoices, exportCsv, filtersOf, toDto, PAGE_SIZE, EXPORT_LIMIT,
};
