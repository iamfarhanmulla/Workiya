const db = require("../config/db");
const workDayRepository = require("../repositories/workDay.repository");
const audit = require("./audit.service");
const { viewOf } = require("./dayContext");
const { toWorkDayDto } = require("./dto/workDay.dto");
const { wrongStatus } = require("./dayErrors");

// Shared steps of every change to a work day: lock and re-check, audit, reload.

// Runs work(tx) on the locked row when its status is still the one the checks saw, so two
// changes at once cannot both pass.
async function lockedUpdate(ctx, row, work) {
  return db.withTransaction(async (tx) => {
    const locked = await workDayRepository.lockForUpdate(tx, ctx.companyId, row.id);
    if (!locked || locked.status !== row.status) {
      throw wrongStatus("This day changed meanwhile. Reload it and try again.");
    }
    await work(tx);
  });
}

// context: { user, ip, userAgent }.
function auditDay(context, eventType, {
  ctx, id, before, after,
}) {
  return audit.log({
    eventType,
    entityType: "WorkDay",
    entityId: id,
    companyId: ctx.companyId,
    performedBy: context.user.id,
    oldValue: before,
    newValue: after,
    ipAddress: context.ip,
    userAgent: context.userAgent,
  });
}

async function reload(ctx, user, id, mayReview = false) {
  return toWorkDayDto(
    await workDayRepository.findById(ctx.companyId, id, ctx.stats),
    viewOf(ctx, user, mayReview),
  );
}

module.exports = { lockedUpdate, auditDay, reload };
