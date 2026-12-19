-- Migration: 20261219140000_WI-TBD_client_locations
-- Purpose : Client locations with approval (extends client changes).
--           * client_change_requests gains request_type LOCATION: a person tags a client's
--             location from the phone GPS during a visit (activity_id). changes holds
--             { kind: FIRST | MOVE, latitude, longitude, accuracyM, from, address?, ... }.
--             Only one waiting LOCATION request per client.
--           * client_change_rules gains the location rules: tagging on/off, whether a first
--             tag needs approval, the GPS accuracy needed, what a visit to a client without a
--             saved location does (ASK, MUST, NONE) and the "another client is this close"
--             warning distance.
-- Requires: 20261219100000_WI-TBD_client_changes.sql
-- Apply   : cd backend && node scripts/run-pg-migration.js up --yes
-- Revert  : cd backend && node scripts/run-pg-migration.js down <this file> --yes
-- History : the *_history tables get the same new columns (record_history matches columns by
--           name). An approved location changes accounts.latitude / longitude, which the
--           accounts history trigger keeps. Every request and decision is in audit_logs
--           (CLIENT_LOCATION_*).
-- Tenancy : activity_id references activities through (company_id, id).

-- ==== UP ====

ALTER TABLE client_change_requests ALTER COLUMN request_type TYPE varchar(10);
ALTER TABLE client_change_requests_history ALTER COLUMN request_type TYPE varchar(10);
ALTER TABLE client_change_requests
  DROP CONSTRAINT ck_client_change_requests_type,
  ADD CONSTRAINT ck_client_change_requests_type
    CHECK (request_type IN ('NEW', 'EDIT', 'REMOVE', 'LOCATION')),
  ADD COLUMN activity_id integer NULL,
  ADD CONSTRAINT fk_client_change_requests_activities FOREIGN KEY (company_id, activity_id)
    REFERENCES activities (company_id, id);
ALTER TABLE client_change_requests_history ADD COLUMN activity_id integer NULL;
CREATE INDEX ix_client_change_requests_activity
  ON client_change_requests (company_id, activity_id)
  WHERE activity_id IS NOT NULL AND NOT is_deleted;
-- Only one waiting location per client.
CREATE UNIQUE INDEX ux_client_change_requests_pending_location
  ON client_change_requests (account_id)
  WHERE status = 'PENDING' AND request_type = 'LOCATION' AND NOT is_deleted;

ALTER TABLE client_change_rules
  ADD COLUMN allow_tag                boolean     NOT NULL DEFAULT true,
  ADD COLUMN first_tag_needs_approval boolean     NOT NULL DEFAULT true,
  ADD COLUMN tag_accuracy_m           integer     NOT NULL DEFAULT 50,
  ADD COLUMN untagged_visit_mode      varchar(10) NOT NULL DEFAULT 'ASK',
  ADD COLUMN near_client_warn_m       integer     NOT NULL DEFAULT 15,
  ADD CONSTRAINT ck_client_change_rules_tag_accuracy CHECK (tag_accuracy_m BETWEEN 5 AND 500),
  ADD CONSTRAINT ck_client_change_rules_untagged_mode
    CHECK (untagged_visit_mode IN ('ASK', 'MUST', 'NONE')),
  ADD CONSTRAINT ck_client_change_rules_near_client CHECK (near_client_warn_m BETWEEN 0 AND 500);
ALTER TABLE client_change_rules_history
  ADD COLUMN allow_tag                boolean     NULL,
  ADD COLUMN first_tag_needs_approval boolean     NULL,
  ADD COLUMN tag_accuracy_m           integer     NULL,
  ADD COLUMN untagged_visit_mode      varchar(10) NULL,
  ADD COLUMN near_client_warn_m       integer     NULL;

-- ==== DOWN ====

ALTER TABLE client_change_rules_history
  DROP COLUMN IF EXISTS near_client_warn_m,
  DROP COLUMN IF EXISTS untagged_visit_mode,
  DROP COLUMN IF EXISTS tag_accuracy_m,
  DROP COLUMN IF EXISTS first_tag_needs_approval,
  DROP COLUMN IF EXISTS allow_tag;
ALTER TABLE client_change_rules
  DROP CONSTRAINT IF EXISTS ck_client_change_rules_near_client,
  DROP CONSTRAINT IF EXISTS ck_client_change_rules_untagged_mode,
  DROP CONSTRAINT IF EXISTS ck_client_change_rules_tag_accuracy,
  DROP COLUMN IF EXISTS near_client_warn_m,
  DROP COLUMN IF EXISTS untagged_visit_mode,
  DROP COLUMN IF EXISTS tag_accuracy_m,
  DROP COLUMN IF EXISTS first_tag_needs_approval,
  DROP COLUMN IF EXISTS allow_tag;

-- Location requests have no place in the old shape: they go (the accounts keep any location
-- that was approved).
DELETE FROM client_change_requests WHERE request_type = 'LOCATION';
DELETE FROM client_change_requests_history WHERE request_type = 'LOCATION';
DROP INDEX IF EXISTS ux_client_change_requests_pending_location;
DROP INDEX IF EXISTS ix_client_change_requests_activity;
ALTER TABLE client_change_requests_history DROP COLUMN IF EXISTS activity_id;
ALTER TABLE client_change_requests
  DROP CONSTRAINT IF EXISTS fk_client_change_requests_activities,
  DROP COLUMN IF EXISTS activity_id,
  DROP CONSTRAINT IF EXISTS ck_client_change_requests_type,
  ADD CONSTRAINT ck_client_change_requests_type CHECK (request_type IN ('NEW', 'EDIT', 'REMOVE'));
ALTER TABLE client_change_requests_history ALTER COLUMN request_type TYPE varchar(6);
ALTER TABLE client_change_requests ALTER COLUMN request_type TYPE varchar(6);
