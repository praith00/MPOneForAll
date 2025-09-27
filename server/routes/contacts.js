// contacts.js - CRUD for contacts and sharing
import express from 'express';
import dbPromise from '../db.js';
import jwt from 'jsonwebtoken';

const router = express.Router();

// Simple middleware to verify JWT and attach userId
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

// Get contacts visible to user (owned or shared)
router.get('/', async (req, res) => {
  const db = await dbPromise;
  const rows = await db.all(
    `SELECT c.* FROM contacts c
     LEFT JOIN shared_contacts sc ON c.id = sc.contact_id
     WHERE c.owner_id = ? OR sc.user_id = ?`,
    [req.userId, req.userId]
  );
  res.json(rows);
});

// Create contact
router.post('/', async (req, res) => {
  const { name, priority, last_contacted, birthday, notes } = req.body;
  const db = await dbPromise;
  const result = await db.run(
    `INSERT INTO contacts (owner_id, name, priority, last_contacted, birthday, notes) VALUES (?, ?, ?, ?, ?, ?)`,
    [req.userId, name, priority, last_contacted || null, birthday || null, notes || '']
  );
  res.json({ success: true, id: result.lastID });
});

// Update contact (only owner can update)
router.put('/:id', async (req, res) => {
  const id = req.params.id;
  const { name, priority, last_contacted, birthday, notes } = req.body;
  const db = await dbPromise;
  const contact = await db.get('SELECT * FROM contacts WHERE id = ?', [id]);
  if (!contact) return res.status(404).json({ error: 'Not found' });
  if (contact.owner_id !== req.userId) return res.status(403).json({ error: 'Forbidden' });

  await db.run(
    `UPDATE contacts SET name=?, priority=?, last_contacted=?, birthday=?, notes=? WHERE id=?`,
    [name, priority, last_contacted || null, birthday || null, notes || '', id]
  );
  res.json({ success: true });
});

// Share contact (invite) - create an invite entry and return a token
router.post('/:id/share', async (req, res) => {
  const id = req.params.id;
  const { invitee_email } = req.body;
  const db = await dbPromise;
  const contact = await db.get('SELECT * FROM contacts WHERE id = ?', [id]);
  if (!contact) return res.status(404).json({ error: 'Not found' });
  if (contact.owner_id !== req.userId) return res.status(403).json({ error: 'Forbidden' });

  // Create a simple token (in a real app use stronger token)
  const token = Math.random().toString(36).slice(2, 10);
  await db.run(
    'INSERT INTO invites (contact_id, inviter_id, invitee_email, token) VALUES (?, ?, ?, ?)',
    [id, req.userId, invitee_email, token]
  );
  res.json({ success: true, token });
});

// Endpoint for invite acceptance: client sends token and its logged-in user will be added
router.post('/invites/accept', async (req, res) => {
  const { token } = req.body;
  const db = await dbPromise;
  const invite = await db.get('SELECT * FROM invites WHERE token = ? AND accepted = 0', [token]);
  if (!invite) return res.status(404).json({ error: 'Invalid or expired invite' });

  // Add to shared_contacts
  await db.run('INSERT OR IGNORE INTO shared_contacts (contact_id, user_id) VALUES (?, ?)', [invite.contact_id, req.userId]);
  await db.run('UPDATE invites SET accepted = 1 WHERE id = ?', [invite.id]);
  res.json({ success: true });
});

export default router;
