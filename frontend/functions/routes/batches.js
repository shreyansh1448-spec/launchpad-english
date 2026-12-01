import { Hono } from 'hono';
import { requireAdmin, requireRole } from '../lib/auth.js';
import { rateLimit } from '../lib/rateLimit.js';
import { createBatch, updateBatch, deleteBatch } from '../lib/batchStore.js';
import { serializeBatch } from '../lib/serialize.js';

const app = new Hono();

const MODES = ['online', 'offline'];

// GET /api/batches?mode=online -> bookable, all-course batch slots (Home page).
app.get('/', async (c) => {
  const mode = c.req.query('mode');
  let sql = "SELECT * FROM batches WHERE course_id IS NULL AND status != 'closed'";
  const values = [];
  if (MODES.includes(mode)) {
    sql += ' AND mode = ?1';
    values.push(mode);
  }
  const { results } = await c.env.DB.prepare(`${sql} ORDER BY mode, day_type, display_order, time_label`).bind(...values).all();
  return c.json(results.map(serializeBatch));
});

// GET /api/batches/admin/all?courseId= (admin) -> every batch, incl. closed.
app.get('/admin/all', requireAdmin, requireRole('admin', 'viewer'), async (c) => {
  const courseId = c.req.query('courseId');
  const query = courseId
    ? c.env.DB.prepare('SELECT * FROM batches WHERE course_id = ?1 ORDER BY mode, display_order, time_label').bind(courseId)
    : c.env.DB.prepare('SELECT * FROM batches ORDER BY mode, course_id IS NOT NULL, display_order, time_label');
  const { results } = await query.all();
  return c.json(results.map(serializeBatch));
});

// Writes go through lib/batchStore.js (validation, generated time label,
// audit log) and need the 'admin' role - the same rules as
// /api/admin/class-availability.
const canWrite = [requireAdmin, requireRole('admin'), rateLimit({ scope: 'admin-batches-write', limit: 60 })];

function send(c, result, okStatus = 200) {
  if (result.error) return c.json({ error: result.error }, result.status);
  return c.json(result.batch || { success: true }, okStatus);
}

// POST /api/batches (admin)
app.post('/', ...canWrite, async (c) => send(c, await createBatch(c.env.DB, await c.req.json(), c.get('admin')), 201));

// PUT /api/batches/:id (admin)
app.put('/:id', ...canWrite, async (c) => send(c, await updateBatch(c.env.DB, c.req.param('id'), await c.req.json(), c.get('admin'))));

// DELETE /api/batches/:id (admin)
app.delete('/:id', ...canWrite, async (c) => send(c, await deleteBatch(c.env.DB, c.req.param('id'), c.get('admin'))));

export default app;
