// Deletes the demo people's monthly plans (tour programs) and everything pointing at demo
// rows, inside the caller's transaction, before the visits, areas, clients and people go:
// visit links to their days (cleared; the demo visits themselves go with the visits), change
// requests, comments, events, day areas and clients, the days and the plans. Pointers at a
// demo person on real plans (reviewer, decider, joint working, event author) are cleared,
// never deleted. The plan rules the seeder wrote (created and last changed by a demo person)
// go too. params: { companyId, users: [ids], clients: [ids] }.

const DEMO_AREAS = `SELECT id FROM areas
  WHERE company_id = @companyId AND created_by = ANY(@users::int[])`;

async function ids(tx, sql, params) {
  const { rows } = await tx.query(sql, params);
  return rows.map((row) => row.id);
}

async function deleteChildren(tx, params) {
  await tx.query(`
    UPDATE activities SET tour_program_day_id = NULL, updated_at = now()
    WHERE company_id = @companyId AND tour_program_day_id = ANY(@days::int[])`, params);
  await tx.query(`
    DELETE FROM tour_program_change_requests
    WHERE company_id = @companyId AND tour_program_id = ANY(@programs::int[])`, params);
  await tx.query(`
    DELETE FROM tour_program_comments
    WHERE company_id = @companyId
      AND (tour_program_id = ANY(@programs::int[]) OR created_by = ANY(@users::int[]))`, params);
  await tx.query(`
    DELETE FROM tour_program_events
    WHERE company_id = @companyId
      AND (tour_program_id = ANY(@programs::int[]) OR user_id = ANY(@users::int[]))`, params);
  await tx.query(`
    DELETE FROM tour_program_day_areas
    WHERE company_id = @companyId
      AND (tour_program_day_id = ANY(@days::int[]) OR area_id IN (${DEMO_AREAS}))`, params);
  await tx.query(
    `
    DELETE FROM tour_program_day_clients
    WHERE company_id = @companyId
      AND (tour_program_day_id = ANY(@days::int[]) OR account_id = ANY(@clients::int[]))`,
    params,
  );
}

// Real rows that point at a demo person: the pointer is cleared.
async function clearPointers(tx, params) {
  await tx.query(`
    UPDATE tour_program_change_requests SET
      decided_by = CASE WHEN decided_by = ANY(@users::int[]) THEN NULL ELSE decided_by END,
      joint_user_id = CASE WHEN joint_user_id = ANY(@users::int[]) THEN NULL
        ELSE joint_user_id END,
      updated_at = now()
    WHERE company_id = @companyId
      AND (decided_by = ANY(@users::int[]) OR joint_user_id = ANY(@users::int[]))`, params);
  await tx.query(`
    UPDATE tour_program_events SET created_by = NULL
    WHERE company_id = @companyId AND created_by = ANY(@users::int[])`, params);
  await tx.query(`
    UPDATE tour_program_days SET joint_user_id = NULL, updated_at = now()
    WHERE company_id = @companyId AND joint_user_id = ANY(@users::int[])
      AND NOT (id = ANY(@days::int[]))`, params);
  await tx.query(`
    UPDATE tour_programs SET reviewed_by = NULL, updated_at = now()
    WHERE reviewed_by = ANY(@users::int[]) AND NOT (id = ANY(@programs::int[]))`, params);
}

// Returns the number of plans deleted.
async function removeTourPrograms(tx, params) {
  const programs = await ids(tx, `
    SELECT id FROM tour_programs
    WHERE company_id = @companyId AND user_id = ANY(@users::int[])`, params);
  const days = await ids(tx, `
    SELECT id FROM tour_program_days
    WHERE company_id = @companyId AND tour_program_id = ANY(@programs::int[])`, {
    ...params, programs,
  });
  const all = { ...params, programs, days };
  await deleteChildren(tx, all);
  await clearPointers(tx, all);
  await tx.query("DELETE FROM tour_program_days WHERE id = ANY(@days::int[])", { days });
  const removed = await tx.query("DELETE FROM tour_programs WHERE id = ANY(@programs::int[])", {
    programs,
  });
  await tx.query(`
    DELETE FROM tour_program_rules
    WHERE company_id = @companyId AND created_by = ANY(@users::int[])
      AND updated_by = ANY(@users::int[])`, params);
  return removed.rowCount;
}

module.exports = { removeTourPrograms };
