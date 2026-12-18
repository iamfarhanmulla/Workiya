// Writes of monthly plans. Every function runs in the caller's transaction (tx).

// The person's program for the month, created as DRAFT when missing, locked for the change.
// -> { row: { id, user_id, status, review_opened_at, month }, created }
async function ensureProgram(tx, {
  companyId, userId, planMonth, actorId,
}) {
  const inserted = await tx.query(`
    INSERT INTO tour_programs (company_id, user_id, plan_month, status, created_by, updated_by)
    VALUES (@companyId, @userId, @planMonth::date, 'DRAFT', @actorId, @actorId)
    ON CONFLICT (company_id, user_id, plan_month) WHERE NOT is_deleted DO NOTHING
    RETURNING id`, {
    companyId, userId, planMonth, actorId,
  });
  const { rows } = await tx.query(`
    SELECT id, user_id, status, review_opened_at, to_char(plan_month, 'YYYY-MM') AS month
    FROM tour_programs
    WHERE company_id = @companyId AND user_id = @userId AND plan_month = @planMonth::date
      AND NOT is_deleted
    FOR UPDATE`, { companyId, userId, planMonth });
  return { row: rows[0], created: inserted.rowCount > 0 };
}

// Columns a change may set. "NOW" stores the database time.
const UPDATABLE = Object.freeze({
  status: "status",
  submittedAt: "submitted_at",
  reviewOpenedAt: "review_opened_at",
  reviewedBy: "reviewed_by",
  reviewedAt: "reviewed_at",
  reviewNote: "review_note",
});

async function updateProgram(tx, companyId, id, fields, actorId) {
  const params = { companyId, id, actorId };
  const sets = Object.entries(fields)
    .filter(([key]) => UPDATABLE[key])
    .map(([key, value]) => {
      if (value === "NOW") return `${UPDATABLE[key]} = now()`;
      params[key] = value;
      return `${UPDATABLE[key]} = @${key}`;
    });
  await tx.query(`
    UPDATE tour_programs SET ${sets.join(", ")}, updated_at = now(), updated_by = @actorId
    WHERE company_id = @companyId AND id = @id AND NOT is_deleted`, params);
}

// Sets review_opened_at the first time a reviewer opens a sent plan.
async function markOpened(q, companyId, id) {
  await q.query(`
    UPDATE tour_programs SET review_opened_at = now()
    WHERE company_id = @companyId AND id = @id AND status = 'SUBMITTED'
      AND review_opened_at IS NULL AND NOT is_deleted`, { companyId, id });
}

async function insertDay(tx, {
  companyId, programId, date, dayTypeId, jointUserId, note, actorId,
}) {
  const { rows } = await tx.query(`
    INSERT INTO tour_program_days (company_id, tour_program_id, work_date, day_type_id,
      joint_user_id, note, created_by, updated_by)
    VALUES (@companyId, @programId, @date::date, @dayTypeId, @jointUserId, @note, @actorId,
      @actorId)
    RETURNING id`, {
    companyId, programId, date, dayTypeId, jointUserId, note, actorId,
  });
  return rows[0].id;
}

async function updateDay(tx, {
  companyId, dayId, dayTypeId, jointUserId, note, actorId,
}) {
  await tx.query(`
    UPDATE tour_program_days SET day_type_id = @dayTypeId, joint_user_id = @jointUserId,
      note = @note, updated_at = now(), updated_by = @actorId
    WHERE company_id = @companyId AND id = @dayId AND NOT is_deleted`, {
    companyId, dayId, dayTypeId, jointUserId, note, actorId,
  });
}

async function softDeleteLinks(tx, table, companyId, dayId, actorId) {
  await tx.query(`
    UPDATE ${table} SET is_deleted = true, updated_at = now(), updated_by = @actorId
    WHERE company_id = @companyId AND tour_program_day_id = @dayId AND NOT is_deleted`, {
    companyId, dayId, actorId,
  });
}

// Replaces the day's areas and clients as a whole (old rows soft-deleted).
async function replaceDayLinks(tx, {
  companyId, dayId, areaIds, accountIds, actorId,
}) {
  await softDeleteLinks(tx, "tour_program_day_areas", companyId, dayId, actorId);
  await softDeleteLinks(tx, "tour_program_day_clients", companyId, dayId, actorId);
  if (areaIds.length > 0) {
    await tx.query(`
      INSERT INTO tour_program_day_areas (company_id, tour_program_day_id, area_id, created_by,
        updated_by)
      SELECT @companyId, @dayId, x.id, @actorId, @actorId FROM unnest(@areaIds::int[]) AS x (id)`, {
      companyId, dayId, areaIds, actorId,
    });
  }
  if (accountIds.length > 0) {
    await tx.query(`
      INSERT INTO tour_program_day_clients (company_id, tour_program_day_id, account_id,
        sort_order, created_by, updated_by)
      SELECT @companyId, @dayId, x.id, x.n, @actorId, @actorId
      FROM unnest(@accountIds::int[]) WITH ORDINALITY AS x (id, n)`, {
      companyId, dayId, accountIds, actorId,
    });
  }
}

async function deleteDay(tx, { companyId, dayId, actorId }) {
  await softDeleteLinks(tx, "tour_program_day_areas", companyId, dayId, actorId);
  await softDeleteLinks(tx, "tour_program_day_clients", companyId, dayId, actorId);
  await tx.query(`
    UPDATE tour_program_days SET is_deleted = true, updated_at = now(), updated_by = @actorId
    WHERE company_id = @companyId AND id = @dayId AND NOT is_deleted`, {
    companyId, dayId, actorId,
  });
}

module.exports = {
  ensureProgram,
  updateProgram,
  markOpened,
  insertDay,
  updateDay,
  replaceDayLinks,
  deleteDay,
  UPDATABLE,
};
