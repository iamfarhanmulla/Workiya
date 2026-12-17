// Writes of day types and travel modes (Settings -> Daily reports & attendance). Each runs in
// the caller's transaction. Built-in day types (code set) are never deleted, only hidden.

async function insertDayType(tx, companyId, type, userId) {
  const { rows } = await tx.query(`
    INSERT INTO day_types (company_id, name, icon, counts_as, visits_expected,
      location_needed, shown_to_reps, sort_order, created_by, updated_by)
    VALUES (@companyId, @name, @icon, @countsAs, @visitsExpected, @locationNeeded,
      @shownToReps, @sortOrder, @userId, @userId)
    RETURNING id`, {
    companyId,
    name: type.name,
    icon: type.icon ?? null,
    countsAs: type.countsAs,
    visitsExpected: type.visitsExpected,
    locationNeeded: type.locationNeeded,
    shownToReps: type.shownToReps,
    sortOrder: type.sortOrder,
    userId,
  });
  return rows[0].id;
}

// A built-in keeps its code; its name, icon and switches may change.
async function updateDayType(tx, companyId, type, userId) {
  const { rowCount } = await tx.query(`
    UPDATE day_types SET name = @name, icon = @icon, counts_as = @countsAs,
      visits_expected = @visitsExpected, location_needed = @locationNeeded,
      shown_to_reps = @shownToReps, sort_order = @sortOrder,
      updated_at = now(), updated_by = @userId
    WHERE id = @id AND company_id = @companyId AND NOT is_deleted`, {
    id: type.id,
    companyId,
    name: type.name,
    icon: type.icon ?? null,
    countsAs: type.countsAs,
    visitsExpected: type.visitsExpected,
    locationNeeded: type.locationNeeded,
    shownToReps: type.shownToReps,
    sortOrder: type.sortOrder,
    userId,
  });
  return rowCount > 0;
}

// Soft-deletes the company's own day types that are not in keepIds.
async function deleteOtherDayTypes(tx, companyId, keepIds, userId) {
  await tx.query(`
    UPDATE day_types SET is_deleted = true, updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND NOT is_deleted AND code IS NULL
      AND NOT (id = ANY(@keepIds::int[]))`, { companyId, keepIds, userId });
}

async function insertTravelMode(tx, companyId, mode, userId) {
  const { rows } = await tx.query(`
    INSERT INTO travel_modes (company_id, name, sort_order, created_by, updated_by)
    VALUES (@companyId, @name, @sortOrder, @userId, @userId)
    RETURNING id`, {
    companyId, name: mode.name, sortOrder: mode.sortOrder, userId,
  });
  return rows[0].id;
}

async function updateTravelMode(tx, companyId, mode, userId) {
  const { rowCount } = await tx.query(`
    UPDATE travel_modes SET name = @name, sort_order = @sortOrder,
      updated_at = now(), updated_by = @userId
    WHERE id = @id AND company_id = @companyId AND NOT is_deleted`, {
    id: mode.id, companyId, name: mode.name, sortOrder: mode.sortOrder, userId,
  });
  return rowCount > 0;
}

async function deleteOtherTravelModes(tx, companyId, keepIds, userId) {
  await tx.query(`
    UPDATE travel_modes SET is_deleted = true, updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND NOT is_deleted AND NOT (id = ANY(@keepIds::int[]))`, {
    companyId, keepIds, userId,
  });
}

module.exports = {
  insertDayType,
  updateDayType,
  deleteOtherDayTypes,
  insertTravelMode,
  updateTravelMode,
  deleteOtherTravelModes,
};
