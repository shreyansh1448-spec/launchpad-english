// Class availability API.
//
//   Public (read-only):
//     GET    /api/public/class-availability?course=<slug>&mode=online|offline
//
//   Admin (JWT + role):
//     GET    /api/admin/class-availability?course=<id|slug>&mode=   list slots (incl. inactive)
//     POST   /api/admin/class-availability                          create a slot
//     PATCH  /api/admin/class-availability/:slotId                  update any subset, e.g. { isAvailable: false }
//     DELETE /api/admin/class-availability/:slotId                  delete a slot
//     GET    /api/admin/class-availability/audit?slotId=&limit=     change history
//
// Slots are rows of the existing `batches` table, so enrolment (batch picker,
// seat countdown) and this availability switch always agree. The database is
// the single source of truth: the website renders `isAvailable` exactly as
// returned here and never decides availability itself.
import { Hono } from 'hono';
import { requireAdmin, requireRole } from '../lib/auth.js';
import { rateLimit } from '../lib/rateLimit.js';
import { serializeBatch } from '../lib/serialize.js';
import { MODES, createBatch, updateBatch, deleteBatch, listAudit } from '../lib/batchStore.js';
import { findPublished } from './courses.js';
import { availabilityColumnsReady, migrationStatus, applyAvailabilityMigration } from '../lib/schema.js';

const SLUG_RE = /^[a-z0-9-]{1,120}$/;
const ORDER = "ORDER BY mode, day_type, CASE WHEN start_time = '' THEN 1 ELSE 0 END, start_time, display_order, time_label";
// Same ordering for a database that hasn't run migration 0003 (no start_time column).
const ORDER_LEGACY = 'ORDER BY mode, day_type, display_order, time_label';
const orderFor = async (db) => ((await availabilityColumnsReady(db)) ? ORDER : ORDER_LEGACY);

// Public shape - only what a visitor needs; no admin emails or internals.
function publicSlot(b) {
  return {
    id: b._id,
    mode: b.mode,
    dayType: b.dayType,
    startTime: b.startTime || null,
    endTime: b.endTime || null,
    timeLabel: b.timeLabel,
    classroom: b.classroom || null,
    startDate: b.startDate || null,
    isAvailable: b.bookable,
    status: b.bookable ? (b.status === 'filling' ? 'filling' : 'available') : 'unavailable',
    seatsLeft: b.bookable ? b.seatsAvailable : null,
    seatCapacity: b.seatCapacity,
    sharedSlot: !b.courseId,
  };
}

// ------------------------------------------------------------------ public

export const publicAvailability = new Hono();

publicAvailability.get('/', rateLimit({ scope: 'public-availability', limit: 120 }), async (c) => {
  const courseSlug = String(c.req.query('course') || '').toLowerCase();
  const mode = c.req.query('mode') || '';
  if (mode && !MODES.includes(mode)) return c.json({ error: 'mode must be online or offline' }, 400);
  if (courseSlug && !SLUG_RE.test(courseSlug)) return c.json({ error: 'Invalid course' }, 400);

  let course = null;
  const where = ["status != 'closed'"]; // closed = inactive, hidden from the website
  const values = [];
  if (courseSlug) {
    course = await findPublished(c.env.DB, courseSlug);
    if (!course) return c.json({ error: 'Course not found' }, 404);
    if (mode && !course[`offer_${mode}`]) return c.json({ error: `This course is not offered ${mode}` }, 404);
    values.push(course.id);
    where.push(`(course_id = ?${values.length} OR course_id IS NULL)`);
  } else {
    where.push('course_id IS NULL'); // shared "all courses" timetable
  }
  if (mode) {
    values.push(mode);
    where.push(`mode = ?${values.length}`);
  }

  const { results } = await c.env.DB.prepare(`SELECT * FROM batches WHERE ${where.join(' AND ')} ${await orderFor(c.env.DB)}`)
    .bind(...values)
    .all();
  const slots = results.map(serializeBatch);
  const updatedAt = results.reduce((max, r) => (r.updated_at > max ? r.updated_at : max), '');

  c.header('Cache-Control', 'no-cache'); // always revalidate - admin changes must show immediately
  return c.json({
    course: course ? course.slug : null,
    mode: mode || null,
    updatedAt: updatedAt || null,
    slots: slots.map(publicSlot),
  });
});

// ------------------------------------------------------------------ admin

export const adminAvailability = new Hono();

const canRead = requireRole('admin', 'viewer');
const canWrite = requireRole('admin');
const writeLimit = rateLimit({ scope: 'admin-availability-write', limit: 60 });

adminAvailability.use('*', requireAdmin);

async function resolveCourseId(db, value) {
  if (!value) return { id: null };
  const row = await db.prepare('SELECT id FROM courses WHERE id = ?1 OR slug = ?1').bind(value).first();
  return row ? { id: row.id } : { error: true };
}

// GET /api/admin/class-availability/status -> whether migration 0003 has been applied.
adminAvailability.get('/status', canRead, async (c) => c.json(await migrationStatus(c.env.DB)));

// POST /api/admin/class-availability/migrate (admin role) -> applies whatever part of
// migration 0003 is missing, through this deployment's own DB binding. Idempotent and
// additive: nothing is deleted or overwritten. Returns what was applied + the new status.
adminAvailability.post('/migrate', canWrite, rateLimit({ scope: 'admin-migrate', limit: 5 }), async (c) => {
  try {
    const result = await applyAvailabilityMigration(c.env.DB);
    console.log(`class-availability migration applied by ${c.get('admin')?.email}: ${result.applied.join(', ') || 'nothing to do'}`);
    return c.json(result);
  } catch (err) {
    console.error('class-availability migration failed', err);
    return c.json({ error: `The database update failed: ${err.message || err}` }, 500);
  }
});

adminAvailability.get('/audit', canRead, async (c) => {
  return c.json(await listAudit(c.env.DB, { batchId: c.req.query('slotId'), limit: c.req.query('limit') }));
});

adminAvailability.get('/', canRead, async (c) => {
  const mode = c.req.query('mode') || '';
  if (mode && !MODES.includes(mode)) return c.json({ error: 'mode must be online or offline' }, 400);
  const where = [];
  const values = [];
  const courseParam = c.req.query('course');
  if (courseParam === 'shared') {
    where.push('course_id IS NULL');
  } else if (courseParam) {
    const { id, error } = await resolveCourseId(c.env.DB, courseParam);
    if (error) return c.json({ error: 'Course not found' }, 404);
    values.push(id);
    where.push(`course_id = ?${values.length}`);
  }
  if (mode) {
    values.push(mode);
    where.push(`mode = ?${values.length}`);
  }
  const sql = `SELECT * FROM batches ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ${await orderFor(c.env.DB)}`;
  const { results } = await c.env.DB.prepare(sql).bind(...values).all();
  return c.json(results.map(serializeBatch));
});

async function readJson(c) {
  try {
    const body = await c.req.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

adminAvailability.post('/', canWrite, writeLimit, async (c) => {
  const body = await readJson(c);
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
  if (body.courseId) {
    const { id, error } = await resolveCourseId(c.env.DB, body.courseId);
    if (error) return c.json({ error: 'Course not found' }, 400);
    body.courseId = id;
  }
  const result = await createBatch(c.env.DB, body, c.get('admin'));
  if (result.error) return c.json({ error: result.error }, result.status);
  return c.json(result.batch, 201);
});

adminAvailability.patch('/:slotId', canWrite, writeLimit, async (c) => {
  const body = await readJson(c);
  if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
  if ('isAvailable' in body && typeof body.isAvailable !== 'boolean') {
    return c.json({ error: 'isAvailable must be true or false' }, 400);
  }
  const result = await updateBatch(c.env.DB, c.req.param('slotId'), body, c.get('admin'));
  if (result.error) return c.json({ error: result.error }, result.status);
  return c.json(result.batch);
});

adminAvailability.delete('/:slotId', canWrite, writeLimit, async (c) => {
  const result = await deleteBatch(c.env.DB, c.req.param('slotId'), c.get('admin'));
  if (result.error) return c.json({ error: result.error }, result.status);
  return c.json({ success: true });
});

adminAvailability.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'Something went wrong' }, 500);
});
