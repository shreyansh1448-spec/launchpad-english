// Single place that creates, updates and deletes batch (class-timing) rows.
// Both the original /api/batches admin routes and the class-availability API
// go through here, so validation, the generated time label and the audit log
// are identical whichever endpoint the admin panel uses.
import { serializeBatch } from './serialize.js';
import { availabilityColumnsReady, auditLogReady, MIGRATION_REQUIRED_MESSAGE } from './schema.js';

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
export const MODES = ['online', 'offline'];
const DAY_TYPES = ['weekday', 'weekend', 'daily'];
const STATUSES = ['open', 'filling', 'full', 'closed'];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// "09:00" -> "9:00 AM", "13:30" -> "1:30 PM"
export function to12h(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
}

function toBool(v) {
  return v === true || v === 1 || v === '1' || v === 'true';
}

function optionalInt(v) {
  if (v === '' || v === null || v === undefined) return { value: null };
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 100000) return { error: true };
  return { value: n };
}

// Validates + normalises a batch body merged over the existing (serialized)
// batch. Returns { error } or { values } (D1 column -> value).
export function normaliseBatch(body, existing = {}) {
  const b = { ...existing, ...body };
  if (!MODES.includes(b.mode)) return { error: 'Mode must be online or offline' };
  if (!DAY_TYPES.includes(b.dayType || 'weekday')) return { error: 'Invalid day type' };
  if (!STATUSES.includes(b.status || 'open')) return { error: 'Invalid status' };

  const startTime = String(b.startTime || '').trim();
  const endTime = String(b.endTime || '').trim();
  let timeLabel = String(b.timeLabel || '').trim();
  if (startTime || endTime) {
    if (!TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
      return { error: 'Start and end time must both be valid 24-hour times (HH:MM)' };
    }
    if (endTime <= startTime) return { error: 'End time must be after the start time' };
    // Times win over a stale free-text label whenever either one changed.
    if (body.startTime !== undefined || body.endTime !== undefined || !timeLabel) {
      timeLabel = `${to12h(startTime)} - ${to12h(endTime)}`;
    }
  }
  if (!timeLabel) return { error: 'Batch time is required' };
  if (timeLabel.length > 80) return { error: 'Batch time label is too long' };

  const seats = optionalInt(b.seatsAvailable);
  if (seats.error) return { error: 'Available seats must be a whole number' };
  const capacity = optionalInt(b.seatCapacity);
  if (capacity.error) return { error: 'Seat capacity must be a whole number' };
  if (capacity.value !== null && seats.value !== null && seats.value > capacity.value) {
    return { error: 'Available seats cannot be more than the seat capacity' };
  }

  return {
    values: {
      course_id: b.courseId || null,
      mode: b.mode,
      day_type: b.dayType || 'weekday',
      time_label: timeLabel,
      start_time: startTime,
      end_time: endTime,
      classroom: b.mode === 'offline' ? String(b.classroom || '').trim().slice(0, 120) : '',
      seats_available: seats.value,
      seat_capacity: capacity.value,
      start_date: String(b.startDate || '').trim().slice(0, 20),
      status: b.status || 'open',
      is_available: b.isAvailable === undefined ? 1 : toBool(b.isAvailable) ? 1 : 0,
      display_order: Number.parseInt(b.displayOrder, 10) || 0,
    },
  };
}

// Which serialized fields are worth recording in the audit trail.
const AUDITED = [
  'courseId', 'mode', 'dayType', 'timeLabel', 'startTime', 'endTime', 'classroom',
  'seatsAvailable', 'seatCapacity', 'startDate', 'status', 'isAvailable', 'displayOrder',
];

function diff(before = {}, after = {}) {
  const changes = {};
  for (const k of AUDITED) {
    const from = before[k] ?? null;
    const to = after[k] ?? null;
    if (from !== to) changes[k] = { from, to };
  }
  return changes;
}

// Columns added by migration 0003 - dropped from writes until it has run, so
// batch editing keeps working on the old schema.
const MIGRATED_COLUMNS = ['start_time', 'end_time', 'seat_capacity', 'is_available', 'updated_by'];

async function adaptToSchema(db, values, body) {
  if (await availabilityColumnsReady(db)) return null;
  if (body.isAvailable === false || body.seatCapacity) {
    return { error: MIGRATION_REQUIRED_MESSAGE, status: 409, code: 'MIGRATION_REQUIRED' };
  }
  for (const c of MIGRATED_COLUMNS) delete values[c];
  return null;
}

async function recordAudit(db, entry) {
  if (await auditLogReady(db)) await auditStatement(db, entry).run();
}

function auditStatement(db, { batchId, admin, action, changes }) {
  return db
    .prepare('INSERT INTO batch_audit_log (id, batch_id, admin_id, admin_email, action, changes) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(crypto.randomUUID(), batchId, admin?.id || '', admin?.email || '', action, JSON.stringify(changes));
}

export async function getBatch(db, id) {
  const row = await db.prepare('SELECT * FROM batches WHERE id = ?1').bind(id).first();
  return row ? serializeBatch(row) : null;
}

async function assertCourse(db, courseId) {
  if (!courseId) return true;
  return !!(await db.prepare('SELECT 1 FROM courses WHERE id = ?1').bind(courseId).first());
}

export async function createBatch(db, body, admin) {
  const { error, values } = normaliseBatch(body);
  if (error) return { error, status: 400 };
  if (!(await assertCourse(db, values.course_id))) return { error: 'Course not found', status: 400 };

  const id = crypto.randomUUID();
  values.updated_by = admin?.email || '';
  const unsupported = await adaptToSchema(db, values, body);
  if (unsupported) return unsupported;
  const names = Object.keys(values);
  await db
    .prepare(`INSERT INTO batches (id, ${names.join(', ')}) VALUES (?, ${names.map(() => '?').join(', ')})`)
    .bind(id, ...Object.values(values))
    .run();
  const batch = await getBatch(db, id);
  await recordAudit(db, { batchId: id, admin, action: 'create', changes: diff({}, batch) });
  return { batch };
}

export async function updateBatch(db, id, body, admin) {
  const before = await getBatch(db, id);
  if (!before) return { error: 'Batch not found', status: 404 };
  const { error, values } = normaliseBatch(body, before);
  if (error) return { error, status: 400 };
  if (values.course_id !== before.courseId && !(await assertCourse(db, values.course_id))) {
    return { error: 'Course not found', status: 400 };
  }

  values.updated_by = admin?.email || '';
  const unsupported = await adaptToSchema(db, values, body);
  if (unsupported) return unsupported;
  const names = Object.keys(values);
  await db
    .prepare(`UPDATE batches SET ${names.map((n) => `${n} = ?`).join(', ')}, updated_at = ${NOW} WHERE id = ?`)
    .bind(...Object.values(values), id)
    .run();
  const batch = await getBatch(db, id);
  const changes = diff(before, batch);
  if (Object.keys(changes).length) {
    const onlyToggle = Object.keys(changes).length === 1 && changes.isAvailable;
    await recordAudit(db, { batchId: id, admin, action: onlyToggle ? 'availability' : 'update', changes });
  }
  return { batch };
}

export async function deleteBatch(db, id, admin) {
  const before = await getBatch(db, id);
  if (!before) return { error: 'Batch not found', status: 404 };
  const statements = [db.prepare('DELETE FROM batches WHERE id = ?1').bind(id)];
  if (await auditLogReady(db)) statements.push(auditStatement(db, { batchId: id, admin, action: 'delete', changes: diff(before, {}) }));
  await db.batch(statements);
  return { success: true };
}

export async function listAudit(db, { batchId, limit = 50 } = {}) {
  if (!(await auditLogReady(db))) return [];
  const n = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 200);
  const query = batchId
    ? db.prepare('SELECT * FROM batch_audit_log WHERE batch_id = ?1 ORDER BY created_at DESC LIMIT ?2').bind(batchId, n)
    : db.prepare('SELECT * FROM batch_audit_log ORDER BY created_at DESC LIMIT ?1').bind(n);
  const { results } = await query.all();
  return results.map((r) => ({
    _id: r.id,
    batchId: r.batch_id,
    adminEmail: r.admin_email,
    action: r.action,
    changes: JSON.parse(r.changes || '{}'),
    createdAt: r.created_at,
  }));
}
