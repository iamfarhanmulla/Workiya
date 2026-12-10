const db = require("../config/db");

// Keys of the clients that already exist with one of these names, for duplicate checks:
// "<type id>|<lower name>|<area id>".
async function existingKeys(companyId, names) {
  if (names.length === 0) {
    return new Set();
  }
  const { rows } = await db.query(
    `SELECT client_type_id, lower(name) AS name, area_id FROM accounts
     WHERE company_id = @companyId AND NOT is_deleted
       AND lower(name) = ANY(@names::text[])`,
    { companyId, names },
  );
  return new Set(rows.map((r) => `${r.client_type_id ?? ""}|${r.name}|${r.area_id ?? ""}`));
}

// One INSERT for a whole batch; rows are already checked. Returns the new ids.
async function insertMany(companyId, rows, userId, tx = db) {
  if (rows.length === 0) {
    return [];
  }
  const { rows: inserted } = await tx.query(
    `INSERT INTO accounts (company_id, name, phone_number, email, address, city, state,
       latitude, longitude, notes, extra_fields, client_type_id, category_id, area_id,
       created_by, updated_by)
     SELECT @companyId, r.name, r.phone_number, r.email, r.address, r.city, r.state,
       r.latitude, r.longitude, r.notes, r.extra_fields, r.client_type_id, r.category_id,
       r.area_id, @userId, @userId
     FROM jsonb_to_recordset(@rows::jsonb) AS r (
       name varchar(200), phone_number varchar(30), email varchar(255), address varchar(500),
       city varchar(100), state varchar(100), latitude numeric(10,7), longitude numeric(10,7),
       notes varchar(1000), extra_fields jsonb, client_type_id integer, category_id integer,
       area_id integer)
     RETURNING id`,
    { companyId, userId, rows: JSON.stringify(rows) },
  );
  return inserted.map((r) => r.id);
}

module.exports = { existingKeys, insertMany };
