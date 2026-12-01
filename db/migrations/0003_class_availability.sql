-- Migration 0003: backend-controlled class availability.
--
-- Run once against an existing database (after 0002):
--   wrangler d1 execute launchpad-english --file=../db/migrations/0003_class_availability.sql --local
--   wrangler d1 execute launchpad-english --file=../db/migrations/0003_class_availability.sql --remote
--
-- Fresh installs don't need this - db/schema.sql already includes it.
-- Nothing is deleted: every existing batch keeps its time, seats and status,
-- and starts out "available" (is_available = 1) so the live site looks the
-- same until an administrator flips a toggle.

-- ---------------------------------------------------------------- batches
-- is_available : the admin's Available / Unavailable switch. A slot is shown
--                as Available on the website only when this is on AND the
--                status is open/filling AND seats remain (see serializeBatch).
-- start_time / end_time : 24h "HH:MM" (validated server-side). When both are
--                set, time_label is generated from them ("9:00 AM - 11:00 AM").
-- seat_capacity : optional total seats; seats_available is what's left.
-- updated_by    : email of the administrator who last changed the slot.
ALTER TABLE batches ADD COLUMN is_available INTEGER NOT NULL DEFAULT 1;
ALTER TABLE batches ADD COLUMN start_time TEXT NOT NULL DEFAULT '';
ALTER TABLE batches ADD COLUMN end_time TEXT NOT NULL DEFAULT '';
ALTER TABLE batches ADD COLUMN seat_capacity INTEGER;
ALTER TABLE batches ADD COLUMN updated_by TEXT NOT NULL DEFAULT '';

-- Back-fill start/end times for the seeded slots whose labels follow the
-- "9:00 AM - 11:00 AM" pattern, so they show up correctly in the time pickers.
UPDATE batches SET start_time = '09:00', end_time = '11:00' WHERE time_label = '9:00 AM - 11:00 AM' AND start_time = '';
UPDATE batches SET start_time = '11:00', end_time = '13:00' WHERE time_label = '11:00 AM - 1:00 PM' AND start_time = '';
UPDATE batches SET start_time = '13:00', end_time = '15:00' WHERE time_label = '1:00 PM - 3:00 PM' AND start_time = '';
UPDATE batches SET start_time = '14:00', end_time = '16:00' WHERE time_label = '2:00 PM - 4:00 PM' AND start_time = '';
UPDATE batches SET start_time = '15:00', end_time = '17:00' WHERE time_label = '3:00 PM - 5:00 PM' AND start_time = '';
UPDATE batches SET start_time = '16:00', end_time = '18:00' WHERE time_label = '4:00 PM - 6:00 PM' AND start_time = '';
UPDATE batches SET start_time = '17:00', end_time = '19:00' WHERE time_label = '5:00 PM - 7:00 PM' AND start_time = '';
UPDATE batches SET start_time = '18:00', end_time = '20:00' WHERE time_label = '6:00 PM - 8:00 PM' AND start_time = '';
UPDATE batches SET start_time = '19:00', end_time = '21:00' WHERE time_label = '7:00 PM - 9:00 PM' AND start_time = '';
UPDATE batches SET start_time = '21:00', end_time = '22:30' WHERE time_label = '9:00 PM - 10:30 PM' AND start_time = '';

-- ---------------------------------------------------------------- audit log
-- One row per create / update / availability toggle / delete of a batch.
-- batch_id is not a foreign key so the history survives the slot's deletion.
CREATE TABLE IF NOT EXISTS batch_audit_log (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  admin_id TEXT NOT NULL DEFAULT '',
  admin_email TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'availability', 'delete')),
  changes TEXT NOT NULL DEFAULT '{}',   -- JSON { field: { from, to } }
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_batch_audit_batch ON batch_audit_log(batch_id, created_at);
CREATE INDEX IF NOT EXISTS idx_batch_audit_created ON batch_audit_log(created_at);

-- ---------------------------------------------------------------- admins
-- Role-based authorisation. Every existing admin keeps full access ('admin');
-- 'viewer' accounts can read the admin panel but not change availability.
ALTER TABLE admins ADD COLUMN role TEXT NOT NULL DEFAULT 'admin';
