// SELECT text for the legacy admin screens (users, employees, managers), kept apart from
// adminUser.repository so that file stays small. Built only from code-defined text.

// The legacy admin screens (users, employees, managers) read PascalCase keys, so every column
// is aliased back to the name the frontend used before the move to PostgreSQL.
const KINDS = Object.freeze({ USER: "user", EMPLOYEE: "employee", MANAGER: "manager" });

// Bound to every list / detail query; only the employee query references it.
const SELECT_PARAMS = Object.freeze({ completedStatus: "Completed" });

const PERSON_COLUMNS = `
  u.first_name AS "FirstName", u.middle_name AS "MiddleName", u.last_name AS "LastName",
  u.display_name AS "DisplayName", u.email AS "Email", u.phone_number AS "PhoneNumber",
  u.profile_photo_url AS "ProfilePhotoUrl"`;
const COMPANY_COLUMNS = 'u.company_id AS "CompanyId", c.name AS "CompanyName"';
const ROLE_COLUMNS = 'u.role_id AS "RoleId", r.name AS "RoleName"';
const MANAGER_COLUMNS = `u.manager_id AS "ManagerId",
  concat(m.first_name, ' ', m.last_name) AS "ManagerName"`;
const STATE_COLUMNS = `u.status AS "Status", u.is_active AS "IsActive",
  u.created_at AS "CreatedAtUtc", u.updated_at AS "UpdatedAtUtc"`;

const BASE_FROM = `
  FROM users u
  LEFT JOIN companies c ON c.id = u.company_id
  LEFT JOIN roles r ON r.id = u.role_id`;
const MANAGER_JOIN = "LEFT JOIN users m ON m.id = u.manager_id";

// Place in the organisation: designation (title and level), branch / HQ and covered areas.
const ORG_COLUMNS = `u.designation_id AS "DesignationId", dsg.name AS "DesignationName",
  dsg.level AS "DesignationLevel", u.branch_id AS "BranchId", br.name AS "BranchName",
  COALESCE((SELECT json_agg(json_build_object('id', ar.id, 'name', ar.name)
              ORDER BY ar.name)
            FROM area_assignments aa
            JOIN areas ar ON ar.company_id = aa.company_id AND ar.id = aa.area_id
              AND NOT ar.is_deleted
            WHERE aa.user_id = u.id AND NOT aa.is_deleted), '[]'::json) AS "Areas"`;
const ORG_JOIN = `LEFT JOIN designations dsg ON dsg.company_id = u.company_id
    AND dsg.id = u.designation_id
  LEFT JOIN branches br ON br.company_id = u.company_id AND br.id = u.branch_id`;

// Invite state: null once accepted (or never invited), "NotSent" before any link was emailed
// (an import or "send later"), "Invited" while the newest link works, "Expired" after it
// lapses. MustChangePassword: still on a temporary password an admin gave out.
const INVITE_COLUMNS = `u.invited_at AS "InvitedAt", inv.expires_at AS "InviteExpiresAt",
  CASE
    WHEN u.invited_at IS NULL OR u.invite_accepted_at IS NOT NULL THEN NULL
    WHEN inv.links = 0 THEN 'NotSent'
    WHEN inv.expires_at > now() THEN 'Invited'
    ELSE 'Expired'
  END AS "InviteStatus",
  u.must_change_password AS "MustChangePassword"`;
const INVITE_JOIN = `LEFT JOIN LATERAL (
    SELECT count(*) AS links,
      max(p.expires_at) FILTER (WHERE p.used_at IS NULL AND NOT p.is_deleted) AS expires_at
    FROM password_reset_codes p
    WHERE p.user_id = u.id AND p.purpose = 'INVITE'
  ) inv ON true`;

// Task counts come from activities (the old Tasks rows were copied there).
const SELECTS = Object.freeze({
  [KINDS.USER]: `SELECT u.id AS "Id", ${COMPANY_COLUMNS}, ${ROLE_COLUMNS}, ${MANAGER_COLUMNS},
    u.username AS "Username", u.email AS "Email", u.first_name AS "FirstName",
    u.middle_name AS "MiddleName", u.last_name AS "LastName",
    u.display_name AS "DisplayName", u.phone_number AS "PhoneNumber",
    u.profile_photo_url AS "ProfilePhotoUrl", u.status AS "Status", u.is_active AS "IsActive",
    u.is_deleted AS "IsDeleted", u.created_at AS "CreatedAtUtc", u.updated_at AS "UpdatedAtUtc",
    r.code AS "RoleCode", u.last_login_at AS "LastLoginAt",
    ${INVITE_COLUMNS}
    ${BASE_FROM} ${MANAGER_JOIN} ${INVITE_JOIN}`,
  [KINDS.EMPLOYEE]: `SELECT u.id AS "Id", ${PERSON_COLUMNS}, ${COMPANY_COLUMNS},
    ${ROLE_COLUMNS}, ${MANAGER_COLUMNS}, ${STATE_COLUMNS}, ${ORG_COLUMNS},
    (SELECT count(*) FROM activities a
      WHERE a.assigned_to = u.id AND NOT a.is_deleted) AS "TaskCount",
    (SELECT count(*) FROM activities a
      WHERE a.assigned_to = u.id AND a.status = @completedStatus AND NOT a.is_deleted)
      AS "TaskDone",
    ${INVITE_COLUMNS}
    ${BASE_FROM} ${MANAGER_JOIN} ${ORG_JOIN} ${INVITE_JOIN}`,
  [KINDS.MANAGER]: `SELECT u.id AS "Id", ${PERSON_COLUMNS}, ${COMPANY_COLUMNS},
    ${ROLE_COLUMNS}, ${MANAGER_COLUMNS}, ${STATE_COLUMNS}, ${ORG_COLUMNS},
    (SELECT count(*) FROM users e
      WHERE e.manager_id = u.id AND NOT e.is_deleted) AS "EmployeeCount",
    (SELECT count(*) FROM activities a
      WHERE a.assigned_by = u.id AND NOT a.is_deleted) AS "TaskCount",
    ${INVITE_COLUMNS}
    ${BASE_FROM} ${MANAGER_JOIN} ${ORG_JOIN} ${INVITE_JOIN}`,
});

module.exports = { KINDS, SELECT_PARAMS, SELECTS };
