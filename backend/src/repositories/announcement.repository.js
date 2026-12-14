const db = require("../config/db");

const COLUMNS = `a.id, a.title, a.body, a.level, a.company_ids AS "companyIds",
  a.role_codes AS "roleCodes", a.starts_at AS "startsAt", a.ends_at AS "endsAt",
  a.is_active AS "isActive", a.created_at AS "createdAt"`;

// Every announcement, newest first, with how many people closed it.
async function list() {
  const { rows } = await db.query(`
    SELECT ${COLUMNS},
      (SELECT count(*)::int FROM announcement_dismissals d WHERE d.announcement_id = a.id)
        AS "dismissals"
    FROM announcements a
    WHERE NOT a.is_deleted
    ORDER BY a.created_at DESC`, {});
  return rows;
}

async function findById(id) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM announcements a WHERE a.id = @id AND NOT a.is_deleted`,
    { id },
  );
  return rows[0] || null;
}

const FIELDS = `@title, @body, @level, @companyIds::int[], @roleCodes::varchar(20)[],
  @startsAt::timestamptz, @endsAt::timestamptz, @isActive`;

// fields: { title, body, level, companyIds, roleCodes, startsAt, endsAt, isActive }.
async function insert(fields, userId) {
  const { rows } = await db.query(`
    INSERT INTO announcements (title, body, level, company_ids, role_codes, starts_at, ends_at,
      is_active, created_by, updated_by)
    VALUES (${FIELDS}, @userId, @userId)
    RETURNING id`, { ...fields, userId });
  return rows[0].id;
}

async function update(id, fields, userId) {
  const { rowCount } = await db.query(`
    UPDATE announcements SET (title, body, level, company_ids, role_codes, starts_at, ends_at,
      is_active) = (${FIELDS}), updated_at = now(), updated_by = @userId
    WHERE id = @id AND NOT is_deleted`, { ...fields, id, userId });
  return rowCount > 0;
}

async function softDelete(id, userId) {
  const { rowCount } = await db.query(`
    UPDATE announcements SET is_deleted = true, updated_at = now(), updated_by = @userId
    WHERE id = @id AND NOT is_deleted`, { id, userId });
  return rowCount > 0;
}

// What one person should see now: live, meant for their company and role, not closed by them.
async function currentFor(user) {
  const { rows } = await db.query(
    `
    SELECT a.id, a.title, a.body, a.level
    FROM announcements a
    WHERE a.is_active AND NOT a.is_deleted
      AND (a.starts_at IS NULL OR a.starts_at <= now())
      AND (a.ends_at IS NULL OR a.ends_at > now())
      AND (a.company_ids IS NULL OR @companyId::int = ANY(a.company_ids))
      AND (a.role_codes IS NULL OR @roleCode::varchar = ANY(a.role_codes))
      AND NOT EXISTS (SELECT 1 FROM announcement_dismissals d
        WHERE d.announcement_id = a.id AND d.user_id = @userId)
    ORDER BY CASE a.level WHEN 'IMPORTANT' THEN 0 WHEN 'WARNING' THEN 1 ELSE 2 END,
      a.created_at DESC`,
    { companyId: user.companyId ?? null, roleCode: user.roleCode, userId: user.id },
  );
  return rows;
}

async function dismiss(announcementId, userId) {
  await db.query(`
    INSERT INTO announcement_dismissals (announcement_id, user_id)
    SELECT @announcementId, @userId WHERE EXISTS (SELECT 1 FROM announcements
      WHERE id = @announcementId AND NOT is_deleted)
    ON CONFLICT DO NOTHING`, { announcementId, userId });
}

module.exports = {
  list, findById, insert, update, softDelete, currentFor, dismiss,
};
