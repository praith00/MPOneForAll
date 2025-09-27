// schedules.js - CRUD for scheduled follow-ups
import express from 'express';
import dbPromise from '../db.js';
import jwt from 'jsonwebtoken';

const router = express.Router();

// auth middleware (same as contacts)
router.use((req, res, next) => {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error: 'No token' });
  const token = auth.split(' ')[1];
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = payload.userId;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
});

// Get schedules for user (owner or schedules on shared contacts)
router.get('/', async (req, res) => {
  const db = await dbPromise;
  const rows = await db.all(
    `SELECT s.* FROM schedules s
     JOIN contacts c ON s.contact_id = c.id
     LEFT JOIN shared_contacts sc ON c.id = sc.contact_id
     WHERE s.owner_id = ? OR c.owner_id = ? OR sc.user_id = ?`,
    [req.userId, req.userId, req.userId]
  );
  res.json(rows);
});

// Create schedule
router.post('/', async (req, res) => {
  const { contact_id, scheduled_at, title, notes } = req.body;
  const db = await dbPromise;
  const result = await db.run(
    `INSERT INTO schedules (contact_id, owner_id, scheduled_at, title, notes) VALUES (?, ?, ?, ?, ?)`,
    [contact_id, req.userId, scheduled_at, title, notes || '']
  );
  res.json({ success: true, id: result.lastID });
});

// Mark schedule done
router.post('/:id/done', async (req, res) => {
  const id = req.params.id;
  const db = await dbPromise;
  await db.run('UPDATE schedules SET is_done = 1 WHERE id = ?', [id]);
  res.json({ success: true });
});

export default router;
