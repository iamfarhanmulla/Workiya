-- Migration: 20261217100000_WI-TBD_login_company_code
-- Purpose : Sign in with a company code. People sign in with three fields: the company code
--           (companies.key, any case), their username or email, and their password.
--           * The Super Admin belongs to no company: users.company_id may be NULL, and every
--             SUPER_ADMIN user moves to company_id NULL. They sign in with the reserved
--             platform code WORKIYA-ADMIN, which no company may use
--             (ck_companies_key_not_platform).
--           * Company codes are unique in any case (ux_companies_key_lower).
--           * Usernames are unique per company in any case (ux_users_company_username_ci
--             replaces ux_users_company_username); emails stay unique per company
--             (ux_users_company_email, citext). Company-less (Super Admin) usernames and emails
--             are unique among themselves (ux_users_platform_username / _email).
-- Rule    : company_id is NULL exactly for SUPER_ADMIN users. A CHECK cannot see the role
--           (users.role_id -> roles.code) and a trigger was not wanted for it, so the
--           application enforces the rule: services/accountCompany.js on the Users screen;
--           employees, managers, invites and imports always need a company.
-- Requires: 20261216100000_WI-TBD_announcements.sql
-- Apply   : cd backend && node scripts/run-pg-migration.js up --yes
-- Revert  : cd backend && node scripts/run-pg-migration.js down <this file> --yes
-- Safety  : every step that could clash with existing data checks first and stops the whole
--           migration (one transaction) with a message naming the problem; nothing is
--           changed silently.
-- Data    : SUPER_ADMIN users: company_id -> NULL (DOWN puts them in the lowest company id).

-- ==== UP ====

-- 1. Company codes: unique in any case, never the platform code.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM companies GROUP BY lower(key) HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Two companies have the same key in different case (%). Rename one first.',
      (SELECT string_agg(k, ', ') FROM (SELECT lower(key) AS k FROM companies
        GROUP BY lower(key) HAVING count(*) > 1) d);
  END IF;
  IF EXISTS (SELECT 1 FROM companies WHERE lower(key) = 'workiya-admin') THEN
    RAISE EXCEPTION 'A company uses the reserved code WORKIYA-ADMIN. Rename its key first.';
  END IF;
END $$;

CREATE UNIQUE INDEX ux_companies_key_lower ON companies (lower(key));
ALTER TABLE companies
  ADD CONSTRAINT ck_companies_key_not_platform CHECK (lower(key) <> 'workiya-admin');

-- 2. Super Admins leave their company. Rows that point at a user through
--    (company_id, user_id) REFERENCES users (company_id, id) (20261027100200,
--    20261210100000) would block the move, so stop with a clear message if any exist.
ALTER TABLE users ALTER COLUMN company_id DROP NOT NULL;

DO $$
DECLARE
  blocking text;
BEGIN
  WITH super_admins AS (
    SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
    WHERE r.code = 'SUPER_ADMIN' AND u.company_id IS NOT NULL
  ), refs AS (
    SELECT 'account_assignments' AS ref, count(*) AS n FROM account_assignments
      WHERE user_id IN (SELECT id FROM super_admins)
    UNION ALL
    SELECT 'activities.assigned_to', count(*) FROM activities
      WHERE assigned_to IN (SELECT id FROM super_admins)
    UNION ALL
    SELECT 'submissions.submitted_by', count(*) FROM submissions
      WHERE submitted_by IN (SELECT id FROM super_admins)
    UNION ALL
    SELECT 'area_assignments', count(*) FROM area_assignments
      WHERE user_id IN (SELECT id FROM super_admins)
  )
  SELECT string_agg(format('%s (%s rows)', ref, n), ', ') INTO blocking FROM refs WHERE n > 0;
  IF blocking IS NOT NULL THEN
    RAISE EXCEPTION 'Super Admin users own company work (%), so they cannot leave their company. Reassign or remove those rows first.',
      blocking;
  END IF;
END $$;

UPDATE users u
SET company_id = NULL, updated_at = now()
FROM roles r
WHERE r.id = u.role_id AND r.code = 'SUPER_ADMIN' AND u.company_id IS NOT NULL;

-- 3. Usernames unique per company in any case; company-less usernames and emails unique too.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE NOT is_deleted AND company_id IS NOT NULL
             GROUP BY company_id, lower(username) HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Some companies have usernames that differ only in case (%). Rename them first.',
      (SELECT string_agg(format('company %s: %s', company_id, name), ', ')
       FROM (SELECT company_id, lower(username) AS name FROM users
             WHERE NOT is_deleted AND company_id IS NOT NULL
             GROUP BY company_id, lower(username) HAVING count(*) > 1) d);
  END IF;
  IF EXISTS (SELECT 1 FROM users WHERE NOT is_deleted AND company_id IS NULL
             GROUP BY lower(username) HAVING count(*) > 1)
     OR EXISTS (SELECT 1 FROM users WHERE NOT is_deleted AND company_id IS NULL
                AND email IS NOT NULL GROUP BY email HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Two Super Admins share a username or email. Change one first.';
  END IF;
END $$;

DROP INDEX ux_users_company_username;
CREATE UNIQUE INDEX ux_users_company_username_ci
  ON users (company_id, lower(username)) WHERE NOT is_deleted;
CREATE UNIQUE INDEX ux_users_platform_username
  ON users (lower(username)) WHERE company_id IS NULL AND NOT is_deleted;
CREATE UNIQUE INDEX ux_users_platform_email
  ON users (email) WHERE company_id IS NULL AND email IS NOT NULL AND NOT is_deleted;

-- ==== DOWN ====

-- Super Admins go back to the lowest company id, as before. A username or email that clashes
-- there stops the revert (unique index) instead of being changed.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE company_id IS NULL)
     AND NOT EXISTS (SELECT 1 FROM companies) THEN
    RAISE EXCEPTION 'There is no company to put the Super Admins back in.';
  END IF;
END $$;

DROP INDEX IF EXISTS ux_users_platform_email;
DROP INDEX IF EXISTS ux_users_platform_username;

UPDATE users
SET company_id = (SELECT min(id) FROM companies), updated_at = now()
WHERE company_id IS NULL;

DROP INDEX IF EXISTS ux_users_company_username_ci;
CREATE UNIQUE INDEX ux_users_company_username
  ON users (company_id, username) WHERE NOT is_deleted;
ALTER TABLE users ALTER COLUMN company_id SET NOT NULL;

ALTER TABLE companies DROP CONSTRAINT IF EXISTS ck_companies_key_not_platform;
DROP INDEX IF EXISTS ux_companies_key_lower;
